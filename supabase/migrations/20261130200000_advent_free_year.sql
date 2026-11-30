/*
  Advent 2026 free year: participants of the advent calendar
  (advent-design.netlify.app) claim 12 months of Monitor with a code.

  The calendars are static sites with no accounts, and the code is printed in
  a public repository, so the code proves nothing on its own. What limits the
  offer lives here:
  - one claim per Univia account, ever (any status);
  - claims are accepted only between starts_at and ends_at;
  - at most max_claims claims per campaign;
  - accounts that already have an active free plan cannot claim (it would cut
    a Nonprofit & School member down to 1 site).

  A claim is a program_applications row on the new 'advent' track, approved on
  the spot, so Monitor access, the 1-site cap, expiry back to the previous
  tier, the admin list and billing exclusions all come from
  20261129200000_free_programs unchanged. No email is queued: the claim page
  confirms it, and the renewal reminder skips this track because it cannot be
  renewed.

  Change the offer later (SQL editor):
    UPDATE public.program_campaigns SET max_claims = 1000 WHERE slug = 'advent-2026';
    UPDATE public.program_campaigns SET ends_at = '2027-02-28 23:59:59-07' WHERE slug = 'advent-2026';
    UPDATE public.program_campaigns SET active = false WHERE slug = 'advent-2026';  -- stop claims
  New code:
    UPDATE public.program_campaigns
    SET code_hash = encode(extensions.digest(upper('NEW-CODE'), 'sha256'), 'hex')
    WHERE slug = 'advent-2026';

  Reversal: restore run_program_maintenance from 20261129200000; drop
  redeem_program_code, program_campaign_status, program_campaigns; set any
  'advent' rows to 'revoked' through end_program_membership, then restore the
  track check.
*/

-- 1. The new track -----------------------------------------------------------------

ALTER TABLE public.program_applications DROP CONSTRAINT IF EXISTS program_applications_track_check;
ALTER TABLE public.program_applications ADD CONSTRAINT program_applications_track_check
  CHECK (track IN ('educator', 'organization', 'advent'));

ALTER TABLE public.program_applications ADD COLUMN IF NOT EXISTS campaign text;

-- One claim per account per campaign, whatever happened to it afterwards.
CREATE UNIQUE INDEX IF NOT EXISTS program_applications_one_claim
  ON public.program_applications (user_id, campaign) WHERE campaign IS NOT NULL;
CREATE INDEX IF NOT EXISTS program_applications_campaign_idx
  ON public.program_applications (campaign) WHERE campaign IS NOT NULL;

-- 2. Campaigns ----------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.program_campaigns (
  slug text PRIMARY KEY CHECK (slug ~ '^[a-z0-9-]{2,40}$'),
  track text NOT NULL CHECK (track IN ('advent')),
  label text NOT NULL CHECK (char_length(label) BETWEEN 2 AND 80),
  code_hash text NOT NULL CHECK (code_hash ~ '^[0-9a-f]{64}$'),
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  max_claims integer NOT NULL CHECK (max_claims > 0),
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (ends_at > starts_at)
);

ALTER TABLE public.program_campaigns ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.program_campaigns FROM PUBLIC, anon, authenticated;

