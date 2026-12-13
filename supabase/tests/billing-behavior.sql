-- Behavioral test for paid Monitor subscriptions (20261202120000_billing_subscriptions).
-- Run on a disposable Supabase database built from every migration, as a superuser.
-- Everything rolls back. Do not run against production.
BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap;

SELECT plan(82);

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

-- A subscription as the webhook passes it on.
CREATE FUNCTION test_helpers.sub(p_id text, p_customer text, p_user uuid, p_status text,
  p_plan text DEFAULT 'monitor', p_extra integer DEFAULT 0) RETURNS jsonb
LANGUAGE sql AS $$
  SELECT jsonb_build_object(
    'id', p_id, 'customer', p_customer, 'user_id', p_user, 'status', p_status, 'plan', p_plan,
    'billing_interval', 'year', 'extra_sites', p_extra, 'cancel_at_period_end', false,
    'current_period_end', 1900000000, 'canceled_at', NULL, 'ended_at', NULL
  )
$$;
CREATE FUNCTION test_helpers.tier(p_user uuid) RETURNS text LANGUAGE sql AS $$
  SELECT tier FROM public.user_profiles WHERE id = p_user
$$;

GRANT USAGE ON SCHEMA test_helpers TO authenticated, anon, service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA test_helpers TO authenticated, anon, service_role;

-- Customers c1..c8, an agency account on enterprise, a guest and an admin.
INSERT INTO auth.users (id, email, is_anonymous) VALUES
  ('00000000-0000-0000-0000-0000000000c1', 'one@example.com', false),
  ('00000000-0000-0000-0000-0000000000c2', 'two@example.com', false),
  ('00000000-0000-0000-0000-0000000000c3', 'agency@example.com', false),
  ('00000000-0000-0000-0000-0000000000c4', 'four@example.com', false),
  ('00000000-0000-0000-0000-0000000000c5', 'five@example.com', false),
  ('00000000-0000-0000-0000-0000000000c6', 'six@example.com', false),
  ('00000000-0000-0000-0000-0000000000c7', 'seven@example.com', false),
  ('00000000-0000-0000-0000-0000000000c8', 'eight@example.com', false),
  ('00000000-0000-0000-0000-0000000000a1', NULL, true),
  ('00000000-0000-0000-0000-0000000000e1', 'admin@univia.example', false);
UPDATE public.user_profiles SET is_admin = true WHERE id = '00000000-0000-0000-0000-0000000000e1';
UPDATE public.user_profiles SET tier = 'enterprise' WHERE id = '00000000-0000-0000-0000-0000000000c3';

-- Only the webhook (service role) can apply events
SELECT test_helpers.act_as('authenticated', '00000000-0000-0000-0000-0000000000c1');
SELECT throws_ok($$ SELECT public.stripe_apply_event('evt_x', 'invoice.paid', NULL) $$,
  '42501', NULL, 'signed-in accounts cannot apply Stripe events');
SELECT throws_ok($$ SELECT public.refresh_access('00000000-0000-0000-0000-0000000000c1') $$,
  '42501', NULL, 'signed-in accounts cannot refresh access');
SELECT test_helpers.act_as('anon', NULL);
SELECT throws_ok($$ SELECT public.stripe_apply_event('evt_x', 'invoice.paid', NULL) $$,
  '42501', NULL, 'signed-out visitors cannot apply Stripe events');

-- A purchase
SELECT test_helpers.act_as('service_role', NULL);
SELECT is(public.stripe_apply_event('evt_1', 'checkout.session.completed',
  test_helpers.sub('sub_c1', 'cus_c1', '00000000-0000-0000-0000-0000000000c1', 'active')), 'applied', 'a purchase is applied');
SELECT test_helpers.act_as_system();
SELECT is(test_helpers.tier('00000000-0000-0000-0000-0000000000c1'), 'pro', 'the account moves to Monitor');
SELECT ok(public.monitor_enabled_for('00000000-0000-0000-0000-0000000000c1'), 'and gets Monitor access');
SELECT is(public.monitor_site_limit_for('00000000-0000-0000-0000-0000000000c1'), 1, 'with one site');
SELECT is((SELECT stripe_customer_id FROM public.billing_customers WHERE user_id = '00000000-0000-0000-0000-0000000000c1'),
  'cus_c1', 'the Stripe customer is remembered');
SELECT is((SELECT previous_tier FROM public.subscriptions WHERE id = 'sub_c1'), 'basic', 'and the tier it replaced');

