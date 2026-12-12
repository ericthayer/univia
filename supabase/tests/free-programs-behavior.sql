-- Behavioral test for the free Education and Nonprofit & School plans (20261129200000_free_programs).
-- Run on a disposable Supabase database built from every migration, as a superuser.
-- Everything rolls back. Do not run against production.
BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap;

SELECT plan(61);

CREATE SCHEMA test_helpers;

CREATE FUNCTION test_helpers.act_as(target_role text, target_user uuid) RETURNS void
LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claim.sub', coalesce(target_user::text, ''), true);
  PERFORM set_config('request.jwt.claim.role', target_role, true);
  PERFORM set_config(
    'request.jwt.claims',
    json_build_object('sub', target_user, 'role', target_role)::text,
    true
  );
  EXECUTE format('SET LOCAL ROLE %I', target_role);
END;
$$;

CREATE FUNCTION test_helpers.act_as_system() RETURNS void
LANGUAGE plpgsql AS $$
BEGIN
  RESET ROLE;
  PERFORM set_config('request.jwt.claim.sub', '', true);
  PERFORM set_config('request.jwt.claim.role', '', true);
  PERFORM set_config('request.jwt.claims', '', true);
END;
$$;

-- The raw token from the confirmation email of the account's unconfirmed request.
CREATE FUNCTION test_helpers.latest_token(p_user uuid) RETURNS text LANGUAGE sql AS $$
  SELECT mail.payload->>'token' FROM public.email_outbox AS mail
  WHERE mail.user_id = p_user AND mail.kind = 'program_verify'
    AND encode(sha256(convert_to(mail.payload->>'token', 'UTF8')), 'hex') = (
      SELECT token_hash FROM public.program_applications WHERE user_id = p_user AND status = 'awaiting_email'
    )
$$;
CREATE FUNCTION test_helpers.tier(p_user uuid) RETURNS text LANGUAGE sql AS $$
  SELECT tier FROM public.user_profiles WHERE id = p_user
$$;
CREATE FUNCTION test_helpers.mail(p_kind text) RETURNS bigint LANGUAGE sql AS $$
  SELECT count(*) FROM public.email_outbox WHERE kind = p_kind
$$;

GRANT USAGE ON SCHEMA test_helpers TO authenticated, anon, service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA test_helpers TO authenticated, anon, service_role;

-- A guest, a teacher with a .edu address, a teacher at a .org district, a
-- nonprofit director, an admin and a bystander.
INSERT INTO auth.users (id, email, is_anonymous) VALUES
  ('00000000-0000-0000-0000-0000000000a1', NULL, true),
  ('00000000-0000-0000-0000-0000000000b1', 'teacher@gmail.example', false),
  ('00000000-0000-0000-0000-0000000000b2', 'pat@gmail.example', false),
  ('00000000-0000-0000-0000-0000000000b3', 'director@helpinghands.org', false),
  ('00000000-0000-0000-0000-0000000000e1', 'admin@univia.example', false),
  ('00000000-0000-0000-0000-0000000000b4', 'other@gmail.example', false);
UPDATE public.user_profiles SET is_admin = true WHERE id = '00000000-0000-0000-0000-0000000000e1';

-- Domain rules
SELECT ok(public.is_academic_domain('mail.state.edu') AND public.is_academic_domain('lincoln.k12.or.us')
  AND public.is_academic_domain('uni.edu.au') AND public.is_academic_domain('ox.ac.uk'), 'academic domains are recognised');
SELECT ok(NOT public.is_academic_domain('edu') AND NOT public.is_academic_domain('gmail.com')
  AND NOT public.is_academic_domain('education.org'), 'other domains are not');
SELECT ok(public.program_domain_matches('helpinghands.org', 'https://www.helpinghands.org/about')
  AND public.program_domain_matches('staff.district.org', 'district.org')
  AND NOT public.program_domain_matches('gmail.com', 'helpinghands.org'), 'email domains are matched to websites');

-- Guests and signed-out visitors cannot apply
SELECT test_helpers.act_as('authenticated', '00000000-0000-0000-0000-0000000000a1');
SELECT throws_ok($$ SELECT public.start_educator_application('a@state.edu', 'State', NULL, 'Teacher') $$,
  'P0001', 'NOT_SIGNED_IN', 'guests cannot apply');
SELECT test_helpers.act_as('anon', NULL);
SELECT throws_ok($$ SELECT public.my_program_status() $$, '42501', NULL, 'signed-out visitors cannot read status');

