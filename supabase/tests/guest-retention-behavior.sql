-- Behavioral test for 20261212220000_guest_data_retention.sql.
-- Run as a superuser against a disposable database after migrations. Plain SQL
-- (no pgTAP): any failed ASSERT aborts with an error. Everything rolls back.
-- Do not run against production.
BEGIN;

-- People. "old" = 40 days ago, past the 30-day cutoff.
--   g1  guest, old, with an old and a new letter and audit
--   g2  guest, old, idle, owns nothing           -> deleted
--   g3  guest, old, but its session was used 2 days ago
--   g4  guest, created 5 days ago, owns nothing
--   g5  guest, old, idle, owns only an old letter -> deleted once the letter is
--   g6  guest, old letter, signs up before the delete runs
--   a1  account, old, with an old letter and audit
INSERT INTO auth.users (id, is_anonymous, created_at, last_sign_in_at) VALUES
  ('00000000-0000-0000-0000-0000000000a1', true,  now() - interval '40 days', now() - interval '40 days'),
  ('00000000-0000-0000-0000-0000000000a2', true,  now() - interval '40 days', now() - interval '40 days'),
  ('00000000-0000-0000-0000-0000000000a3', true,  now() - interval '40 days', now() - interval '40 days'),
  ('00000000-0000-0000-0000-0000000000a4', true,  now() - interval '5 days',  now() - interval '5 days'),
  ('00000000-0000-0000-0000-0000000000a5', true,  now() - interval '40 days', NULL),
  ('00000000-0000-0000-0000-0000000000a6', true,  now() - interval '40 days', now() - interval '40 days'),
  ('00000000-0000-0000-0000-0000000000b1', false, now() - interval '40 days', now() - interval '40 days');

INSERT INTO auth.sessions (user_id, created_at, updated_at) VALUES
  ('00000000-0000-0000-0000-0000000000a3', now() - interval '40 days', now() - interval '2 days');

INSERT INTO public.demand_letters (id, user_id, file_name, file_storage_path, created_at) VALUES
  ('00000000-0000-0000-0000-00000000d101', '00000000-0000-0000-0000-0000000000a1', 'old.pdf', '00000000-0000-0000-0000-0000000000a1/00000000-0000-0000-0000-00000000d101/old.pdf', now() - interval '31 days'),
  ('00000000-0000-0000-0000-00000000d102', '00000000-0000-0000-0000-0000000000a1', 'new.pdf', NULL, now() - interval '29 days'),
  ('00000000-0000-0000-0000-00000000d501', '00000000-0000-0000-0000-0000000000a5', 'g5.pdf', NULL, now() - interval '35 days'),
  ('00000000-0000-0000-0000-00000000d601', '00000000-0000-0000-0000-0000000000a6', 'g6.pdf', NULL, now() - interval '35 days'),
  ('00000000-0000-0000-0000-00000000db01', '00000000-0000-0000-0000-0000000000b1', 'acct.pdf', 'x/acct.pdf', now() - interval '300 days');

INSERT INTO public.shared_analysis_links (share_token, letter_id, created_by) VALUES
  ('retention-test-token', '00000000-0000-0000-0000-00000000d101', '00000000-0000-0000-0000-0000000000a1');

INSERT INTO public.accessibility_audits (id, url_scanned, user_id, created_at) VALUES
  ('00000000-0000-0000-0000-00000000aa01', 'https://old.example.invalid', '00000000-0000-0000-0000-0000000000a1', now() - interval '31 days'),
  ('00000000-0000-0000-0000-00000000aa02', 'https://new.example.invalid', '00000000-0000-0000-0000-0000000000a1', now() - interval '29 days'),
  ('00000000-0000-0000-0000-00000000ab01', 'https://acct.example.invalid', '00000000-0000-0000-0000-0000000000b1', now() - interval '300 days');

INSERT INTO public.violations (audit_id, wcag_guideline, severity, title, description) VALUES
  ('00000000-0000-0000-0000-00000000aa01', '1.1.1', 'serious', 'Alt text', 'old guest violation'),
  ('00000000-0000-0000-0000-00000000ab01', '1.1.1', 'serious', 'Alt text', 'account violation');

-- Browsers cannot reach any of it; only the service role gets the four worker calls.
DO $$
DECLARE
  fn text;