-- Replays change nothing
SELECT test_helpers.act_as('service_role', NULL);
SELECT is(public.stripe_apply_event('evt_1', 'checkout.session.completed',
  test_helpers.sub('sub_c1', 'cus_c1', '00000000-0000-0000-0000-0000000000c1', 'canceled')), 'duplicate', 'a replayed event is reported as a duplicate');
SELECT test_helpers.act_as_system();
SELECT is((SELECT status FROM public.subscriptions WHERE id = 'sub_c1'), 'active', 'and does not change the subscription');
SELECT is((SELECT count(*)::integer FROM public.stripe_events WHERE id = 'evt_1'), 1, 'each event is recorded once');

-- Later events: the customer id alone finds the account, extra sites raise the cap
SELECT test_helpers.act_as('service_role', NULL);
SELECT is(public.stripe_apply_event('evt_2', 'customer.subscription.updated',
  test_helpers.sub('sub_c1', 'cus_c1', NULL, 'active', 'monitor', 2)), 'applied', 'an update without metadata is matched by customer');
SELECT test_helpers.act_as_system();
SELECT is(public.monitor_site_limit_for('00000000-0000-0000-0000-0000000000c1'), 3, 'two extra sites allow three');

-- A failed payment keeps access while Stripe retries
SELECT test_helpers.act_as('service_role', NULL);
SELECT is(public.stripe_apply_event('evt_3', 'invoice.payment_failed',
  test_helpers.sub('sub_c1', 'cus_c1', NULL, 'past_due', 'monitor', 2)), 'applied', 'a failed payment is applied');
SELECT test_helpers.act_as_system();
SELECT ok(public.monitor_enabled_for('00000000-0000-0000-0000-0000000000c1'), 'past due keeps Monitor access');
SELECT is(test_helpers.tier('00000000-0000-0000-0000-0000000000c1'), 'pro', 'and the tier');

-- Cancelled: access ends and the tier comes back
SELECT test_helpers.act_as('service_role', NULL);
SELECT is(public.stripe_apply_event('evt_4', 'customer.subscription.deleted',
  test_helpers.sub('sub_c1', 'cus_c1', NULL, 'canceled', 'monitor', 2)), 'applied', 'a cancellation is applied');
SELECT test_helpers.act_as_system();
SELECT ok(NOT public.monitor_enabled_for('00000000-0000-0000-0000-0000000000c1'), 'a cancelled plan loses Monitor access');
SELECT is(test_helpers.tier('00000000-0000-0000-0000-0000000000c1'), 'basic', 'and goes back to the tier it replaced');
SELECT is(public.monitor_site_limit_for('00000000-0000-0000-0000-0000000000c1'), 1, 'and to the default site cap');
SELECT is((SELECT previous_tier FROM public.subscriptions WHERE id = 'sub_c1'), NULL, 'the remembered tier is cleared');

-- Unpaid and other non-Monitor states grant nothing
SELECT test_helpers.act_as('service_role', NULL);
SELECT is(public.stripe_apply_event('evt_5', 'customer.subscription.created',
  test_helpers.sub('sub_c2', 'cus_c2', '00000000-0000-0000-0000-0000000000c2', 'incomplete')), 'applied', 'an incomplete checkout is stored');
SELECT test_helpers.act_as_system();
SELECT ok(NOT public.monitor_enabled_for('00000000-0000-0000-0000-0000000000c2'), 'but grants no access');
SELECT is(test_helpers.tier('00000000-0000-0000-0000-0000000000c2'), 'basic', 'and no tier');
SELECT test_helpers.act_as('service_role', NULL);
SELECT is(public.stripe_apply_event('evt_6', 'customer.subscription.updated',
  test_helpers.sub('sub_c2', 'cus_c2', NULL, 'active', NULL)), 'applied', 'a subscription to another product is stored');
SELECT test_helpers.act_as_system();
SELECT ok(NOT public.monitor_enabled_for('00000000-0000-0000-0000-0000000000c2'), 'but is not Monitor');

-- Events that cannot be matched or would move a customer are not applied
SELECT test_helpers.act_as('service_role', NULL);
SELECT is(public.stripe_apply_event('evt_7', 'invoice.paid',
  test_helpers.sub('sub_zz', 'cus_unknown', NULL, 'active')), 'unmatched', 'an unknown customer with no account is unmatched');
