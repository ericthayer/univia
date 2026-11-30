-- Behavioral test for the Advent 2026 free year (20261130200000_advent_free_year).
-- Run on a disposable Supabase database built from every migration, as a superuser. Plain SQL ASSERTs; rolls back. Never run against production.
BEGIN;
INSERT INTO auth.users VALUES
 ('00000000-0000-0000-0000-000000000001','a@x.com',false),
 ('00000000-0000-0000-0000-000000000002','b@x.com',false),
 ('00000000-0000-0000-0000-000000000003',NULL,true),
 ('00000000-0000-0000-0000-000000000004','c@x.com',false),
 ('00000000-0000-0000-0000-000000000005','d@x.com',false);
INSERT INTO public.user_profiles (id) SELECT id FROM auth.users WHERE id::text LIKE '00000000-0000-0000-0000-00000000000%' ON CONFLICT (id) DO NOTHING;
CREATE FUNCTION pg_temp.as_user(u uuid) RETURNS void LANGUAGE sql AS $$ SELECT set_config('request.jwt.claim.sub', coalesce(u::text,''), true) $$;
CREATE FUNCTION pg_temp.err(p_code text) RETURNS text LANGUAGE plpgsql AS $$
BEGIN PERFORM public.redeem_program_code('advent-2026', p_code); RETURN 'ok';
EXCEPTION WHEN OTHERS THEN RETURN SQLERRM; END $$;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA pg_temp TO authenticated;

DO $$ BEGIN
  -- signed out
  PERFORM pg_temp.as_user(NULL); ASSERT pg_temp.err('BABEL-ASCENT-24') = 'NOT_SIGNED_IN', 'signed out';
  -- anonymous guest
  PERFORM pg_temp.as_user('00000000-0000-0000-0000-000000000003'); ASSERT pg_temp.err('BABEL-ASCENT-24') = 'NOT_SIGNED_IN', 'guest';
  -- wrong code
  PERFORM pg_temp.as_user('00000000-0000-0000-0000-000000000001'); ASSERT pg_temp.err('WRONG') = 'INVALID_CODE', 'wrong';
  -- right code, sloppy formatting
  ASSERT pg_temp.err(' babel-ascent-24 ') = 'ok', 'claim';
  ASSERT (SELECT tier FROM user_profiles WHERE id='00000000-0000-0000-0000-000000000001') = 'pro', 'tier pro';
  ASSERT public.active_program_for('00000000-0000-0000-0000-000000000001') = 'advent', 'active advent';
  ASSERT public.program_site_limit('advent') = 1;
  ASSERT (SELECT expires_at::date FROM program_applications WHERE user_id='00000000-0000-0000-0000-000000000001') = (now() + interval '1 year')::date;
  ASSERT pg_temp.err('BABEL-ASCENT-24') = 'ALREADY_CLAIMED', 'twice';
  ASSERT NOT EXISTS (SELECT 1 FROM email_outbox WHERE user_id = '00000000-0000-0000-0000-000000000001'), 'no email';
  -- user with an active educator plan cannot claim
  INSERT INTO program_applications (user_id, track, org_name, applicant_role, school_email, status, expires_at)
  VALUES ('00000000-0000-0000-0000-000000000004','educator','School','Teacher','t@s.edu','approved', now()+interval '200 days');
  PERFORM pg_temp.as_user('00000000-0000-0000-0000-000000000004'); ASSERT pg_temp.err('BABEL-ASCENT-24') = 'ALREADY_ACTIVE', 'active';
  -- status
  ASSERT (public.program_campaign_status('advent-2026')->>'remaining')::int = 499, 'remaining';
  ASSERT (public.program_campaign_status('advent-2026')->>'open')::boolean, 'open';
  ASSERT public.program_campaign_status('nope') IS NULL;
  -- cap
  UPDATE program_campaigns SET max_claims = 1;
  PERFORM pg_temp.as_user('00000000-0000-0000-0000-000000000002'); ASSERT pg_temp.err('BABEL-ASCENT-24') = 'CLAIMS_FULL', 'full';
  -- closed
  UPDATE program_campaigns SET max_claims = 500, active = false;
  ASSERT pg_temp.err('BABEL-ASCENT-24') = 'CLAIMS_CLOSED', 'inactive';
  UPDATE program_campaigns SET active = true, ends_at = now() - interval '1 minute', starts_at = now() - interval '1 day';
  ASSERT pg_temp.err('BABEL-ASCENT-24') = 'CLAIMS_CLOSED', 'ended';
  UPDATE program_campaigns SET ends_at = '2027-01-31 23:59:59-07', starts_at = '2026-11-30 00:00:00-07';
  -- unknown campaign
  BEGIN PERFORM public.redeem_program_code('nope','x'); ASSERT false; EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM='INVALID_CODE'; END;
  -- second user claims
  ASSERT pg_temp.err('BABEL-ASCENT-24') = 'ok', 'user2';
  -- maintenance: near expiry gets no reminder for advent, educator does
  UPDATE program_applications SET expires_at = now() + interval '10 days';
  PERFORM public.run_program_maintenance();
  ASSERT (SELECT count(*) FROM email_outbox WHERE kind='program_renewal' AND payload->>'track'='advent') = 0, 'no advent reminder';
  ASSERT (SELECT count(*) FROM email_outbox WHERE kind='program_renewal' AND payload->>'track'='educator') = 1, 'educator reminder';
  -- expiry restores tier
  UPDATE program_applications SET expires_at = now() - interval '1 second' WHERE track='advent';
  PERFORM public.run_program_maintenance();
  ASSERT (SELECT tier FROM user_profiles WHERE id='00000000-0000-0000-0000-000000000001') = 'basic', 'tier back';
  ASSERT (SELECT status FROM program_applications WHERE user_id='00000000-0000-0000-0000-000000000001') = 'expired';
  -- expired claimer cannot claim again
  PERFORM pg_temp.as_user('00000000-0000-0000-0000-000000000001'); ASSERT pg_temp.err('BABEL-ASCENT-24') = 'ALREADY_CLAIMED', 'again after expiry';
END $$;

-- privileges as authenticated
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000005', true);
SELECT public.redeem_program_code('advent-2026','BABEL-ASCENT-24') IS NOT NULL AS claimed_as_authenticated;
DO $$ BEGIN PERFORM 1 FROM public.program_campaigns; ASSERT false, 'campaigns readable'; EXCEPTION WHEN insufficient_privilege THEN NULL; END $$;
RESET ROLE;
SET LOCAL ROLE anon;
SELECT (public.program_campaign_status('advent-2026')->>'remaining') AS anon_sees_remaining;
DO $$ BEGIN PERFORM public.redeem_program_code('advent-2026','x'); ASSERT false, 'anon redeem'; EXCEPTION WHEN insufficient_privilege THEN NULL; END $$;
RESET ROLE;
SELECT 'ALL PASSED';
ROLLBACK;