BEGIN
  FOREACH fn IN ARRAY ARRAY[
    'public.guest_retention_cutoff()', 'public.is_idle_empty_guest(uuid)',
    'public.purge_expired_guest_audits(integer)', 'public.run_guest_retention()',
    'public.list_expired_guest_letters(integer)', 'public.delete_expired_guest_letters(uuid[])',
    'public.list_idle_empty_guests(integer)', 'public.delete_idle_empty_guests(uuid[])'
  ] LOOP
    ASSERT NOT has_function_privilege('anon', fn, 'EXECUTE'), 'anon cannot run ' || fn;
    ASSERT NOT has_function_privilege('authenticated', fn, 'EXECUTE'), 'authenticated cannot run ' || fn;
  END LOOP;
  ASSERT has_function_privilege('service_role', 'public.list_expired_guest_letters(integer)', 'EXECUTE'), 'service role lists letters';
  ASSERT has_function_privilege('service_role', 'public.delete_expired_guest_letters(uuid[])', 'EXECUTE'), 'service role deletes letters';
  ASSERT has_function_privilege('service_role', 'public.list_idle_empty_guests(integer)', 'EXECUTE'), 'service role lists guests';
  ASSERT has_function_privilege('service_role', 'public.delete_idle_empty_guests(uuid[])', 'EXECUTE'), 'service role deletes guests';
  ASSERT NOT has_function_privilege('service_role', 'public.run_guest_retention()', 'EXECUTE'), 'only cron runs the job';
  ASSERT NOT has_function_privilege('service_role', 'public.purge_expired_guest_audits(integer)', 'EXECUTE'), 'only cron purges audits';
END $$;

-- The job is scheduled.
DO $$
BEGIN
  ASSERT (SELECT count(*) FROM cron.job WHERE jobname = 'guest-retention-hourly' AND command = 'SELECT public.run_guest_retention()') = 1, 'hourly job scheduled';
END $$;

-- Audits: the cron run deletes only expired guest audits. Without Vault
-- secrets it wakes nothing.
DO $$
DECLARE
  v_request bigint;
BEGIN
  v_request := public.run_guest_retention();
  ASSERT v_request IS NULL, 'no function call without the worker secrets';
  ASSERT NOT EXISTS (SELECT 1 FROM public.accessibility_audits WHERE id = '00000000-0000-0000-0000-00000000aa01'), 'expired guest audit deleted';
  ASSERT NOT EXISTS (SELECT 1 FROM public.violations WHERE description = 'old guest violation'), 'its violations go with it';
  ASSERT EXISTS (SELECT 1 FROM public.accessibility_audits WHERE id = '00000000-0000-0000-0000-00000000aa02'), 'recent guest audit kept';
  ASSERT EXISTS (SELECT 1 FROM public.accessibility_audits WHERE id = '00000000-0000-0000-0000-00000000ab01'), 'account audit kept, however old';
  ASSERT EXISTS (SELECT 1 FROM public.violations WHERE description = 'account violation'), 'account violations kept';
  ASSERT public.purge_expired_guest_audits() = 0, 'a second run finds nothing';
END $$;

-- Letters: listed with their file paths, account letters never.
DO $$
DECLARE
  v_ids uuid[];
BEGIN
  SELECT array_agg(letter_id ORDER BY letter_id) INTO v_ids FROM public.list_expired_guest_letters(100);
  ASSERT v_ids = ARRAY[
    '00000000-0000-0000-0000-00000000d101',
    '00000000-0000-0000-0000-00000000d501',
    '00000000-0000-0000-0000-00000000d601'
  ]::uuid[], 'only expired guest letters are listed: ' || coalesce(v_ids::text, 'none');
  ASSERT (SELECT file_storage_path FROM public.list_expired_guest_letters(100) WHERE letter_id = '00000000-0000-0000-0000-00000000d101')
    = '00000000-0000-0000-0000-0000000000a1/00000000-0000-0000-0000-00000000d101/old.pdf', 'the file path comes with it';
  ASSERT (SELECT count(*) FROM public.list_expired_guest_letters(1)) = 1, 'the limit is honoured';
END $$;

-- g6 signs up between the list and the delete.
UPDATE auth.users SET is_anonymous = false, email = 'g6@example.invalid' WHERE id = '00000000-0000-0000-0000-0000000000a6';