SELECT is(public.stripe_apply_event('evt_8', 'invoice.paid',
  test_helpers.sub('sub_g', 'cus_g', '00000000-0000-0000-0000-0000000000a1', 'active')), 'unmatched', 'a guest account is not matched');
SELECT is(public.stripe_apply_event('evt_9', 'invoice.paid',
  test_helpers.sub('sub_c1', 'cus_c1', '00000000-0000-0000-0000-0000000000c2', 'active')), 'conflict', 'another account cannot take over a customer');
SELECT is(public.stripe_apply_event('evt_10', 'invoice.paid',
  test_helpers.sub('sub_c1b', 'cus_c1b', '00000000-0000-0000-0000-0000000000c1', 'active')), 'conflict', 'an account keeps one Stripe customer');
SELECT is(public.stripe_apply_event('evt_11', 'charge.refunded', NULL), 'ignored', 'events without a subscription are recorded and ignored');
SELECT test_helpers.act_as_system();
SELECT is((SELECT count(*)::integer FROM public.subscriptions WHERE id IN ('sub_zz', 'sub_g', 'sub_c1b')), 0, 'none of those stored a subscription');
SELECT is((SELECT user_id FROM public.subscriptions WHERE id = 'sub_c1'), '00000000-0000-0000-0000-0000000000c1'::uuid, 'and the customer stayed with its account');
SELECT is((SELECT outcome FROM public.stripe_events WHERE id = 'evt_9'), 'conflict', 'outcomes are kept for review');

-- A hand-set tier is never lowered
SELECT test_helpers.act_as('service_role', NULL);
SELECT public.stripe_apply_event('evt_12', 'customer.subscription.created',
  test_helpers.sub('sub_c3', 'cus_c3', '00000000-0000-0000-0000-0000000000c3', 'active'));
SELECT public.stripe_apply_event('evt_13', 'customer.subscription.deleted',
  test_helpers.sub('sub_c3', 'cus_c3', NULL, 'canceled'));
SELECT test_helpers.act_as_system();
SELECT is(test_helpers.tier('00000000-0000-0000-0000-0000000000c3'), 'enterprise', 'an enterprise account stays enterprise through a plan and its end');

-- A tier set by hand after a paid plan raised it is kept when the plan ends
SELECT test_helpers.act_as('service_role', NULL);
SELECT public.stripe_apply_event('evt_17', 'customer.subscription.created',
  test_helpers.sub('sub_c2b', 'cus_c2', '00000000-0000-0000-0000-0000000000c2', 'active'));
SELECT test_helpers.act_as_system();
SELECT is((SELECT previous_tier FROM public.subscriptions WHERE id = 'sub_c2b'), 'basic', 'a paid plan remembers the tier it raised');
UPDATE public.user_profiles SET tier = 'enterprise' WHERE id = '00000000-0000-0000-0000-0000000000c2';
UPDATE public.user_profiles SET tier = 'pro' WHERE id = '00000000-0000-0000-0000-0000000000c2';
SELECT is((SELECT previous_tier FROM public.subscriptions WHERE id = 'sub_c2b'), NULL, 'an admin changing the tier makes it forget');
SELECT test_helpers.act_as('service_role', NULL);
SELECT public.stripe_apply_event('evt_18', 'customer.subscription.deleted',
  test_helpers.sub('sub_c2b', 'cus_c2', NULL, 'canceled'));
SELECT test_helpers.act_as_system();
SELECT is(test_helpers.tier('00000000-0000-0000-0000-0000000000c2'), 'pro', 'so the hand-set tier survives the end of the plan');

-- Paid first, then a free plan that ends: the paid plan still gives the tier back at the end
INSERT INTO public.program_applications (id, user_id, track, org_type, org_name, website, applicant_role, status)
VALUES ('00000000-0000-0000-0000-00000000f004', '00000000-0000-0000-0000-0000000000c4', 'organization', 'school',
  'Lincoln School', 'lincoln.example', 'Teacher', 'pending_review');
SELECT test_helpers.act_as('service_role', NULL);
SELECT public.stripe_apply_event('evt_14', 'customer.subscription.created',
  test_helpers.sub('sub_c4', 'cus_c4', '00000000-0000-0000-0000-0000000000c4', 'active'));