-- Code BABEL-ASCENT-24 (from the advent repo's shared/projects.json). Codes are
-- compared upper-cased with spaces removed.
INSERT INTO public.program_campaigns (slug, track, label, code_hash, starts_at, ends_at, max_claims)
VALUES (
  'advent-2026', 'advent', 'Advent 2026',
  encode(extensions.digest('BABEL-ASCENT-24', 'sha256'), 'hex'),
  '2026-11-30 00:00:00-07', '2027-01-31 23:59:59-07', 500
)
ON CONFLICT (slug) DO NOTHING;

CREATE OR REPLACE FUNCTION public.program_code_hash(p_code text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT encode(extensions.digest(upper(regexp_replace(coalesce(p_code, ''), '\s', '', 'g')), 'sha256'), 'hex')
$$;

REVOKE ALL ON FUNCTION public.program_code_hash(text) FROM PUBLIC, anon, authenticated;

-- 3. Claiming ------------------------------------------------------------------------

-- Public: is the campaign open, and how many claims are left? No code needed.
CREATE OR REPLACE FUNCTION public.program_campaign_status(p_slug text)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'label', campaigns.label,
    'open', campaigns.active AND now() >= campaigns.starts_at AND now() <= campaigns.ends_at,
    'starts_at', campaigns.starts_at,
    'ends_at', campaigns.ends_at,
    'remaining', greatest(0, campaigns.max_claims - (
      SELECT count(*) FROM public.program_applications WHERE campaign = campaigns.slug
    ))
  )
  FROM public.program_campaigns AS campaigns
  WHERE campaigns.slug = p_slug
$$;

REVOKE ALL ON FUNCTION public.program_campaign_status(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.program_campaign_status(text) TO anon, authenticated;

-- Signed-in, non-anonymous, active accounts. Returns the membership's end date.
CREATE OR REPLACE FUNCTION public.redeem_program_code(p_slug text, p_code text)
RETURNS timestamptz
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_campaign public.program_campaigns%ROWTYPE;
  v_tier text;
  v_expires timestamptz := now() + interval '1 year';
  v_claim_role text;
  v_claims text;
BEGIN
  IF v_user IS NULL
    OR coalesce((SELECT is_anonymous FROM auth.users WHERE id = v_user), true)
    OR NOT EXISTS (SELECT 1 FROM public.user_profiles WHERE id = v_user AND status = 'active')
  THEN
    RAISE EXCEPTION 'NOT_SIGNED_IN' USING ERRCODE = 'P0001';
  END IF;

  -- Same per-account lock as the application functions, so a claim and an
  -- application from one account cannot both pass their checks at once.
  PERFORM pg_advisory_xact_lock(hashtextextended('programs:' || v_user::text, 0));

  -- Serialises claims per campaign so the cap holds under concurrency.
  SELECT * INTO v_campaign FROM public.program_campaigns WHERE slug = p_slug FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'INVALID_CODE' USING ERRCODE = 'P0001';
  END IF;
  IF NOT v_campaign.active OR now() < v_campaign.starts_at OR now() > v_campaign.ends_at THEN
    RAISE EXCEPTION 'CLAIMS_CLOSED' USING ERRCODE = 'P0001';
  END IF;
  IF public.program_code_hash(p_code) <> v_campaign.code_hash THEN
    RAISE EXCEPTION 'INVALID_CODE' USING ERRCODE = 'P0001';
  END IF;
  IF EXISTS (SELECT 1 FROM public.program_applications WHERE user_id = v_user AND campaign = v_campaign.slug) THEN
    RAISE EXCEPTION 'ALREADY_CLAIMED' USING ERRCODE = 'P0001';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.program_applications
    WHERE user_id = v_user AND (status IN ('awaiting_email', 'pending_review') OR (status = 'approved' AND expires_at > now()))
  ) THEN
    RAISE EXCEPTION 'ALREADY_ACTIVE' USING ERRCODE = 'P0001';
  END IF;
  IF (SELECT count(*) FROM public.program_applications WHERE campaign = v_campaign.slug) >= v_campaign.max_claims THEN
    RAISE EXCEPTION 'CLAIMS_FULL' USING ERRCODE = 'P0001';
  END IF;

  SELECT tier INTO v_tier FROM public.user_profiles WHERE id = v_user FOR UPDATE;

  INSERT INTO public.program_applications (
    user_id, track, campaign, org_name, applicant_role, status,
    approved_at, decided_at, expires_at, previous_tier
  )
  VALUES (
    v_user, v_campaign.track, v_campaign.slug, v_campaign.label, 'Advent participant', 'approved',
    now(), now(), v_expires, v_tier
  );

  -- prevent_profile_privilege_escalation() refuses tier changes while the
  -- request carries an authenticated JWT role, which this caller does. The
  -- checks above are the authorization for this one change, so the JWT role is
  -- cleared for this statement only and put back straight after. Direct
  -- profile updates stay protected.
  v_claim_role := current_setting('request.jwt.claim.role', true);
  v_claims := current_setting('request.jwt.claims', true);
  PERFORM set_config('request.jwt.claim.role', '', true);
  PERFORM set_config('request.jwt.claims', '', true);
  UPDATE public.user_profiles SET tier = 'pro' WHERE id = v_user AND tier = 'basic';
  PERFORM set_config('request.jwt.claim.role', coalesce(v_claim_role, ''), true);
  PERFORM set_config('request.jwt.claims', coalesce(v_claims, ''), true);

  RETURN v_expires;
END;
$$;

REVOKE ALL ON FUNCTION public.redeem_program_code(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.redeem_program_code(text, text) TO authenticated;

-- 4. No renewal reminder for claimed years -------------------------------------------------

-- Same as 20261129200000 except the reminder loop skips the advent track: a
-- claimed year cannot be renewed, and send-alerts has no copy for it.
CREATE OR REPLACE FUNCTION public.run_program_maintenance()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_app record;
  v_ended integer := 0;
BEGIN
  FOR v_app IN
    SELECT id FROM public.program_applications
    WHERE status = 'approved' AND expires_at <= now()
    FOR UPDATE SKIP LOCKED
  LOOP
    PERFORM public.end_program_membership(v_app.id, 'expired', NULL, NULL);
    v_ended := v_ended + 1;
  END LOOP;

  FOR v_app IN
    SELECT apps.id, apps.user_id, apps.track, apps.org_name, apps.expires_at, users.email
    FROM public.program_applications AS apps
    JOIN auth.users AS users ON users.id = apps.user_id
    WHERE apps.status = 'approved'
      AND apps.track <> 'advent'
      AND apps.reminder_queued_at IS NULL
      AND apps.expires_at <= now() + interval '30 days'
    FOR UPDATE OF apps SKIP LOCKED
  LOOP
    PERFORM public.queue_program_email(v_app.user_id, 'program_renewal', v_app.email, jsonb_build_object(
      'track', v_app.track,
      'org_name', v_app.org_name,
      'expires_at', v_app.expires_at
    ));
    UPDATE public.program_applications SET reminder_queued_at = now() WHERE id = v_app.id;
  END LOOP;

  DELETE FROM public.program_applications
  WHERE status = 'awaiting_email' AND created_at < now() - interval '7 days';

  RETURN v_ended;
END;
$$;

REVOKE ALL ON FUNCTION public.run_program_maintenance() FROM PUBLIC, anon, authenticated;