-- Educator with an academic email: confirmation link, then approved
SELECT test_helpers.act_as('authenticated', '00000000-0000-0000-0000-0000000000b1');
SELECT throws_ok($$ SELECT public.start_educator_application('not-an-email', 'State', NULL, 'Teacher') $$,
  'P0001', 'INVALID_EMAIL', 'a malformed email is refused');
SELECT throws_ok($$ SELECT public.start_educator_application('me@gmail.example', 'State', NULL, 'Teacher') $$,
  'P0001', 'WEBSITE_REQUIRED', 'a non-school domain needs the school website');
SELECT is(public.start_educator_application('Teacher@Mail.State.EDU', 'State University', NULL, 'Teacher'),
  'awaiting_email', 'the request waits for the email link');
SELECT is((public.my_program_status()->'application'->>'status'), 'awaiting_email', 'the applicant sees it waiting');
SELECT is((public.my_program_status()->'application'->>'school_email'), 'teacher@mail.state.edu', 'the address is stored in lower case');
SELECT throws_ok($$ SELECT count(*) FROM public.program_applications $$, '42501', NULL, 'applicants cannot read the table');
SELECT throws_ok($$ SELECT public.confirm_program_email('x') $$, '42501', NULL, 'browsers cannot confirm a token directly');
SELECT throws_ok($$ SELECT public.admin_list_program_applications('all') $$, 'P0001', 'NOT_ALLOWED', 'non-admins cannot list applications');

SELECT test_helpers.act_as_system();
SELECT is(test_helpers.mail('program_verify'), 1::bigint, 'one confirmation email is queued');
SELECT is((SELECT to_email FROM public.email_outbox WHERE kind = 'program_verify'), 'teacher@mail.state.edu', 'sent to the school address');
SELECT is((SELECT token_hash FROM public.program_applications WHERE user_id = '00000000-0000-0000-0000-0000000000b1'),
  encode(sha256(convert_to(test_helpers.latest_token('00000000-0000-0000-0000-0000000000b1'), 'UTF8')), 'hex'),
  'only the hash of the token is kept on the application');

SELECT test_helpers.act_as('service_role', NULL);
SELECT is(public.confirm_program_email(repeat('0', 64)), 'invalid', 'an unknown token is invalid');
CREATE TEMP TABLE first_token ON COMMIT DROP AS SELECT test_helpers.latest_token('00000000-0000-0000-0000-0000000000b1') AS token;
SELECT is(public.confirm_program_email((SELECT token FROM first_token)), 'approved',
  'an academic address is approved on confirmation');
SELECT is(public.confirm_program_email((SELECT token FROM first_token)), 'invalid',
  'the link works once');
SELECT test_helpers.act_as_system();
SELECT is(test_helpers.tier('00000000-0000-0000-0000-0000000000b1'), 'pro', 'the account moves to Monitor');
SELECT ok(public.monitor_enabled_for('00000000-0000-0000-0000-0000000000b1'), 'and can use Monitor');
SELECT is(public.monitor_site_limit_for('00000000-0000-0000-0000-0000000000b1'), 1, 'with one site');
SELECT ok((SELECT expires_at BETWEEN now() + interval '364 days' AND now() + interval '366 days'
  FROM public.program_applications WHERE user_id = '00000000-0000-0000-0000-0000000000b1' AND status = 'approved'),
  'for 12 months');
SELECT is(test_helpers.mail('program_decision'), 1::bigint, 'an approval email is queued');

SELECT test_helpers.act_as('authenticated', '00000000-0000-0000-0000-0000000000b1');
SELECT throws_ok($$ SELECT public.start_educator_application('teacher@mail.state.edu', 'State', NULL, 'Teacher') $$,
  'P0001', 'ALREADY_ACTIVE', 'members cannot apply again until renewal opens');
SELECT is((public.my_program_status()->'membership'->>'track'), 'educator', 'the member sees the membership');
SELECT is(public.my_monitor_site_limit(), 1, 'and their site limit');
SELECT public.create_site('Class site', 'https://class.example.com', ARRAY['https://class.example.com/']);
SELECT throws_ok($$ SELECT public.create_site('Second', 'https://second.example.com', ARRAY['https://second.example.com/']) $$,
  'P0001', 'SITE_LIMIT', 'a second site is refused');

