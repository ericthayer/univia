/*
  Free Education and Nonprofit & School plans, renewed every 12 months.
  See docs/specs/free-programs/SPEC.md.

  Two tracks:
  - educator: teachers, students and school staff. They confirm a school email
    address through a link we send to it. An academic domain (.edu, .k12.xx.us,
    .edu.xx, .ac.xx) is approved on confirmation; any other domain goes to an
    admin for review after it is confirmed. 1 Monitor site.
  - organization: nonprofits, schools and districts. They apply with the
    organization's name, website and (for nonprofits) EIN. An admin checks the
    EIN in the IRS Tax Exempt Organization Search, or the school in the NCES
    search, and approves or declines. 3 Monitor sites.

  An approved application is the membership. It sets the account's tier to
  'pro' (Monitor) and remembers the tier it replaced; when it expires or is
  revoked, that tier comes back if the account is still on 'pro'. Sites and
  history are kept. Monitor access (monitor_enabled_for) and the site cap
  (monitor_site_limit_for) both read the active membership.

  Emails (confirmation link, decision, renewal reminder, new-application
  notice to admins) go through the existing email_outbox and send-alerts
  function. Their payload and recipient are written when they are queued.

  run_program_maintenance() runs daily from pg_cron: it expires memberships and
  queues renewal reminders 30 days ahead.

  Reversal: unschedule 'programs-daily'; restore monitor_enabled_for,
  create_site and claim_email_outbox from 20261108140000 / 20261126130000;
  delete program rows from email_outbox and restore its kind check and NOT NULL
  site_id/run_id; drop the functions below and program_applications.
*/

-- 1. Applications ------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.program_applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  track text NOT NULL CHECK (track IN ('educator', 'organization')),
  org_type text CHECK (org_type IS NULL OR org_type IN ('nonprofit', 'school')),
  org_name text NOT NULL CHECK (char_length(btrim(org_name)) BETWEEN 2 AND 160),
  website text CHECK (website IS NULL OR char_length(website) <= 200),
  ein text CHECK (ein IS NULL OR ein ~ '^[0-9]{9}$'),
  applicant_role text NOT NULL CHECK (char_length(btrim(applicant_role)) BETWEEN 2 AND 80),
  school_email text CHECK (school_email IS NULL OR char_length(school_email) <= 254),
  note text CHECK (note IS NULL OR char_length(note) <= 500),
  status text NOT NULL CHECK (status IN (
    'awaiting_email', 'pending_review', 'approved', 'declined',
    'expired', 'revoked', 'withdrawn', 'superseded'
  )),
  token_hash text,
  token_expires_at timestamptz,
  email_verified_at timestamptz,
  decided_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  decided_at timestamptz,
  decision_note text CHECK (decision_note IS NULL OR char_length(decision_note) <= 500),
  approved_at timestamptz,
  expires_at timestamptz,
  previous_tier text CHECK (previous_tier IS NULL OR previous_tier IN ('basic', 'pro', 'enterprise')),
  reminder_queued_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (track <> 'educator' OR school_email IS NOT NULL),
  CHECK (track <> 'organization' OR (org_type IS NOT NULL AND website IS NOT NULL)),
  CHECK (org_type IS DISTINCT FROM 'nonprofit' OR ein IS NOT NULL),
  CHECK (status <> 'approved' OR expires_at IS NOT NULL)
);

-- One application in progress and one membership per account at a time. A
-- renewal is a new application that runs alongside the current membership.
CREATE UNIQUE INDEX IF NOT EXISTS program_applications_one_open
  ON public.program_applications (user_id) WHERE status IN ('awaiting_email', 'pending_review');
CREATE UNIQUE INDEX IF NOT EXISTS program_applications_one_active
  ON public.program_applications (user_id) WHERE status = 'approved';
-- A school email address backs one membership.
CREATE UNIQUE INDEX IF NOT EXISTS program_applications_school_email_active
  ON public.program_applications (lower(school_email)) WHERE status = 'approved' AND school_email IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS program_applications_token
  ON public.program_applications (token_hash) WHERE token_hash IS NOT NULL;
CREATE INDEX IF NOT EXISTS program_applications_review_idx
  ON public.program_applications (created_at) WHERE status = 'pending_review';
CREATE INDEX IF NOT EXISTS program_applications_expiry_idx
  ON public.program_applications (expires_at) WHERE status = 'approved';

ALTER TABLE public.program_applications ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.program_applications FROM PUBLIC, anon, authenticated;
-- No policies: owners and admins read through the functions below.

