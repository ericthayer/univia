/*
  Paid Monitor subscriptions through Stripe (Stripe plan, PR 1).
  See https://claude.ai/artifact/5Cwtkz4r7QinKzdzmr6Sdh .

  Only the stripe-webhook Edge Function writes billing data, through
  stripe_apply_event() with the service role. It fetches the subscription from
  Stripe for every event, so this function always receives the latest state and
  the order in which Stripe delivers events does not matter. Each event id is
  recorded once; a replay changes nothing.

  Access:
  - A subscription grants Monitor while its plan is 'monitor' and its status is
    active, trialing or past_due. past_due keeps access while Stripe retries a
    failed card (plan decision 3).
  - Sites: 1 plus the extra-site quantity. With a free plan as well, the larger
    of the two caps applies.
  - monitor_enabled_for() and monitor_site_limit_for() read subscriptions next
    to the allow-list, admins and free plans.

  Tier:
  refresh_access(user) keeps user_profiles.tier in step with paid and free
  Monitor. It raises 'basic' to 'pro' while either is active, remembering
  'basic' on the subscription when a paid plan caused the raise, and gives that
  tier back once neither is active. Free plans keep their own tier handling
  (20261129200000); a deferred trigger runs refresh_access after any change to
  a free plan of an account that has a subscription, so a free plan ending
  cannot drop a paying account to 'basic'. Tiers set by hand (an admin's 'pro'
  or 'enterprise') are never lowered: any tier change not made here forgets
  the remembered tier.

  Reversal: drop the triggers program_applications_refresh_access and
  user_profiles_forget_billing_tier, the functions
  below, and the tables subscriptions, billing_customers, stripe_events; restore
  monitor_enabled_for and monitor_site_limit_for from 20261129200000.
*/