DO $$
DECLARE
  v_deleted integer;
BEGIN
  -- Passing ids it must refuse: a recent guest letter, a converted guest's, an account's.
  v_deleted := public.delete_expired_guest_letters(ARRAY[
    '00000000-0000-0000-0000-00000000d101',
    '00000000-0000-0000-0000-00000000d102',
    '00000000-0000-0000-0000-00000000d501',
    '00000000-0000-0000-0000-00000000d601',
    '00000000-0000-0000-0000-00000000db01'
  ]::uuid[]);
  ASSERT v_deleted = 2, 'deleted exactly the two expired guest letters, got ' || v_deleted;
  ASSERT NOT EXISTS (SELECT 1 FROM public.demand_letters WHERE id IN ('00000000-0000-0000-0000-00000000d101', '00000000-0000-0000-0000-00000000d501')), 'expired guest letters gone';
  ASSERT NOT EXISTS (SELECT 1 FROM public.shared_analysis_links WHERE share_token = 'retention-test-token'), 'their share links go with them';
  ASSERT EXISTS (SELECT 1 FROM public.demand_letters WHERE id = '00000000-0000-0000-0000-00000000d102'), 'recent guest letter kept';
  ASSERT EXISTS (SELECT 1 FROM public.demand_letters WHERE id = '00000000-0000-0000-0000-00000000d601'), 'a guest who signed up keeps their letter';
  ASSERT EXISTS (SELECT 1 FROM public.demand_letters WHERE id = '00000000-0000-0000-0000-00000000db01'), 'account letter kept, however old';
  ASSERT public.delete_expired_guest_letters(NULL) = 0, 'null is a no-op';
END $$;

-- Guests: only idle, empty, old guests.
DO $$
DECLARE
  v_ids uuid[];
  v_deleted integer;
BEGIN
  SELECT array_agg(user_id ORDER BY user_id) INTO v_ids FROM public.list_idle_empty_guests(100);
  ASSERT v_ids = ARRAY[
    '00000000-0000-0000-0000-0000000000a2',
    '00000000-0000-0000-0000-0000000000a5'
  ]::uuid[], 'only idle empty guests are listed: ' || coalesce(v_ids::text, 'none');

  v_deleted := public.delete_idle_empty_guests(ARRAY[
    '00000000-0000-0000-0000-0000000000a1',
    '00000000-0000-0000-0000-0000000000a2',
    '00000000-0000-0000-0000-0000000000a3',
    '00000000-0000-0000-0000-0000000000a4',
    '00000000-0000-0000-0000-0000000000a5',
    '00000000-0000-0000-0000-0000000000a6',
    '00000000-0000-0000-0000-0000000000b1'
  ]::uuid[]);
  ASSERT v_deleted = 2, 'deleted exactly two guests, got ' || v_deleted;
  ASSERT NOT EXISTS (SELECT 1 FROM auth.users WHERE id IN ('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a5')), 'idle empty guests gone';
  ASSERT EXISTS (SELECT 1 FROM auth.users WHERE id = '00000000-0000-0000-0000-0000000000a1'), 'guest with recent data kept';
  ASSERT EXISTS (SELECT 1 FROM auth.users WHERE id = '00000000-0000-0000-0000-0000000000a3'), 'guest with a recently used session kept';
  ASSERT EXISTS (SELECT 1 FROM auth.users WHERE id = '00000000-0000-0000-0000-0000000000a4'), 'new guest kept';
  ASSERT EXISTS (SELECT 1 FROM auth.users WHERE id = '00000000-0000-0000-0000-0000000000a6'), 'converted guest kept';
  ASSERT EXISTS (SELECT 1 FROM auth.users WHERE id = '00000000-0000-0000-0000-0000000000b1'), 'account kept';
END $$;

-- Nothing left to wake the function for.
DO $$
BEGIN
  ASSERT NOT EXISTS (SELECT 1 FROM public.list_expired_guest_letters(1)), 'no expired guest letters left';
  ASSERT NOT EXISTS (SELECT 1 FROM public.list_idle_empty_guests(1)), 'no idle guests left';
END $$;

SELECT 'guest-retention-behavior: all assertions passed' AS result;

ROLLBACK;