SELECT test_helpers.act_as_system();
SELECT public.grant_program_membership('00000000-0000-0000-0000-00000000f004', '00000000-0000-0000-0000-0000000000e1');
SET CONSTRAINTS public.program_applications_refresh_access IMMEDIATE;
SET CONSTRAINTS public.program_applications_refresh_access DEFERRED;
SELECT is(public.monitor_site_limit_for('00000000-0000-0000-0000-0000000000c4'), 3, 'the larger of the free and paid site caps applies');
SELECT public.end_program_membership('00000000-0000-0000-0000-00000000f004', 'expired', NULL, NULL);
SET CONSTRAINTS public.program_applications_refresh_access IMMEDIATE;
SET CONSTRAINTS public.program_applications_refresh_access DEFERRED;
SELECT is(test_helpers.tier('00000000-0000-0000-0000-0000000000c4'), 'pro', 'a free plan ending leaves a paying account on Monitor');
SELECT ok(public.monitor_enabled_for('00000000-0000-0000-0000-0000000000c4'), 'with access');
SELECT test_helpers.act_as('service_role', NULL);
SELECT public.stripe_apply_event('evt_15', 'customer.subscription.deleted',
  test_helpers.sub('sub_c4', 'cus_c4', NULL, 'canceled'));
SELECT test_helpers.act_as_system();
SELECT is(test_helpers.tier('00000000-0000-0000-0000-0000000000c4'), 'basic', 'then cancelling gives back the original tier');

-- Free first, then paid, then the free plan ends at commit
INSERT INTO public.program_applications (id, user_id, track, org_type, org_name, website, applicant_role, status)
VALUES ('00000000-0000-0000-0000-00000000f005', '00000000-0000-0000-0000-0000000000c5', 'organization', 'school',
  'Adams School', 'adams.example', 'Teacher', 'pending_review');
SELECT public.grant_program_membership('00000000-0000-0000-0000-00000000f005', '00000000-0000-0000-0000-0000000000e1');
SELECT is(test_helpers.tier('00000000-0000-0000-0000-0000000000c5'), 'pro', 'a free plan raises the tier itself');
SELECT test_helpers.act_as('service_role', NULL);
SELECT public.stripe_apply_event('evt_16', 'customer.subscription.created',
  test_helpers.sub('sub_c5', 'cus_c5', '00000000-0000-0000-0000-0000000000c5', 'active'));
SELECT test_helpers.act_as_system();
SELECT is((SELECT previous_tier FROM public.subscriptions WHERE id = 'sub_c5'), NULL, 'a paid plan that raised nothing remembers nothing');
SELECT public.end_program_membership('00000000-0000-0000-0000-00000000f005', 'revoked', '00000000-0000-0000-0000-0000000000e1', 'test');
SELECT is(test_helpers.tier('00000000-0000-0000-0000-0000000000c5'), 'basic', 'the free plan lowers the tier inside its own function');
SET CONSTRAINTS public.program_applications_refresh_access IMMEDIATE;
SET CONSTRAINTS public.program_applications_refresh_access DEFERRED;
SELECT is(test_helpers.tier('00000000-0000-0000-0000-0000000000c5'), 'pro', 'and the check at commit puts the paying account back on Monitor');
SELECT is((SELECT previous_tier FROM public.subscriptions WHERE id = 'sub_c5'), 'basic', 'now remembering the tier to give back');

-- Unpaid after Stripe's retries: access ends, and paying the open invoice brings it back
SELECT test_helpers.act_as('service_role', NULL);
SELECT public.stripe_apply_event('evt_20', 'checkout.session.completed',
  test_helpers.sub('sub_c8', 'cus_c8', '00000000-0000-0000-0000-0000000000c8', 'active'));
SELECT test_helpers.act_as('authenticated', '00000000-0000-0000-0000-0000000000c8');
SELECT ok(public.create_site('Eight', 'https://eight.example.com', ARRAY['https://eight.example.com/']) IS NOT NULL,
  'a subscriber adds a site');
SELECT test_helpers.act_as_system();
-- The first scan has finished and a week has passed.
UPDATE public.scan_runs SET status = 'completed', completed_at = now() - interval '8 days', created_at = now() - interval '8 days'
WHERE site_id IN (SELECT id FROM public.sites WHERE owner_id = '00000000-0000-0000-0000-0000000000c8');
INSERT INTO public.issues (site_id, page_id, rule_id, title, severity, element_count)
SELECT pages.site_id, pages.id, 'image-alt', 'Images need alt text', 'serious', 1
FROM public.site_pages AS pages JOIN public.sites ON sites.id = pages.site_id
WHERE sites.owner_id = '00000000-0000-0000-0000-0000000000c8';