-- 2. Rules ------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.program_site_limit(p_track text)
RETURNS integer
LANGUAGE sql
IMMUTABLE
AS $$ SELECT CASE p_track WHEN 'organization' THEN 3 ELSE 1 END $$;

CREATE OR REPLACE FUNCTION public.program_email_domain(p_email text)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$ SELECT nullif(lower(split_part(btrim(coalesce(p_email, '')), '@', 2)), '') $$;

-- Academic domains are approved without review once the address is confirmed.
CREATE OR REPLACE FUNCTION public.is_academic_domain(p_domain text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT coalesce(lower(p_domain), '') ~ '^([a-z0-9-]+\.)+(edu|k12\.[a-z]{2}\.us|edu\.[a-z]{2}|ac\.[a-z]{2})$'
$$;

-- Host of a website as entered: no scheme, path or leading www.
CREATE OR REPLACE FUNCTION public.program_website_host(p_website text)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT nullif(regexp_replace(
    split_part(regexp_replace(lower(btrim(coalesce(p_website, ''))), '^https?://', ''), '/', 1),
    '^www\.', ''
  ), '')
$$;

-- Does the email domain belong to the website (same host or a subdomain either way)?
CREATE OR REPLACE FUNCTION public.program_domain_matches(p_domain text, p_website text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT p_domain IS NOT NULL AND public.program_website_host(p_website) IS NOT NULL AND (
    p_domain = public.program_website_host(p_website)
    OR p_domain LIKE '%.' || public.program_website_host(p_website)
    OR public.program_website_host(p_website) LIKE '%.' || p_domain
  )
$$;

CREATE OR REPLACE FUNCTION public.active_program_for(p_user_id uuid)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT track FROM public.program_applications
  WHERE user_id = p_user_id AND status = 'approved' AND expires_at > now()
  LIMIT 1
$$;

REVOKE ALL ON FUNCTION public.program_site_limit(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.active_program_for(uuid) FROM PUBLIC, anon, authenticated;

-- 3. Monitor access and site cap ----------------------------------------------------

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
    )
$$;

-- Sites an account may have. NULL means no cap (active admins).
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
    ELSE greatest(1, coalesce(public.program_site_limit(public.active_program_for(p_user_id)), 1))
  END
$$;

REVOKE ALL ON FUNCTION public.monitor_site_limit_for(uuid) FROM PUBLIC, anon, authenticated;

-- Same as 20261108140000 except the cap: one site, or the program's limit.
CREATE OR REPLACE FUNCTION public.create_site(p_name text, p_origin text, p_urls text[])
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_site_id uuid;
  v_origin text := lower(btrim(p_origin));
  v_limit integer;
BEGIN
  IF NOT public.monitor_enabled_for(v_user) THEN
    RAISE EXCEPTION 'MONITOR_NOT_ENABLED';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('monitor_sites:' || v_user::text, 0));

  v_limit := public.monitor_site_limit_for(v_user);
  IF v_limit IS NOT NULL
    AND (SELECT count(*) FROM public.sites WHERE owner_id = v_user) >= v_limit THEN
    RAISE EXCEPTION 'SITE_LIMIT';
  END IF;

  IF coalesce(array_length(p_urls, 1), 0) = 0 THEN
    RAISE EXCEPTION 'INVALID_URL';
  END IF;

  BEGIN
    INSERT INTO public.sites (owner_id, name, origin)
    VALUES (v_user, btrim(p_name), v_origin)
    RETURNING id INTO v_site_id;
  EXCEPTION
    WHEN check_violation THEN RAISE EXCEPTION 'INVALID_SITE';
    WHEN unique_violation THEN RAISE EXCEPTION 'SITE_EXISTS';
  END;

  PERFORM public.add_site_pages_internal(v_site_id, v_origin, p_urls);
  PERFORM public.create_scan_run(v_site_id, 'initial');

  RETURN v_site_id;
END;
$$;

-- For the browser: how many sites the caller may have (NULL = no cap).
CREATE OR REPLACE FUNCTION public.my_monitor_site_limit()
RETURNS integer
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$ SELECT public.monitor_site_limit_for(auth.uid()) $$;

REVOKE ALL ON FUNCTION public.my_monitor_site_limit() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_monitor_site_limit() TO authenticated;

-- 4. Program emails through the existing outbox ---------------------------------------

ALTER TABLE public.email_outbox ALTER COLUMN site_id DROP NOT NULL;
ALTER TABLE public.email_outbox ALTER COLUMN run_id DROP NOT NULL;
ALTER TABLE public.email_outbox DROP CONSTRAINT IF EXISTS email_outbox_kind_check;
ALTER TABLE public.email_outbox ADD CONSTRAINT email_outbox_kind_check CHECK (kind IN (
  'scan_alert', 'program_verify', 'program_decision', 'program_renewal', 'program_admin_notice'
));
ALTER TABLE public.email_outbox DROP CONSTRAINT IF EXISTS email_outbox_scan_alert_shape;
ALTER TABLE public.email_outbox ADD CONSTRAINT email_outbox_scan_alert_shape CHECK (
  kind <> 'scan_alert' OR (site_id IS NOT NULL AND run_id IS NOT NULL)
);
ALTER TABLE public.email_outbox DROP CONSTRAINT IF EXISTS email_outbox_program_shape;
ALTER TABLE public.email_outbox ADD CONSTRAINT email_outbox_program_shape CHECK (
  kind = 'scan_alert' OR (to_email IS NOT NULL AND payload ? 'type')
);

CREATE INDEX IF NOT EXISTS email_outbox_user_kind_idx
  ON public.email_outbox (user_id, kind, created_at);

CREATE OR REPLACE FUNCTION public.queue_program_email(p_user uuid, p_kind text, p_to text, p_payload jsonb)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  INSERT INTO public.email_outbox (user_id, kind, to_email, payload)
  SELECT p_user, p_kind, p_to, p_payload || jsonb_build_object('type', p_kind)
  WHERE p_to IS NOT NULL;
$$;

REVOKE ALL ON FUNCTION public.queue_program_email(uuid, text, text, jsonb) FROM PUBLIC, anon, authenticated;

-- Tells every active admin that an application is waiting.
CREATE OR REPLACE FUNCTION public.notify_admins_of_program_application(p_application_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_app public.program_applications%ROWTYPE;
  v_admin record;
BEGIN
  SELECT * INTO v_app FROM public.program_applications WHERE id = p_application_id;
  IF NOT FOUND THEN RETURN; END IF;

  FOR v_admin IN
    SELECT profiles.id, users.email
    FROM public.user_profiles AS profiles
    JOIN auth.users AS users ON users.id = profiles.id
    WHERE profiles.is_admin AND profiles.status = 'active' AND users.email IS NOT NULL
  LOOP
    PERFORM public.queue_program_email(v_admin.id, 'program_admin_notice', v_admin.email, jsonb_build_object(
      'track', v_app.track,
      'org_type', v_app.org_type,
      'org_name', v_app.org_name
    ));
  END LOOP;
END;
$$;

REVOKE ALL ON FUNCTION public.notify_admins_of_program_application(uuid) FROM PUBLIC, anon, authenticated;

-- Same as 20261126130000 for scan alerts. Program emails carry their recipient
-- and payload from the moment they are queued and are skipped only when they
-- have failed three times.
CREATE OR REPLACE FUNCTION public.claim_email_outbox(p_limit integer DEFAULT 5)
RETURNS TABLE (outbox_id uuid, to_email text, payload jsonb)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.email_outbox%ROWTYPE;
  v_email text;
  v_token uuid;
BEGIN
  FOR v_row IN
    SELECT * FROM public.email_outbox
    WHERE (status = 'pending' AND not_before <= now())
       OR (status = 'sending' AND claimed_at < now() - interval '5 minutes')
    ORDER BY not_before
    LIMIT greatest(1, least(coalesce(p_limit, 5), 20))
    FOR UPDATE SKIP LOCKED
  LOOP
    IF v_row.kind <> 'scan_alert' THEN
      IF v_row.attempts >= 3 THEN
        UPDATE public.email_outbox
        SET status = 'failed', last_error = coalesce(last_error, 'worker_crashed')
        WHERE id = v_row.id;
        CONTINUE;
      END IF;
      UPDATE public.email_outbox
      SET status = 'sending', attempts = attempts + 1, claimed_at = now()
      WHERE id = v_row.id;
      outbox_id := v_row.id;
      to_email := v_row.to_email;
      payload := v_row.payload;
      RETURN NEXT;
      CONTINUE;
    END IF;

    v_email := coalesce(v_row.to_email, (SELECT users.email FROM auth.users AS users WHERE users.id = v_row.user_id));

    IF v_row.attempts >= 3
      OR v_email IS NULL
      OR EXISTS (SELECT 1 FROM public.notification_settings WHERE user_id = v_row.user_id AND NOT scan_alerts)
      OR NOT public.monitor_enabled_for(v_row.user_id)
    THEN
      UPDATE public.email_outbox
      SET status = CASE WHEN v_row.attempts >= 3 THEN 'failed' ELSE 'skipped' END,
          last_error = coalesce(last_error, CASE
            WHEN v_row.attempts >= 3 THEN 'worker_crashed'
            WHEN v_email IS NULL THEN 'no_email'
            WHEN NOT public.monitor_enabled_for(v_row.user_id) THEN 'no_access'
            ELSE 'alerts_off'
          END)
      WHERE id = v_row.id;
      CONTINUE;
    END IF;

    IF v_row.payload IS NOT NULL THEN
      UPDATE public.email_outbox
      SET status = 'sending', attempts = attempts + 1, claimed_at = now()
      WHERE id = v_row.id;
      outbox_id := v_row.id;
      to_email := v_row.to_email;
      payload := v_row.payload;
      RETURN NEXT;
      CONTINUE;
    END IF;

    INSERT INTO public.notification_settings (user_id) VALUES (v_row.user_id)
    ON CONFLICT (user_id) DO NOTHING;
    SELECT unsubscribe_token INTO v_token FROM public.notification_settings WHERE user_id = v_row.user_id;

    outbox_id := v_row.id;
    to_email := v_email;
    payload := (
      SELECT jsonb_build_object(
        'site_id', sites.id,
        'site_name', sites.name,
        'origin', sites.origin,
        'trigger', runs.trigger,
        'completed_at', runs.completed_at,
        'pages_total', runs.pages_total,
        'pages_failed', runs.pages_failed,
        'open_issues', runs.open_issues,
        'resolved_issues', runs.resolved_issues,
        'unsubscribe_token', v_token,
        'events', coalesce((
          SELECT jsonb_agg(jsonb_build_object(
            'kind', changes.kind,
            'title', changes.title,
            'severity', changes.severity,
            'url', changes.url
          ) ORDER BY changes.rank, changes.title)
          FROM (
            SELECT events.kind, issues.title, issues.severity, pages.url,
              CASE issues.severity WHEN 'critical' THEN 0 WHEN 'serious' THEN 1 WHEN 'moderate' THEN 2 ELSE 3 END AS rank
            FROM public.issue_events AS events
            JOIN public.issues AS issues ON issues.id = events.issue_id
            JOIN public.site_pages AS pages ON pages.id = issues.page_id
            WHERE events.run_id = runs.id
              AND events.kind IN ('detected', 'reopened', 'fix_not_confirmed')
          ) AS changes
        ), '[]'::jsonb)
      )
      FROM public.scan_runs AS runs
      JOIN public.sites AS sites ON sites.id = runs.site_id
      WHERE runs.id = v_row.run_id
    );

    UPDATE public.email_outbox
    SET status = 'sending', attempts = attempts + 1, claimed_at = now(),
        to_email = v_email, payload = claim_email_outbox.payload
    WHERE id = v_row.id;
    RETURN NEXT;
  END LOOP;
END;
$$;

REVOKE ALL ON FUNCTION public.claim_email_outbox(integer) FROM PUBLIC, anon, authenticated;

-- 5. Granting and ending memberships ------------------------------------------------

-- Approves an application: it becomes the membership for 12 months (added on
-- top of any time left on the current one) and the account moves to Monitor.
CREATE OR REPLACE FUNCTION public.grant_program_membership(p_application_id uuid, p_decided_by uuid)
RETURNS timestamptz
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_app public.program_applications%ROWTYPE;
  v_current public.program_applications%ROWTYPE;
  v_tier text;
  v_expires timestamptz;
  v_email text;
BEGIN
  SELECT * INTO v_app FROM public.program_applications WHERE id = p_application_id FOR UPDATE;
  IF NOT FOUND OR v_app.status NOT IN ('awaiting_email', 'pending_review') THEN
    RAISE EXCEPTION 'INVALID_STATE' USING ERRCODE = 'P0001';
  END IF;

  SELECT * INTO v_current FROM public.program_applications
  WHERE user_id = v_app.user_id AND status = 'approved'
  FOR UPDATE;

  SELECT tier INTO v_tier FROM public.user_profiles WHERE id = v_app.user_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'NOT_FOUND' USING ERRCODE = 'P0001';
  END IF;

  v_expires := greatest(now(), coalesce(v_current.expires_at, now())) + interval '1 year';

  IF v_current.id IS NOT NULL THEN
    UPDATE public.program_applications
    SET status = 'superseded', updated_at = now()
    WHERE id = v_current.id;
  END IF;

  UPDATE public.program_applications
  SET status = 'approved',
      approved_at = now(),
      expires_at = v_expires,
      decided_by = p_decided_by,
      decided_at = now(),
      previous_tier = coalesce(v_current.previous_tier, v_tier),
      token_hash = NULL,
      token_expires_at = NULL,
      reminder_queued_at = NULL,
      updated_at = now()
  WHERE id = v_app.id;

  UPDATE public.user_profiles SET tier = 'pro' WHERE id = v_app.user_id AND tier = 'basic';

  SELECT email INTO v_email FROM auth.users WHERE id = v_app.user_id;
  PERFORM public.queue_program_email(v_app.user_id, 'program_decision', v_email, jsonb_build_object(
    'approved', true,
    'track', v_app.track,
    'org_name', v_app.org_name,
    'expires_at', v_expires,
    'site_limit', public.program_site_limit(v_app.track)
  ));

  RETURN v_expires;
END;
$$;

-- Ends a membership and gives back the tier it replaced, if the account is
-- still on Monitor and has no other membership.
CREATE OR REPLACE FUNCTION public.end_program_membership(p_application_id uuid, p_status text, p_decided_by uuid, p_note text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_app public.program_applications%ROWTYPE;
BEGIN
  IF p_status NOT IN ('expired', 'revoked') THEN
    RAISE EXCEPTION 'INVALID_INPUT' USING ERRCODE = 'P0001';
  END IF;

  SELECT * INTO v_app FROM public.program_applications WHERE id = p_application_id FOR UPDATE;
  IF NOT FOUND OR v_app.status <> 'approved' THEN
    RAISE EXCEPTION 'INVALID_STATE' USING ERRCODE = 'P0001';
  END IF;

  UPDATE public.program_applications
  SET status = p_status,
      decided_by = coalesce(p_decided_by, decided_by),
      decided_at = CASE WHEN p_status = 'revoked' THEN now() ELSE decided_at END,
      decision_note = CASE WHEN p_status = 'revoked' THEN nullif(btrim(p_note), '') ELSE decision_note END,
      updated_at = now()
  WHERE id = v_app.id;

  UPDATE public.user_profiles
  SET tier = coalesce(v_app.previous_tier, 'basic')
  WHERE id = v_app.user_id AND tier = 'pro' AND coalesce(v_app.previous_tier, 'basic') <> 'pro';
END;
$$;

REVOKE ALL ON FUNCTION public.grant_program_membership(uuid, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.end_program_membership(uuid, text, uuid, text) FROM PUBLIC, anon, authenticated;

-- 6. Applying (signed-in accounts) ----------------------------------------------------

CREATE OR REPLACE FUNCTION public.program_require_account()
RETURNS uuid
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user uuid := auth.uid();
BEGIN
  IF v_user IS NULL
    OR coalesce((SELECT is_anonymous FROM auth.users WHERE id = v_user), true)
    OR NOT EXISTS (SELECT 1 FROM public.user_profiles WHERE id = v_user AND status = 'active')
  THEN
    RAISE EXCEPTION 'NOT_SIGNED_IN' USING ERRCODE = 'P0001';
  END IF;
  -- Renewals open 30 days before the current membership ends.
  IF EXISTS (
    SELECT 1 FROM public.program_applications
    WHERE user_id = v_user AND status = 'approved' AND expires_at > now() + interval '30 days'
  ) THEN
    RAISE EXCEPTION 'ALREADY_ACTIVE' USING ERRCODE = 'P0001';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.program_applications
    WHERE user_id = v_user AND status = 'pending_review'
  ) THEN
    RAISE EXCEPTION 'ALREADY_PENDING' USING ERRCODE = 'P0001';
  END IF;
  RETURN v_user;
END;
$$;

REVOKE ALL ON FUNCTION public.program_require_account() FROM PUBLIC, anon, authenticated;

-- Teachers, students and staff: sends a confirmation link to the school email.
-- Starting again replaces an unconfirmed request (and its link).
CREATE OR REPLACE FUNCTION public.start_educator_application(
  p_school_email text,
  p_school_name text,
  p_school_website text,
  p_role text
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user uuid := public.program_require_account();
  v_email text := lower(btrim(coalesce(p_school_email, '')));
  v_website text := nullif(btrim(coalesce(p_school_website, '')), '');
  v_token text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  v_id uuid;
BEGIN
  IF v_email !~ '^[^@\s]+@([a-z0-9-]+\.)+[a-z]{2,}$' OR char_length(v_email) > 254 THEN
    RAISE EXCEPTION 'INVALID_EMAIL' USING ERRCODE = 'P0001';
  END IF;
  IF char_length(btrim(coalesce(p_school_name, ''))) NOT BETWEEN 2 AND 160
    OR char_length(btrim(coalesce(p_role, ''))) NOT BETWEEN 2 AND 80
    OR (v_website IS NOT NULL AND (char_length(v_website) > 200 OR public.program_website_host(v_website) !~ '^([a-z0-9-]+\.)+[a-z]{2,}$'))
  THEN
    RAISE EXCEPTION 'INVALID_INPUT' USING ERRCODE = 'P0001';
  END IF;
  IF NOT public.is_academic_domain(public.program_email_domain(v_email)) AND v_website IS NULL THEN
    RAISE EXCEPTION 'WEBSITE_REQUIRED' USING ERRCODE = 'P0001';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.program_applications
    WHERE status = 'approved' AND lower(school_email) = v_email AND user_id <> v_user
  ) THEN
    RAISE EXCEPTION 'EMAIL_IN_USE' USING ERRCODE = 'P0001';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('programs:' || v_user::text, 0));

  -- Counted under the lock so concurrent requests cannot both pass.
  IF (
    SELECT count(*) FROM public.email_outbox
    WHERE user_id = v_user AND kind = 'program_verify' AND created_at > now() - interval '1 day'
  ) >= 5 THEN
    RAISE EXCEPTION 'RATE_LIMIT' USING ERRCODE = 'P0001';
  END IF;

  DELETE FROM public.program_applications WHERE user_id = v_user AND status = 'awaiting_email';

  INSERT INTO public.program_applications (
    user_id, track, org_name, website, applicant_role, school_email, status, token_hash, token_expires_at
  )
  VALUES (
    v_user, 'educator', btrim(p_school_name), v_website, btrim(p_role), v_email,
    'awaiting_email', encode(sha256(convert_to(v_token, 'UTF8')), 'hex'), now() + interval '48 hours'
  )
  RETURNING id INTO v_id;

  PERFORM public.queue_program_email(v_user, 'program_verify', v_email, jsonb_build_object(
    'token', v_token,
    'org_name', btrim(p_school_name)
  ));

  RETURN 'awaiting_email';
END;
$$;

-- Called only by the program-verify function with the token from the email.
-- Academic domains are approved now; other confirmed domains go to review.
CREATE OR REPLACE FUNCTION public.confirm_program_email(p_token text)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_app public.program_applications%ROWTYPE;
BEGIN
  IF coalesce(p_token, '') !~ '^[0-9a-f]{64}$' THEN
    RETURN 'invalid';
  END IF;

  SELECT * INTO v_app FROM public.program_applications
  WHERE token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex')
  FOR UPDATE;

  IF NOT FOUND OR v_app.status <> 'awaiting_email' THEN
    RETURN 'invalid';
  END IF;
  IF v_app.token_expires_at < now() THEN
    RETURN 'expired';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.program_applications
    WHERE status = 'approved' AND lower(school_email) = lower(v_app.school_email) AND user_id <> v_app.user_id
  ) THEN
    RETURN 'email_in_use';
  END IF;

  UPDATE public.program_applications
  SET email_verified_at = now(), updated_at = now()
  WHERE id = v_app.id;

  IF public.is_academic_domain(public.program_email_domain(v_app.school_email)) THEN
    PERFORM public.grant_program_membership(v_app.id, NULL);
    RETURN 'approved';
  END IF;

  UPDATE public.program_applications
  SET status = 'pending_review', token_hash = NULL, token_expires_at = NULL, updated_at = now()
  WHERE id = v_app.id;
  PERFORM public.notify_admins_of_program_application(v_app.id);
  RETURN 'pending_review';
END;
$$;

-- Nonprofits, schools and districts: goes straight to admin review.
CREATE OR REPLACE FUNCTION public.submit_organization_application(
  p_org_type text,
  p_org_name text,
  p_website text,
  p_ein text,
  p_role text,
  p_note text
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user uuid := public.program_require_account();
  v_website text := nullif(btrim(coalesce(p_website, '')), '');
  v_ein text := nullif(regexp_replace(coalesce(p_ein, ''), '[\s-]', '', 'g'), '');
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_id uuid;
BEGIN
  IF p_org_type NOT IN ('nonprofit', 'school')
    OR char_length(btrim(coalesce(p_org_name, ''))) NOT BETWEEN 2 AND 160
    OR char_length(btrim(coalesce(p_role, ''))) NOT BETWEEN 2 AND 80
    OR v_website IS NULL OR char_length(v_website) > 200
    OR public.program_website_host(v_website) !~ '^([a-z0-9-]+\.)+[a-z]{2,}$'
    OR char_length(coalesce(v_note, '')) > 500
  THEN
    RAISE EXCEPTION 'INVALID_INPUT' USING ERRCODE = 'P0001';
  END IF;
  IF (p_org_type = 'nonprofit' AND v_ein IS NULL) OR (v_ein IS NOT NULL AND v_ein !~ '^[0-9]{9}$') THEN
    RAISE EXCEPTION 'INVALID_EIN' USING ERRCODE = 'P0001';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('programs:' || v_user::text, 0));

  -- Each submission emails every admin, and withdrawing frees the slot, so
  -- cap submissions (withdrawn ones included) at 3 a day.
  IF (
    SELECT count(*) FROM public.program_applications
    WHERE user_id = v_user AND track = 'organization' AND created_at > now() - interval '1 day'
  ) >= 3 THEN
    RAISE EXCEPTION 'SUBMIT_LIMIT' USING ERRCODE = 'P0001';
  END IF;

  DELETE FROM public.program_applications WHERE user_id = v_user AND status = 'awaiting_email';

  INSERT INTO public.program_applications (
    user_id, track, org_type, org_name, website, ein, applicant_role, note, status
  )
  VALUES (
    v_user, 'organization', p_org_type, btrim(p_org_name), v_website, v_ein, btrim(p_role), v_note, 'pending_review'
  )
  RETURNING id INTO v_id;

  PERFORM public.notify_admins_of_program_application(v_id);
  RETURN 'pending_review';
END;
$$;

-- Cancels the caller's application in progress (not the membership).
CREATE OR REPLACE FUNCTION public.withdraw_program_application()
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.program_applications
  SET status = 'withdrawn', token_hash = NULL, token_expires_at = NULL, updated_at = now()
  WHERE user_id = auth.uid() AND status IN ('awaiting_email', 'pending_review');
  RETURN FOUND;
END;
$$;

-- The caller's membership, application in progress and latest decision.
CREATE OR REPLACE FUNCTION public.my_program_status()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'membership', (
      SELECT jsonb_build_object(
        'track', track, 'org_name', org_name, 'approved_at', approved_at, 'expires_at', expires_at,
        'site_limit', public.program_site_limit(track),
        'renewal_open', expires_at <= now() + interval '30 days'
      )
      FROM public.program_applications
      WHERE user_id = auth.uid() AND status = 'approved' AND expires_at > now()
    ),
    'application', (
      SELECT jsonb_build_object(
        'track', track, 'org_type', org_type, 'org_name', org_name, 'status', status,
        'school_email', school_email, 'created_at', created_at
      )
      FROM public.program_applications
      WHERE user_id = auth.uid() AND status IN ('awaiting_email', 'pending_review')
    ),
    'last_closed', (
      SELECT jsonb_build_object(
        'track', track, 'org_name', org_name, 'status', status,
        'decision_note', CASE WHEN status IN ('declined', 'revoked') THEN decision_note END,
        'closed_at', coalesce(decided_at, updated_at)
      )
      FROM public.program_applications
      WHERE user_id = auth.uid() AND status IN ('declined', 'revoked', 'expired')
      ORDER BY updated_at DESC
      LIMIT 1
    )
  )
  WHERE auth.uid() IS NOT NULL
