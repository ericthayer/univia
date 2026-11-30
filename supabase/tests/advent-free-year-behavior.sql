-- Behavioral test for the Advent 2026 free year (20261130200000_advent_free_year).
-- Run on a disposable Supabase database built from every migration, as a superuser.
-- Plain SQL ASSERTs; everything rolls back. Never run against production.
BEGIN;

-- Accounts: profiles come from the sign-up trigger.
INSERT INTO auth.users (id, email, is_anonymous) VALUES
  ('00000000-0000-0000-0000-0000000000c1', 'claimer@example.org', false),
  ('00000000-0000-0000-0000-0000000000c2', 'second@example.org', false),
  ('00000000-0000-0000-0000-0000000000c3', NULL, true),
  ('00000000-0000-0000-0000-0000000000c4', 'teacher@school.edu', false),
  ('00000000-0000-0000-0000-0000000000c5', 'third@example.org', false);

-- Calls as a signed-in browser would: role authenticated with JWT claims, so the
-- profile protection trigger sees role 'authenticated'.
CREATE FUNCTION pg_temp.claim(p_user uuid, p_code text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE v_result text;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', coalesce(p_user::text, ''), true);
  PERFORM set_config('request.jwt.claim.role', CASE WHEN p_user IS NULL THEN 'anon' ELSE 'authenticated' END, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', CASE WHEN p_user IS NULL THEN 'anon' ELSE 'authenticated' END)::text, true);
  BEGIN
    PERFORM public.redeem_program_code('advent-2026', p_code);
    v_result := 'ok';
  EXCEPTION WHEN OTHERS THEN
    v_result := SQLERRM;
  END;
  PERFORM set_config('request.jwt.claim.sub', '', true);
  PERFORM set_config('request.jwt.claim.role', '', true);
  PERFORM set_config('request.jwt.claims', '', true);
  RETURN v_result;
END $$;

DO $$
DECLARE
  c1 uuid := '00000000-0000-0000-0000-0000000000c1';
  c2 uuid := '00000000-0000-0000-0000-0000000000c2';
  c4 uuid := '00000000-0000-0000-0000-0000000000c4';
BEGIN
  ASSERT pg_temp.claim(NULL, 'BABEL-ASCENT-24') = 'NOT_SIGNED_IN', 'signed-out visitors cannot claim';
  ASSERT pg_temp.claim('00000000-0000-0000-0000-0000000000c3', 'BABEL-ASCENT-24') = 'NOT_SIGNED_IN', 'guests cannot claim';
  ASSERT pg_temp.claim(c1, 'WRONG') = 'INVALID_CODE', 'wrong code refused';

  ASSERT pg_temp.claim(c1, ' babel-ascent-24 ') = 'ok', 'code is case and space insensitive';
  ASSERT (SELECT tier FROM public.user_profiles WHERE id = c1) = 'pro', 'claim moves a Free account to Monitor despite profile protection';
  ASSERT public.active_program_for(c1) = 'advent', 'membership is active';
  ASSERT public.monitor_site_limit_for(c1) = 1, 'one Monitor site';
  ASSERT (SELECT expires_at::date FROM public.program_applications WHERE user_id = c1) = (now() + interval '1 year')::date, 'lasts a year';
  ASSERT pg_temp.claim(c1, 'BABEL-ASCENT-24') = 'ALREADY_CLAIMED', 'one claim per account';
  ASSERT NOT EXISTS (SELECT 1 FROM public.email_outbox WHERE user_id = c1), 'no email is queued';

  -- Direct tier changes by the user are still refused.
  PERFORM set_config('request.jwt.claim.sub', c2::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', c2, 'role', 'authenticated')::text, true);
  BEGIN
    UPDATE public.user_profiles SET tier = 'pro' WHERE id = c2;
    ASSERT false, 'direct tier change should fail';
  EXCEPTION WHEN raise_exception THEN NULL;
  END;
  PERFORM set_config('request.jwt.claim.role', '', true);
  PERFORM set_config('request.jwt.claims', '', true);

  -- An account with another active free plan cannot claim.
  INSERT INTO public.program_applications (user_id, track, org_name, applicant_role, school_email, status, expires_at)
  VALUES (c4, 'educator', 'School', 'Teacher', 'teacher@school.edu', 'approved', now() + interval '200 days');
  ASSERT pg_temp.claim(c4, 'BABEL-ASCENT-24') = 'ALREADY_ACTIVE', 'no claim on top of another free plan';

  ASSERT (public.program_campaign_status('advent-2026')->>'remaining')::int = 499, 'remaining counts claims';
  ASSERT (public.program_campaign_status('advent-2026')->>'open')::boolean, 'campaign is open';
  ASSERT public.program_campaign_status('missing') IS NULL, 'unknown campaign';

  UPDATE public.program_campaigns SET max_claims = 1 WHERE slug = 'advent-2026';
  ASSERT pg_temp.claim(c2, 'BABEL-ASCENT-24') = 'CLAIMS_FULL', 'cap holds';
  UPDATE public.program_campaigns SET max_claims = 500, active = false WHERE slug = 'advent-2026';
  ASSERT pg_temp.claim(c2, 'BABEL-ASCENT-24') = 'CLAIMS_CLOSED', 'switched off';
  UPDATE public.program_campaigns SET active = true, starts_at = now() - interval '1 day', ends_at = now() - interval '1 minute' WHERE slug = 'advent-2026';
  ASSERT pg_temp.claim(c2, 'BABEL-ASCENT-24') = 'CLAIMS_CLOSED', 'window ended';
  UPDATE public.program_campaigns SET starts_at = '2026-11-30 00:00:00-07', ends_at = '2027-01-31 23:59:59-07' WHERE slug = 'advent-2026';
  ASSERT pg_temp.claim(c2, 'BABEL-ASCENT-24') = 'ok', 'second account claims';

  -- Reminders skip claimed years; expiry gives the tier back.
  UPDATE public.program_applications SET expires_at = now() + interval '10 days' WHERE user_id IN (c1, c2, c4);
  PERFORM public.run_program_maintenance();
  ASSERT NOT EXISTS (SELECT 1 FROM public.email_outbox WHERE kind = 'program_renewal' AND payload->>'track' = 'advent'), 'no advent reminder';
  ASSERT EXISTS (SELECT 1 FROM public.email_outbox WHERE kind = 'program_renewal' AND user_id = c4), 'educator still reminded';
  UPDATE public.program_applications SET expires_at = now() - interval '1 second' WHERE track = 'advent';
  PERFORM public.run_program_maintenance();
  ASSERT (SELECT tier FROM public.user_profiles WHERE id = c1) = 'basic', 'expiry restores Free';
  ASSERT pg_temp.claim(c1, 'BABEL-ASCENT-24') = 'ALREADY_CLAIMED', 'no second claim after expiry';
END $$;

-- What browsers can reach
SET LOCAL ROLE anon;
SELECT set_config('request.jwt.claims', '{"role":"anon"}', true);
DO $$ BEGIN ASSERT public.program_campaign_status('advent-2026') IS NOT NULL, 'anon reads status'; END $$;
DO $$ BEGIN PERFORM public.redeem_program_code('advent-2026', 'x'); ASSERT false, 'anon cannot redeem'; EXCEPTION WHEN insufficient_privilege THEN NULL; END $$;
RESET ROLE;
SET LOCAL ROLE authenticated;
DO $$ BEGIN PERFORM 1 FROM public.program_campaigns; ASSERT false, 'campaigns hidden'; EXCEPTION WHEN insufficient_privilege THEN NULL; END $$;
DO $$ BEGIN PERFORM 1 FROM public.program_applications; ASSERT false, 'applications hidden'; EXCEPTION WHEN insufficient_privilege THEN NULL; END $$;
RESET ROLE;

SELECT 'advent free year: all assertions passed' AS result;
ROLLBACK;