-- 1. Tables ------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.billing_customers (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  stripe_customer_id text NOT NULL UNIQUE CHECK (stripe_customer_id ~ '^cus_[A-Za-z0-9]+$'),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.subscriptions (
  id text PRIMARY KEY CHECK (id ~ '^sub_[A-Za-z0-9]+$'),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  stripe_customer_id text NOT NULL CHECK (stripe_customer_id ~ '^cus_[A-Za-z0-9]+$'),
  status text NOT NULL CHECK (status IN (
    'incomplete', 'incomplete_expired', 'trialing', 'active', 'past_due', 'canceled', 'unpaid', 'paused'
  )),
  plan text CHECK (plan IS NULL OR plan = 'monitor'),
  billing_interval text CHECK (billing_interval IS NULL OR billing_interval IN ('month', 'year')),
  extra_sites integer NOT NULL DEFAULT 0 CHECK (extra_sites BETWEEN 0 AND 100),
  cancel_at_period_end boolean NOT NULL DEFAULT false,
  current_period_end timestamptz,
  canceled_at timestamptz,
  ended_at timestamptz,
  -- The tier this subscription raised to 'pro'; given back when access ends.
  previous_tier text CHECK (previous_tier IS NULL OR previous_tier IN ('basic', 'pro', 'enterprise')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS subscriptions_user_idx ON public.subscriptions (user_id);

CREATE TABLE IF NOT EXISTS public.stripe_events (
  id text PRIMARY KEY CHECK (id ~ '^evt_[A-Za-z0-9]+$'),
  type text NOT NULL CHECK (char_length(type) BETWEEN 1 AND 100),
  subscription_id text,
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  outcome text NOT NULL DEFAULT 'received'
    CHECK (outcome IN ('received', 'applied', 'ignored', 'unmatched', 'conflict')),
  processed_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.billing_customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stripe_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.billing_customers FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.subscriptions FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.stripe_events FROM PUBLIC, anon, authenticated;

-- Owners can read their own plan (Account Settings, PR 2). No Stripe customer id
-- and no remembered tier.
GRANT SELECT (id, user_id, status, plan, billing_interval, extra_sites, cancel_at_period_end,
  current_period_end, canceled_at, ended_at, created_at, updated_at)
  ON public.subscriptions TO authenticated;

DROP POLICY IF EXISTS "Owners read their subscriptions" ON public.subscriptions;
CREATE POLICY "Owners read their subscriptions" ON public.subscriptions
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

-- 2. Access ------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.subscription_grants_access(p_status text, p_plan text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT p_plan = 'monitor' AND p_status IN ('active', 'trialing', 'past_due')
$$;

-- Sites a paid plan allows, or NULL without one that grants access.
CREATE OR REPLACE FUNCTION public.paid_site_limit_for(p_user_id uuid)
RETURNS integer
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT max(1 + extra_sites) FROM public.subscriptions
  WHERE user_id = p_user_id AND public.subscription_grants_access(status, plan)
$$;

REVOKE ALL ON FUNCTION public.paid_site_limit_for(uuid) FROM PUBLIC, anon, authenticated;

-- Same as 20261129200000, plus a paid plan.
CREATE OR REPLACE FUNCTION public.monitor_enabled_for(p_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p_user_id IS NOT NULL
    AND NOT coalesce((SELECT users.is_anonymous FROM auth.users AS users WHERE users.id = p_user_id), true)
    AND (
      EXISTS (SELECT 1 FROM public.monitor_allowlist WHERE user_id = p_user_id)
      OR EXISTS (
        SELECT 1 FROM public.user_profiles
        WHERE id = p_user_id AND is_admin AND status = 'active'
      )
      OR public.active_program_for(p_user_id) IS NOT NULL
      OR public.paid_site_limit_for(p_user_id) IS NOT NULL
    )
$$;

-- Same as 20261129200000, plus a paid plan's sites. NULL means no cap (active admins).
CREATE OR REPLACE FUNCTION public.monitor_site_limit_for(p_user_id uuid)
RETURNS integer
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE
    WHEN EXISTS (
      SELECT 1 FROM public.user_profiles WHERE id = p_user_id AND is_admin AND status = 'active'
    ) THEN NULL
    ELSE greatest(
      1,
      coalesce(public.program_site_limit(public.active_program_for(p_user_id)), 1),
      coalesce(public.paid_site_limit_for(p_user_id), 1)
    )
  END
$$;

-- 3. Tier --------------------------------------------------------------------------

-- prevent_profile_privilege_escalation() refuses tier changes while the request
-- carries an end-user JWT role. refresh_access can run inside such a request (a
-- free-plan change by the account itself), and its own rules are the
-- authorization, so the role is cleared for this one statement only.
CREATE OR REPLACE FUNCTION public.set_tier_as_system(p_user_id uuid, p_tier text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_claim_role text := current_setting('request.jwt.claim.role', true);
  v_claims text := current_setting('request.jwt.claims', true);
BEGIN
  PERFORM set_config('request.jwt.claim.role', '', true);
  PERFORM set_config('request.jwt.claims', '', true);
  PERFORM set_config('univia.billing_tier_write', 'on', true);
  UPDATE public.user_profiles SET tier = p_tier WHERE id = p_user_id;
  PERFORM set_config('univia.billing_tier_write', '', true);
  PERFORM set_config('request.jwt.claim.role', coalesce(v_claim_role, ''), true);
  PERFORM set_config('request.jwt.claims', coalesce(v_claims, ''), true);
END;
$$;

REVOKE ALL ON FUNCTION public.set_tier_as_system(uuid, text) FROM PUBLIC, anon, authenticated;

-- Any other tier change (an admin, a free plan) means the tier a paid plan
-- remembered is no longer the one to give back, so it is forgotten. If a paid
-- plan is still active, refresh_access remembers the new 'basic' when it raises
-- the tier again.
CREATE OR REPLACE FUNCTION public.forget_billing_tier_on_manual_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF coalesce(current_setting('univia.billing_tier_write', true), '') <> 'on' THEN
    UPDATE public.subscriptions SET previous_tier = NULL, updated_at = now()
    WHERE user_id = NEW.id AND previous_tier IS NOT NULL;
  END IF;
  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.forget_billing_tier_on_manual_change() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS user_profiles_forget_billing_tier ON public.user_profiles;
CREATE TRIGGER user_profiles_forget_billing_tier
  AFTER UPDATE OF tier ON public.user_profiles
  FOR EACH ROW
  WHEN (OLD.tier IS DISTINCT FROM NEW.tier)
  EXECUTE FUNCTION public.forget_billing_tier_on_manual_change();

CREATE OR REPLACE FUNCTION public.refresh_access(p_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tier text;
  v_paid boolean;
  v_restore text;
BEGIN
  SELECT tier INTO v_tier FROM public.user_profiles WHERE id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN;
  END IF;

  v_paid := public.paid_site_limit_for(p_user_id) IS NOT NULL;

  IF v_paid OR public.active_program_for(p_user_id) IS NOT NULL THEN
    IF v_tier = 'basic' THEN
      PERFORM public.set_tier_as_system(p_user_id, 'pro');
      IF v_paid THEN
        UPDATE public.subscriptions SET previous_tier = 'basic', updated_at = now()
        WHERE user_id = p_user_id AND previous_tier IS NULL
          AND public.subscription_grants_access(status, plan);
      END IF;
    END IF;
    RETURN;
  END IF;

  -- No paid or free Monitor: give back the tier a paid plan replaced.
  SELECT previous_tier INTO v_restore FROM public.subscriptions
  WHERE user_id = p_user_id AND previous_tier IS NOT NULL
  ORDER BY updated_at DESC
  LIMIT 1;

  IF v_restore IS NOT NULL AND v_tier = 'pro' AND v_restore <> 'pro' THEN
    PERFORM public.set_tier_as_system(p_user_id, v_restore);
  END IF;
  IF v_restore IS NOT NULL THEN
    UPDATE public.subscriptions SET previous_tier = NULL, updated_at = now()
    WHERE user_id = p_user_id AND previous_tier IS NOT NULL;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.refresh_access(uuid) FROM PUBLIC, anon, authenticated;

-- Free-plan changes for subscribers: re-check at the end of the transaction,
-- after the free-plan function has written its own tier change.
CREATE OR REPLACE FUNCTION public.program_change_refresh_access()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.subscriptions WHERE user_id = NEW.user_id) THEN
    PERFORM public.refresh_access(NEW.user_id);
  END IF;
  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.program_change_refresh_access() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS program_applications_refresh_access ON public.program_applications;
CREATE CONSTRAINT TRIGGER program_applications_refresh_access
  AFTER INSERT OR UPDATE OF status ON public.program_applications
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW
  EXECUTE FUNCTION public.program_change_refresh_access();

-- 4. Webhook -----------------------------------------------------------------------

/*
  Records one Stripe event and applies the subscription it concerns.
  p_subscription is the subscription as Stripe returns it now, reduced by the
  webhook to: id, customer, user_id (from metadata, may be null), status, plan,
  billing_interval, extra_sites, cancel_at_period_end, current_period_end,
  canceled_at, ended_at (times as Unix seconds). NULL when the event concerns no
  subscription.

  Returns 'duplicate' for an event already recorded, otherwise the outcome:
  applied, ignored (no subscription), unmatched (no account for it) or conflict
  (the customer or subscription already belongs to another account).
*/
CREATE OR REPLACE FUNCTION public.stripe_apply_event(p_event_id text, p_event_type text, p_subscription jsonb)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sub_id text := p_subscription->>'id';
  v_customer text := p_subscription->>'customer';
  v_user uuid;
  v_owner uuid;
  v_outcome text;
BEGIN
  INSERT INTO public.stripe_events (id, type, subscription_id)
  VALUES (p_event_id, p_event_type, v_sub_id)
  ON CONFLICT (id) DO NOTHING;
  IF NOT FOUND THEN
    RETURN 'duplicate';
  END IF;

  IF p_subscription IS NULL OR v_sub_id IS NULL OR v_customer IS NULL THEN
    UPDATE public.stripe_events SET outcome = 'ignored' WHERE id = p_event_id;
    RETURN 'ignored';
  END IF;

  -- The account: metadata set at Checkout, else the customer we already know.
  IF coalesce(p_subscription->>'user_id', '') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
    SELECT users.id INTO v_user FROM auth.users AS users
    WHERE users.id = (p_subscription->>'user_id')::uuid AND NOT coalesce(users.is_anonymous, false);
  END IF;
  IF v_user IS NULL THEN
    SELECT user_id INTO v_user FROM public.billing_customers WHERE stripe_customer_id = v_customer;
  END IF;

  IF v_user IS NULL THEN
    v_outcome := 'unmatched';
  ELSE
    -- Events for one account are applied one at a time, so two first events
    -- with different customers cannot both pass the checks below.
    PERFORM 1 FROM public.user_profiles WHERE id = v_user FOR UPDATE;

    -- One Stripe customer per account, and a subscription never changes hands.
    SELECT user_id INTO v_owner FROM public.billing_customers WHERE stripe_customer_id = v_customer;
    IF v_owner IS NULL THEN
      SELECT user_id INTO v_owner FROM public.subscriptions WHERE id = v_sub_id;
    END IF;
    IF v_owner IS NOT NULL AND v_owner <> v_user THEN
      v_outcome := 'conflict';
    ELSIF EXISTS (
      SELECT 1 FROM public.billing_customers WHERE user_id = v_user AND stripe_customer_id <> v_customer
    ) THEN
      v_outcome := 'conflict';
    END IF;
  END IF;

  IF v_outcome IS NOT NULL THEN
    UPDATE public.stripe_events SET outcome = v_outcome, user_id = v_user WHERE id = p_event_id;
    RETURN v_outcome;
  END IF;

  INSERT INTO public.billing_customers (user_id, stripe_customer_id)
  VALUES (v_user, v_customer)
  ON CONFLICT DO NOTHING;
  -- Re-checked after the insert: another account may have taken this customer.
  IF NOT EXISTS (
    SELECT 1 FROM public.billing_customers WHERE user_id = v_user AND stripe_customer_id = v_customer
  ) THEN
    UPDATE public.stripe_events SET outcome = 'conflict', user_id = v_user WHERE id = p_event_id;
    RETURN 'conflict';
  END IF;

  INSERT INTO public.subscriptions AS subs (
    id, user_id, stripe_customer_id, status, plan, billing_interval, extra_sites,
    cancel_at_period_end, current_period_end, canceled_at, ended_at
  )
  VALUES (
    v_sub_id, v_user, v_customer,
    p_subscription->>'status',
    p_subscription->>'plan',
    p_subscription->>'billing_interval',
    coalesce((p_subscription->>'extra_sites')::integer, 0),
    coalesce((p_subscription->>'cancel_at_period_end')::boolean, false),
    to_timestamp((p_subscription->>'current_period_end')::double precision),
    to_timestamp((p_subscription->>'canceled_at')::double precision),
    to_timestamp((p_subscription->>'ended_at')::double precision)
  )
  ON CONFLICT (id) DO UPDATE SET
    status = EXCLUDED.status,
    plan = EXCLUDED.plan,
    billing_interval = EXCLUDED.billing_interval,
    extra_sites = EXCLUDED.extra_sites,
    cancel_at_period_end = EXCLUDED.cancel_at_period_end,
    current_period_end = EXCLUDED.current_period_end,
    canceled_at = EXCLUDED.canceled_at,
    ended_at = EXCLUDED.ended_at,
    updated_at = now();

  PERFORM public.refresh_access(v_user);

  UPDATE public.stripe_events SET outcome = 'applied', user_id = v_user WHERE id = p_event_id;
  RETURN 'applied';
END;
$$;

REVOKE ALL ON FUNCTION public.stripe_apply_event(text, text, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.stripe_apply_event(text, text, jsonb) TO service_role;