SELECT test_helpers.act_as('service_role', NULL);
SELECT public.stripe_apply_event('evt_21', 'invoice.payment_failed',
  test_helpers.sub('sub_c8', 'cus_c8', NULL, 'past_due'));
SELECT test_helpers.act_as_system();
SELECT is(public.enqueue_due_scans(), 1, 'weekly scans keep running while Stripe retries a failed card');
UPDATE public.scan_runs SET status = 'completed', completed_at = now() - interval '8 days', created_at = now() - interval '8 days'
WHERE site_id IN (SELECT id FROM public.sites WHERE owner_id = '00000000-0000-0000-0000-0000000000c8');

SELECT test_helpers.act_as('service_role', NULL);
SELECT is(public.stripe_apply_event('evt_22', 'customer.subscription.updated',
  test_helpers.sub('sub_c8', 'cus_c8', NULL, 'unpaid')), 'applied', 'retries running out (unpaid) is applied');
SELECT test_helpers.act_as_system();
SELECT ok(NOT public.monitor_enabled_for('00000000-0000-0000-0000-0000000000c8'), 'unpaid ends Monitor access');
SELECT is(test_helpers.tier('00000000-0000-0000-0000-0000000000c8'), 'basic', 'and gives back the tier');
SELECT is(public.enqueue_due_scans(), 0, 'weekly scans stop');
SELECT is((SELECT count(*)::integer FROM public.sites WHERE owner_id = '00000000-0000-0000-0000-0000000000c8'), 1,
  'the site is kept');

SELECT test_helpers.act_as('authenticated', '00000000-0000-0000-0000-0000000000c8');
SELECT is((SELECT count(*)::integer FROM public.sites), 1, 'the owner can still read their site');
SELECT is((SELECT count(*)::integer FROM public.scan_runs), 2, 'and its scan history');
SELECT is((SELECT count(*)::integer FROM public.issues), 1, 'and its issues');
SELECT throws_ok(
  $$ SELECT public.add_site_pages((SELECT id FROM public.sites LIMIT 1), ARRAY['https://eight.example.com/about']) $$,
  'P0001', 'MONITOR_NOT_ENABLED', 'but cannot add pages without Monitor');

SELECT test_helpers.act_as('service_role', NULL);
SELECT public.stripe_apply_event('evt_23', 'invoice.paid', test_helpers.sub('sub_c8', 'cus_c8', NULL, 'active'));
SELECT test_helpers.act_as_system();
SELECT ok(public.monitor_enabled_for('00000000-0000-0000-0000-0000000000c8'), 'paying the open invoice turns Monitor back on');
SELECT is(test_helpers.tier('00000000-0000-0000-0000-0000000000c8'), 'pro', 'with the tier');
SELECT is(public.enqueue_due_scans(), 1, 'and weekly scans restart');

-- Resubscribing after a cancellation: a new subscription for the same customer
UPDATE public.scan_runs SET status = 'completed', completed_at = now() - interval '8 days', created_at = now() - interval '8 days'
WHERE site_id IN (SELECT id FROM public.sites WHERE owner_id = '00000000-0000-0000-0000-0000000000c8');
SELECT test_helpers.act_as('service_role', NULL);
SELECT public.stripe_apply_event('evt_24', 'customer.subscription.deleted', test_helpers.sub('sub_c8', 'cus_c8', NULL, 'canceled'));
SELECT test_helpers.act_as_system();
SELECT is(public.enqueue_due_scans(), 0, 'a cancelled plan stops weekly scans');
SELECT test_helpers.act_as('service_role', NULL);
SELECT is(public.stripe_apply_event('evt_25', 'checkout.session.completed',
  test_helpers.sub('sub_c8n', 'cus_c8', '00000000-0000-0000-0000-0000000000c8', 'active')), 'applied',
  'a new subscription for the same customer is applied');
SELECT test_helpers.act_as_system();
SELECT ok(public.monitor_enabled_for('00000000-0000-0000-0000-0000000000c8'), 'resubscribing turns Monitor back on');
SELECT is(test_helpers.tier('00000000-0000-0000-0000-0000000000c8'), 'pro', 'raises the tier again');
SELECT is((SELECT previous_tier FROM public.subscriptions WHERE id = 'sub_c8n'), 'basic', 'remembering the tier to give back');
SELECT is(public.enqueue_due_scans(), 1, 'and restarts weekly scans for the kept site');
SELECT test_helpers.act_as('service_role', NULL);
SELECT is(public.stripe_apply_event('evt_24', 'customer.subscription.deleted',
  test_helpers.sub('sub_c8', 'cus_c8', NULL, 'canceled')), 'duplicate', 'a replayed cancellation is a duplicate');