-- The same school address cannot back a second account
SELECT test_helpers.act_as('authenticated', '00000000-0000-0000-0000-0000000000b4');
SELECT throws_ok($$ SELECT public.start_educator_application('teacher@mail.state.edu', 'State', NULL, 'Student') $$,
  'P0001', 'EMAIL_IN_USE', 'an address already backing a membership is refused');

-- Educator at a non-academic domain: confirmed, then reviewed by an admin
SELECT test_helpers.act_as('authenticated', '00000000-0000-0000-0000-0000000000b2');
SELECT public.start_educator_application('pat@district.org', 'Lincoln District', 'https://www.district.org', 'Teacher');
SELECT public.start_educator_application('pat@district.org', 'Lincoln District', 'https://www.district.org', 'Teacher');
SELECT test_helpers.act_as_system();
SELECT is((SELECT count(*) FROM public.program_applications WHERE user_id = '00000000-0000-0000-0000-0000000000b2'), 1::bigint,
  'sending the link again replaces the request');
SELECT test_helpers.act_as('service_role', NULL);
SELECT is(public.confirm_program_email(test_helpers.latest_token('00000000-0000-0000-0000-0000000000b2')), 'pending_review',
  'a confirmed non-academic address goes to review');
SELECT test_helpers.act_as_system();
SELECT is(test_helpers.mail('program_admin_notice'), 1::bigint, 'admins are told an application is waiting');
SELECT ok(NOT public.monitor_enabled_for('00000000-0000-0000-0000-0000000000b2'), 'no access while in review');

-- Organization application
SELECT test_helpers.act_as('authenticated', '00000000-0000-0000-0000-0000000000b3');
SELECT throws_ok($$ SELECT public.submit_organization_application('nonprofit', 'Helping Hands', 'helpinghands.org', NULL, 'Director', NULL) $$,
  'P0001', 'INVALID_EIN', 'nonprofits need an EIN');
SELECT throws_ok($$ SELECT public.submit_organization_application('nonprofit', 'Helping Hands', 'helpinghands.org', '12-345', 'Director', NULL) $$,
  'P0001', 'INVALID_EIN', 'an EIN has nine digits');
SELECT is(public.submit_organization_application('nonprofit', 'Helping Hands', 'https://helpinghands.org', '12-3456789', 'Director', 'Food bank'),
  'pending_review', 'a nonprofit application goes to review');
SELECT throws_ok($$ SELECT public.submit_organization_application('nonprofit', 'Helping Hands', 'helpinghands.org', '123456789', 'Director', NULL) $$,
  'P0001', 'ALREADY_PENDING', 'one application at a time');

-- Submitting and withdrawing cannot be repeated to flood admins
SELECT test_helpers.act_as('authenticated', '00000000-0000-0000-0000-0000000000b4');
SELECT public.submit_organization_application('school', 'Lincoln High', 'lincoln.example.org', NULL, 'Librarian', NULL);
SELECT public.withdraw_program_application();
SELECT public.submit_organization_application('school', 'Lincoln High', 'lincoln.example.org', NULL, 'Librarian', NULL);
SELECT public.withdraw_program_application();
SELECT public.submit_organization_application('school', 'Lincoln High', 'lincoln.example.org', NULL, 'Librarian', NULL);
SELECT public.withdraw_program_application();
SELECT throws_ok($$ SELECT public.submit_organization_application('school', 'Lincoln High', 'lincoln.example.org', NULL, 'Librarian', NULL) $$,
  'P0001', 'SUBMIT_LIMIT', 'a fourth organization application in a day is refused, withdrawn ones included');
SELECT throws_ok($$ SELECT public.admin_active_program_user_ids() $$, 'P0001', 'NOT_ALLOWED', 'non-admins cannot list members');

-- Admin review
SELECT test_helpers.act_as('authenticated', '00000000-0000-0000-0000-0000000000e1');
SELECT is((SELECT count(*) FROM public.admin_list_program_applications('pending')), 2::bigint, 'admins see both waiting applications');
SELECT is((SELECT count(*) FROM public.admin_active_program_user_ids()), 1::bigint, 'admins can list every active member for billing');
SELECT is((SELECT ein FROM public.admin_list_program_applications('pending') WHERE track = 'organization'), '123456789', 'with the EIN digits');
SELECT ok((SELECT domain_matches_website FROM public.admin_list_program_applications('pending') WHERE track = 'organization'),
  'and whether the applicant''s email matches the website');
