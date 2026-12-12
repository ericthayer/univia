-- Behavioral test for the professional directory (20261212190000_professional_directory).
-- Run on a disposable Supabase database built from every migration, as a superuser.
-- Plain SQL ASSERTs; everything rolls back. Never run against production.
BEGIN;

INSERT INTO auth.users (id, email, is_anonymous) VALUES
  ('00000000-0000-0000-0000-0000000000d1', 'counsel@example.org', false),
  ('00000000-0000-0000-0000-0000000000d2', 'auditor@example.org', false),
  ('00000000-0000-0000-0000-0000000000d3', NULL, true),
  ('00000000-0000-0000-0000-0000000000da', 'admin@example.org', false);
UPDATE public.user_profiles SET is_admin = true WHERE id = '00000000-0000-0000-0000-0000000000da';

-- Runs p_sql as a browser would (anon when p_user is NULL), returning its
-- first column as text, or the error message.
CREATE FUNCTION pg_temp.call_as(p_user uuid, p_sql text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE
  v_role text := CASE WHEN p_user IS NULL THEN 'anon' ELSE 'authenticated' END;
  v_result text;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', coalesce(p_user::text, ''), true);
  PERFORM set_config('request.jwt.claim.role', v_role, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', v_role)::text, true);
  EXECUTE format('SET LOCAL ROLE %I', v_role);
  BEGIN
    EXECUTE p_sql INTO v_result;
  EXCEPTION WHEN OTHERS THEN
    v_result := SQLERRM;
  END;
  RESET ROLE;
  PERFORM set_config('request.jwt.claim.sub', '', true);
  PERFORM set_config('request.jwt.claim.role', '', true);
  PERFORM set_config('request.jwt.claims', '', true);
  RETURN v_result;
END $$;

CREATE FUNCTION pg_temp.attorney(p_extra jsonb DEFAULT '{}') RETURNS text LANGUAGE sql AS $$
  SELECT format('SELECT public.submit_professional_listing(%L::jsonb)', jsonb_build_object(
    'category', 'ada_attorney',
    'name', 'Example Counsel',
    'description', 'Defends small businesses against ADA Title III demand letters and website suits.',
    'website', 'https://counsel.example.org',
    'contact_email', 'Intake@Counsel.example.org',
    'service_states', jsonb_build_array('ca', 'NV'),
    'services', jsonb_build_array('demand_letter_defense', 'settlement_review'),
    'credentials', jsonb_build_array(jsonb_build_object('kind', 'bar', 'identifier', '123456', 'jurisdiction', 'ca', 'verified_at', '2020-01-01')),
    'attest', true,
    'attestation_version', '2026-12-12'
  ) || p_extra)
$$;

CREATE FUNCTION pg_temp.public_count() RETURNS integer LANGUAGE sql AS $$
  SELECT pg_temp.call_as(NULL, 'SELECT count(*) FROM public.list_professional_listings()')::integer
$$;

DO $$
DECLARE
  d1 uuid := '00000000-0000-0000-0000-0000000000d1';
  d2 uuid := '00000000-0000-0000-0000-0000000000d2';
  guest uuid := '00000000-0000-0000-0000-0000000000d3';
  adm uuid := '00000000-0000-0000-0000-0000000000da';
  v_id uuid;
BEGIN
  -- Browsers never touch the table.
  ASSERT pg_temp.call_as(NULL, 'SELECT count(*) FROM public.professional_resources') LIKE 'permission denied%', 'signed-out visitors cannot read the table';
  ASSERT pg_temp.call_as(d1, 'SELECT count(*) FROM public.professional_resources') LIKE 'permission denied%', 'accounts cannot read the table';
  ASSERT pg_temp.public_count() = 0, 'empty directory';

  -- Applying.
  ASSERT pg_temp.call_as(NULL, pg_temp.attorney()) LIKE 'permission denied%', 'signed-out visitors cannot apply';
  ASSERT pg_temp.call_as(guest, pg_temp.attorney()) = 'NOT_SIGNED_IN', 'guests cannot apply';
  ASSERT pg_temp.call_as(d1, pg_temp.attorney('{"attest": false}')) = 'ATTESTATION_REQUIRED', 'attestation required';
  ASSERT pg_temp.call_as(d1, pg_temp.attorney('{"credentials": [{"kind": "iaap_cpacc", "identifier": "x"}]}')) = 'INVALID_CREDENTIALS', 'attorneys need a bar admission';
  ASSERT pg_temp.call_as(d1, pg_temp.attorney('{"credentials": [{"kind": "bar", "identifier": "1"}]}')) = 'INVALID_CREDENTIALS', 'bar admission needs a state';
  ASSERT pg_temp.call_as(d1, pg_temp.attorney('{"services": ["vpat_acr"]}')) = 'INVALID_INPUT', 'services must fit the category';
  ASSERT pg_temp.call_as(d1, pg_temp.attorney('{"website": "http://counsel.example.org"}')) = 'INVALID_INPUT', 'website must be https';
  ASSERT pg_temp.call_as(d1, pg_temp.attorney('{"service_states": [], "remote": false}')) = 'INVALID_INPUT', 'needs a service area';
  ASSERT pg_temp.call_as(d1, pg_temp.attorney('{"description": "Too short."}')) = 'INVALID_INPUT', 'description length';

  ASSERT pg_temp.call_as(d1, pg_temp.attorney()) = 'pending_review', 'application accepted';
  SELECT id INTO v_id FROM public.professional_resources WHERE owner_user_id = d1;
  ASSERT (SELECT service_states FROM public.professional_resources WHERE id = v_id) = ARRAY['CA', 'NV'], 'states normalised';
  ASSERT (SELECT contact_email FROM public.professional_resources WHERE id = v_id) = 'intake@counsel.example.org', 'email lowercased';
  ASSERT NOT (SELECT credentials->0 ? 'verified_at' FROM public.professional_resources WHERE id = v_id), 'applicants cannot mark credentials verified';
  ASSERT (SELECT credentials->0->>'jurisdiction' FROM public.professional_resources WHERE id = v_id) = 'CA', 'jurisdiction normalised';
  ASSERT pg_temp.public_count() = 0, 'pending listings are hidden';
  ASSERT (pg_temp.call_as(d1, 'SELECT public.my_professional_listing()->>''status''')) = 'pending_review', 'owner sees their status';
  ASSERT pg_temp.call_as(d1, 'SELECT public.my_professional_listing() ? ''owner_user_id''') = 'false', 'owner id not returned';
  ASSERT pg_temp.call_as(d2, 'SELECT public.my_professional_listing()') IS NULL, 'others see nothing';

  -- Admin review.
  ASSERT pg_temp.call_as(d1, 'SELECT count(*) FROM public.admin_list_professional_listings()') = 'NOT_ALLOWED', 'only admins list applications';
  ASSERT pg_temp.call_as(adm, 'SELECT count(*) FROM public.admin_list_professional_listings()') = '1', 'admin sees the queue';
  ASSERT pg_temp.call_as(d1, format('SELECT public.admin_decide_professional_listing(%L, ''approve'', ''{0}'', NULL, %L)', v_id, (SELECT credentials FROM public.professional_resources WHERE id = v_id))) = 'NOT_ALLOWED', 'owners cannot approve themselves';
  ASSERT pg_temp.call_as(adm, format('SELECT public.admin_decide_professional_listing(%L, ''approve'', ''{0}'')', v_id)) = 'INVALID_STATE', 'approval needs the reviewed credentials';
  ASSERT pg_temp.call_as(adm, format('SELECT public.admin_decide_professional_listing(%L, ''approve'', ''{0}'', NULL, %L)', v_id, '[{"kind": "bar", "identifier": "999", "jurisdiction": "CA"}]')) = 'INVALID_STATE', 'approval rejects credentials that changed since review';
  ASSERT pg_temp.call_as(adm, format('SELECT public.admin_decide_professional_listing(%L, ''approve'', ''{}'', NULL, %L)', v_id, (SELECT credentials FROM public.professional_resources WHERE id = v_id))) = 'NOTHING_VERIFIED', 'approval needs a verified credential';
  ASSERT pg_temp.call_as(adm, format('SELECT public.admin_decide_professional_listing(%L, ''reject'')', v_id)) = 'INVALID_INPUT', 'rejection needs a note';
  ASSERT pg_temp.call_as(adm, format('SELECT public.admin_decide_professional_listing(%L, ''request_changes'', ''{}'', ''Add your bar profile link.'')', v_id)) = 'changes_requested', 'changes requested';
  ASSERT pg_temp.public_count() = 0, 'still hidden';
  ASSERT pg_temp.call_as(d1, pg_temp.attorney()) = 'pending_review', 'resubmitting returns to review';
  ASSERT pg_temp.call_as(adm, format('SELECT public.admin_decide_professional_listing(%L, ''approve'', ''{0}'', NULL, %L)', v_id, (SELECT credentials FROM public.professional_resources WHERE id = v_id))) = 'approved', 'approved';
  ASSERT pg_temp.public_count() = 1, 'approved listing is public';
  ASSERT pg_temp.call_as(NULL, 'SELECT credentials->0->>''identifier'' FROM public.list_professional_listings()') = '123456', 'verified credential shown';
  ASSERT (SELECT reconfirm_by::date FROM public.professional_resources WHERE id = v_id) = (now() + interval '12 months')::date, 'reconfirm in a year';

  -- Owner edits.
  ASSERT pg_temp.call_as(d1, pg_temp.attorney('{"pricing_note": "Free 30-minute consult"}')) = 'approved', 'cosmetic edit stays live';
  ASSERT (SELECT credentials->0 ? 'verified_at' FROM public.professional_resources WHERE id = v_id), 'verification kept on cosmetic edit';
  ASSERT pg_temp.call_as(d1, pg_temp.attorney('{"pricing_note": "Free 30-minute consult", "website": "https://new.example.org"}')) = 'pending_review', 'material edit goes back to review';
  ASSERT pg_temp.public_count() = 0, 'material edit hides the listing';
  ASSERT NOT (SELECT credentials->0 ? 'verified_at' FROM public.professional_resources WHERE id = v_id), 'material edit clears verification';
  ASSERT pg_temp.call_as(adm, format('SELECT public.admin_decide_professional_listing(%L, ''approve'', ''{0}'', NULL, %L)', v_id, (SELECT credentials FROM public.professional_resources WHERE id = v_id))) = 'approved', 're-approved';

  -- Reconfirmation and lapsing.
  ASSERT pg_temp.call_as(d1, 'SELECT public.reconfirm_professional_listing()') = 'NOT_DUE', 'too early to reconfirm';
  UPDATE public.professional_resources SET reconfirm_by = now() - interval '1 day' WHERE id = v_id;
  ASSERT pg_temp.public_count() = 0, 'lapsed listing hidden';
  ASSERT pg_temp.call_as(d1, 'SELECT public.my_professional_listing()->>''lapsed''') = 'true', 'owner sees it lapsed';
  ASSERT pg_temp.call_as(d1, 'SELECT public.reconfirm_professional_listing() > now()') = 'true', 'reconfirmed';
  ASSERT pg_temp.public_count() = 1, 'back after reconfirming';

  -- Suspension.
  ASSERT pg_temp.call_as(adm, format('SELECT public.admin_suspend_professional_listing(%L, '''')', v_id)) = 'INVALID_INPUT', 'suspension needs a note';
  PERFORM pg_temp.call_as(adm, format('SELECT public.admin_suspend_professional_listing(%L, ''Reported: bar status inactive.'')', v_id));
  ASSERT pg_temp.public_count() = 0, 'suspended listing hidden';
  ASSERT pg_temp.call_as(d1, pg_temp.attorney()) = 'SUSPENDED', 'suspended owners cannot edit';
  ASSERT pg_temp.call_as(d1, 'SELECT public.withdraw_professional_listing()') = 'false', 'suspended listing cannot be withdrawn to dodge review';
  ASSERT pg_temp.call_as(adm, format('SELECT public.admin_decide_professional_listing(%L, ''approve'', ''{0}'', NULL, %L)', v_id, (SELECT credentials FROM public.professional_resources WHERE id = v_id))) = 'approved', 'reinstated';

  -- Withdrawal, other categories, one open listing per account.
  ASSERT pg_temp.call_as(d1, 'SELECT public.withdraw_professional_listing()') = 'true', 'withdrawn';
  ASSERT pg_temp.public_count() = 0, 'withdrawn listing hidden';
  ASSERT pg_temp.call_as(d2, format('SELECT public.submit_professional_listing(%L::jsonb)', jsonb_build_object(
    'category', 'accessibility_auditor', 'name', 'Example Audits',
    'description', 'Manual WCAG 2.2 audits with screen reader testing and VPAT/ACR reports.',
    'website', 'https://audits.example.org', 'remote', true,
    'services', jsonb_build_array('manual_audit', 'vpat_acr'),
    'credentials', jsonb_build_array(jsonb_build_object('kind', 'bar', 'identifier', '1', 'jurisdiction', 'NY')),
    'attest', true, 'attestation_version', '2026-12-12'
  ))) = 'INVALID_CREDENTIALS', 'non-attorneys cannot list a bar admission';
  ASSERT pg_temp.call_as(d2, format('SELECT public.submit_professional_listing(%L::jsonb)', jsonb_build_object(
    'category', 'accessibility_auditor', 'name', 'Example Audits',
    'description', 'Manual WCAG 2.2 audits with screen reader testing and VPAT/ACR reports.',
    'website', 'https://audits.example.org', 'remote', true,
    'services', jsonb_build_array('manual_audit', 'vpat_acr'),
    'credentials', jsonb_build_array(jsonb_build_object('kind', 'iaap_cpwa', 'identifier', 'Jane Example')),
    'attest', true, 'attestation_version', '2026-12-12'
  ))) = 'pending_review', 'remote auditor accepted';
  ASSERT (SELECT count(*) FROM public.professional_resources WHERE owner_user_id = d2) = 1, 'one listing';

  -- Emails (20261212200000_directory_emails).
  ASSERT (SELECT count(*) FROM public.email_outbox WHERE kind = 'directory_admin_notice' AND to_email = 'admin@example.org') = 4,
    'admins told about the application, the resubmission, the material edit and the second application';
  ASSERT (SELECT array_agg(payload->>'decision' ORDER BY created_at, id) FROM public.email_outbox WHERE kind = 'directory_decision' AND user_id = d1)
    @> ARRAY['changes_requested', 'approved', 'suspended'], 'owner told about each decision';
  ASSERT (SELECT count(*) FROM public.email_outbox WHERE kind = 'directory_decision' AND user_id = d1 AND payload->>'decision' = 'approved') = 3,
    'approve, re-approve and reinstate each send one email; cosmetic edits and reconfirming send none';
  ASSERT NOT EXISTS (SELECT 1 FROM public.email_outbox WHERE kind = 'directory_decision' AND payload->>'decision' = 'withdrawn'), 'withdrawing sends nothing';

  -- Account deletion removes the listing.
  DELETE FROM auth.users WHERE id = d2;
  ASSERT NOT EXISTS (SELECT 1 FROM public.professional_resources WHERE owner_user_id = d2), 'deleted with the account';
END $$;

ROLLBACK;