$$;

REVOKE ALL ON FUNCTION public.start_educator_application(text, text, text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.submit_organization_application(text, text, text, text, text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.withdraw_program_application() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.my_program_status() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.confirm_program_email(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.start_educator_application(text, text, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.submit_organization_application(text, text, text, text, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.withdraw_program_application() TO authenticated;
GRANT EXECUTE ON FUNCTION public.my_program_status() TO authenticated;
GRANT EXECUTE ON FUNCTION public.confirm_program_email(text) TO service_role;

-- 7. Admin review ---------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.admin_list_program_applications(p_filter text DEFAULT 'pending')
RETURNS TABLE (
  id uuid,
  user_id uuid,
  account_email text,
  account_name text,
  track text,
  org_type text,
  org_name text,
  website text,
  ein text,
  applicant_role text,
  school_email text,
  note text,
  status text,
  email_verified_at timestamptz,
  academic_domain boolean,
  domain_matches_website boolean,
  created_at timestamptz,
  decided_at timestamptz,
  decision_note text,
  expires_at timestamptz
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.univia_is_admin() THEN
    RAISE EXCEPTION 'NOT_ALLOWED' USING ERRCODE = 'P0001';
  END IF;

  RETURN QUERY
  SELECT
    apps.id,
    apps.user_id,
    users.email::text,
    profiles.full_name,
    apps.track,
    apps.org_type,
    apps.org_name,
    apps.website,
    apps.ein,
    apps.applicant_role,
    apps.school_email,
    apps.note,
    apps.status,
    apps.email_verified_at,
    public.is_academic_domain(public.program_email_domain(coalesce(apps.school_email, users.email))),
    public.program_domain_matches(public.program_email_domain(coalesce(apps.school_email, users.email)), apps.website),
    apps.created_at,
    apps.decided_at,
    apps.decision_note,
    apps.expires_at
  FROM public.program_applications AS apps
  JOIN auth.users AS users ON users.id = apps.user_id
  LEFT JOIN public.user_profiles AS profiles ON profiles.id = apps.user_id
  WHERE CASE coalesce(p_filter, 'pending')
    WHEN 'pending' THEN apps.status = 'pending_review'
    WHEN 'active' THEN apps.status = 'approved'
    WHEN 'closed' THEN apps.status IN ('declined', 'expired', 'revoked', 'withdrawn', 'superseded')
    ELSE apps.status <> 'awaiting_email'
  END
  ORDER BY CASE WHEN apps.status = 'pending_review' THEN apps.created_at END ASC NULLS LAST,
    apps.updated_at DESC
  LIMIT 200;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_decide_program_application(p_id uuid, p_approve boolean, p_note text DEFAULT NULL)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_app public.program_applications%ROWTYPE;
  v_email text;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
BEGIN
  IF NOT public.univia_is_admin() THEN
    RAISE EXCEPTION 'NOT_ALLOWED' USING ERRCODE = 'P0001';
  END IF;
  IF p_approve IS NULL OR char_length(coalesce(v_note, '')) > 500 THEN
    RAISE EXCEPTION 'INVALID_INPUT' USING ERRCODE = 'P0001';
  END IF;

  SELECT * INTO v_app FROM public.program_applications WHERE id = p_id FOR UPDATE;
  IF NOT FOUND OR v_app.status <> 'pending_review' THEN
    RAISE EXCEPTION 'INVALID_STATE' USING ERRCODE = 'P0001';
  END IF;

  IF p_approve THEN
    PERFORM public.grant_program_membership(p_id, auth.uid());
    UPDATE public.program_applications SET decision_note = v_note WHERE id = p_id;
    RETURN 'approved';
  END IF;

  UPDATE public.program_applications
  SET status = 'declined', decided_by = auth.uid(), decided_at = now(), decision_note = v_note, updated_at = now()
  WHERE id = p_id;

  SELECT email INTO v_email FROM auth.users WHERE id = v_app.user_id;
  PERFORM public.queue_program_email(v_app.user_id, 'program_decision', v_email, jsonb_build_object(
    'approved', false,
    'track', v_app.track,
    'org_name', v_app.org_name,
    'note', v_note
  ));
  RETURN 'declined';
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_revoke_program_membership(p_id uuid, p_note text DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.univia_is_admin() THEN
    RAISE EXCEPTION 'NOT_ALLOWED' USING ERRCODE = 'P0001';
  END IF;
  IF char_length(coalesce(p_note, '')) > 500 THEN
    RAISE EXCEPTION 'INVALID_INPUT' USING ERRCODE = 'P0001';
  END IF;
  PERFORM public.end_program_membership(p_id, 'revoked', auth.uid(), p_note);
END;
$$;

-- Every account with an active free plan, for revenue estimates (no cap).
CREATE OR REPLACE FUNCTION public.admin_active_program_user_ids()
RETURNS SETOF uuid
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.univia_is_admin() THEN
    RAISE EXCEPTION 'NOT_ALLOWED' USING ERRCODE = 'P0001';
  END IF;
  RETURN QUERY
  SELECT user_id FROM public.program_applications WHERE status = 'approved' AND expires_at > now();
END;
$$;

REVOKE ALL ON FUNCTION public.admin_active_program_user_ids() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_active_program_user_ids() TO authenticated;
REVOKE ALL ON FUNCTION public.admin_list_program_applications(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_decide_program_application(uuid, boolean, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_revoke_program_membership(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_list_program_applications(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_decide_program_application(uuid, boolean, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_revoke_program_membership(uuid, text) TO authenticated;

-- 8. Daily maintenance -----------------------------------------------------------------

-- Ends memberships past their date and queues a reminder 30 days before.
-- Returns the number of memberships ended.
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

  -- Unconfirmed requests older than a week are dropped.
  DELETE FROM public.program_applications
  WHERE status = 'awaiting_email' AND created_at < now() - interval '7 days';

  RETURN v_ended;
END;
$$;

REVOKE ALL ON FUNCTION public.run_program_maintenance() FROM PUBLIC, anon, authenticated;

SELECT cron.schedule('programs-daily', '17 6 * * *', 'SELECT public.run_program_maintenance()');