SELECT is(public.admin_decide_program_application(
  (SELECT id FROM public.admin_list_program_applications('pending') WHERE track = 'organization'), true, NULL), 'approved',
  'an admin approves the nonprofit');
SELECT is(public.admin_decide_program_application(
  (SELECT id FROM public.admin_list_program_applications('pending') WHERE track = 'educator'), false, 'Could not confirm the school'), 'declined',
  'and declines the other');
SELECT throws_ok($$ SELECT public.admin_decide_program_application(
  (SELECT id FROM public.admin_list_program_applications('closed') LIMIT 1), true, NULL) $$,
  'P0001', 'INVALID_STATE', 'a decided application cannot be decided again');
SELECT ok('00000000-0000-0000-0000-0000000000b3'::uuid IN (SELECT public.admin_active_program_user_ids()), 'the approved organization is listed as a member');
SELECT test_helpers.act_as_system();
SELECT is(public.monitor_site_limit_for('00000000-0000-0000-0000-0000000000b3'), 3, 'organizations get three sites');
SELECT is(test_helpers.tier('00000000-0000-0000-0000-0000000000b2'), 'basic', 'a declined applicant stays on Free');
SELECT test_helpers.act_as('authenticated', '00000000-0000-0000-0000-0000000000b2');
SELECT is((public.my_program_status()->'last_closed'->>'decision_note'), 'Could not confirm the school', 'and sees the reason');

-- Renewal reminder, then expiry
SELECT test_helpers.act_as_system();
UPDATE public.program_applications SET expires_at = now() + interval '20 days'
WHERE user_id = '00000000-0000-0000-0000-0000000000b1' AND status = 'approved';
SELECT public.run_program_maintenance();
SELECT public.run_program_maintenance();
SELECT is(test_helpers.mail('program_renewal'), 1::bigint, 'one reminder is queued 30 days ahead');

-- Renewal adds 12 months on top of the time left
SELECT test_helpers.act_as('authenticated', '00000000-0000-0000-0000-0000000000b1');
SELECT public.start_educator_application('teacher@mail.state.edu', 'State University', NULL, 'Teacher');
SELECT test_helpers.act_as('service_role', NULL);
SELECT is(public.confirm_program_email(test_helpers.latest_token('00000000-0000-0000-0000-0000000000b1')), 'approved', 'renewal is approved');
SELECT test_helpers.act_as_system();
SELECT ok((SELECT expires_at > now() + interval '380 days' FROM public.program_applications
  WHERE user_id = '00000000-0000-0000-0000-0000000000b1' AND status = 'approved'), 'keeping the days that were left');

UPDATE public.program_applications SET expires_at = now() - interval '1 minute'
WHERE user_id = '00000000-0000-0000-0000-0000000000b1' AND status = 'approved';
SELECT is(public.run_program_maintenance(), 1, 'maintenance ends an expired membership');
SELECT is(test_helpers.tier('00000000-0000-0000-0000-0000000000b1'), 'basic', 'the account goes back to Free');
SELECT ok(NOT public.monitor_enabled_for('00000000-0000-0000-0000-0000000000b1'), 'Monitor access ends');
SELECT is((SELECT count(*) FROM public.sites WHERE owner_id = '00000000-0000-0000-0000-0000000000b1'), 1::bigint, 'the site is kept');
SELECT test_helpers.act_as('authenticated', '00000000-0000-0000-0000-0000000000b1');
SELECT is((public.my_program_status()->'last_closed'->>'status'), 'expired', 'the member sees the plan ended');
SELECT ok((public.my_program_status()->'last_closed'->>'expires_at')::timestamptz < now(), 'with the date it ended');
SELECT test_helpers.act_as_system();

-- Revoking
SELECT test_helpers.act_as('authenticated', '00000000-0000-0000-0000-0000000000e1');
SELECT public.admin_revoke_program_membership(
  (SELECT id FROM public.admin_list_program_applications('active') WHERE track = 'organization'), 'No longer eligible');
SELECT test_helpers.act_as_system();
SELECT is(test_helpers.tier('00000000-0000-0000-0000-0000000000b3'), 'basic', 'revoking returns the account to Free');

-- Program mail is claimed with its stored recipient and payload
SELECT test_helpers.act_as('service_role', NULL);
SELECT ok((SELECT bool_and(payload ? 'type' AND to_email IS NOT NULL) FROM public.claim_email_outbox(20)), 'program mail is claimed ready to send');

SELECT * FROM finish();
ROLLBACK;