SELECT test_helpers.act_as_system();
SELECT ok(public.monitor_enabled_for('00000000-0000-0000-0000-0000000000c8'), 'and leaves the new plan on');

-- A subscription ending never removes a free plan or the allow-list
INSERT INTO public.program_applications (id, user_id, track, org_type, org_name, website, applicant_role, status)
VALUES ('00000000-0000-0000-0000-00000000f006', '00000000-0000-0000-0000-0000000000c6', 'organization', 'school',
  'Grant School', 'grant.example', 'Teacher', 'pending_review');
SELECT public.grant_program_membership('00000000-0000-0000-0000-00000000f006', '00000000-0000-0000-0000-0000000000e1');
SELECT test_helpers.act_as('service_role', NULL);
SELECT public.stripe_apply_event('evt_26', 'customer.subscription.created',
  test_helpers.sub('sub_c6', 'cus_c6', '00000000-0000-0000-0000-0000000000c6', 'active'));
SELECT public.stripe_apply_event('evt_27', 'customer.subscription.updated',
  test_helpers.sub('sub_c6', 'cus_c6', NULL, 'unpaid'));
SELECT public.stripe_apply_event('evt_28', 'customer.subscription.deleted',
  test_helpers.sub('sub_c6', 'cus_c6', NULL, 'canceled'));
SELECT test_helpers.act_as_system();
SELECT ok(public.active_program_for('00000000-0000-0000-0000-0000000000c6') IS NOT NULL, 'a free plan survives a subscription ending');
SELECT ok(public.monitor_enabled_for('00000000-0000-0000-0000-0000000000c6'), 'and keeps Monitor access');
SELECT is(test_helpers.tier('00000000-0000-0000-0000-0000000000c6'), 'pro', 'and the tier');
SELECT is(public.monitor_site_limit_for('00000000-0000-0000-0000-0000000000c6'), 3, 'and the free plan''s site cap');

INSERT INTO public.monitor_allowlist (user_id) VALUES ('00000000-0000-0000-0000-0000000000c7');
SELECT test_helpers.act_as('service_role', NULL);
SELECT public.stripe_apply_event('evt_29', 'customer.subscription.created',
  test_helpers.sub('sub_c7', 'cus_c7', '00000000-0000-0000-0000-0000000000c7', 'active'));
SELECT public.stripe_apply_event('evt_30', 'customer.subscription.deleted',
  test_helpers.sub('sub_c7', 'cus_c7', NULL, 'canceled'));
SELECT test_helpers.act_as_system();
SELECT ok(EXISTS (SELECT 1 FROM public.monitor_allowlist WHERE user_id = '00000000-0000-0000-0000-0000000000c7'),
  'the allow-list entry survives a subscription ending');
SELECT ok(public.monitor_enabled_for('00000000-0000-0000-0000-0000000000c7'), 'and keeps Monitor access');

-- Owners read their own plan, without Stripe ids
SELECT test_helpers.act_as('authenticated', '00000000-0000-0000-0000-0000000000c5');
SELECT is((SELECT count(*)::integer FROM public.subscriptions), 1, 'an owner sees only their own subscription');
SELECT throws_ok($$ SELECT stripe_customer_id FROM public.subscriptions $$, '42501', NULL, 'but not the Stripe customer id');
SELECT throws_ok($$ SELECT * FROM public.billing_customers $$, '42501', NULL, 'customers are not readable');
SELECT throws_ok($$ SELECT * FROM public.stripe_events $$, '42501', NULL, 'events are not readable');
SELECT test_helpers.act_as('anon', NULL);
SELECT throws_ok($$ SELECT id FROM public.subscriptions $$, '42501', NULL, 'signed-out visitors read no subscriptions');

-- Deleting an account deletes its billing rows
SELECT test_helpers.act_as_system();
DELETE FROM auth.users WHERE id = '00000000-0000-0000-0000-0000000000c5';
SELECT is((SELECT count(*)::integer FROM public.subscriptions WHERE user_id = '00000000-0000-0000-0000-0000000000c5')
  + (SELECT count(*)::integer FROM public.billing_customers WHERE user_id = '00000000-0000-0000-0000-0000000000c5'),
  0, 'account deletion removes its subscriptions and customer');

SELECT * FROM finish();
ROLLBACK;
