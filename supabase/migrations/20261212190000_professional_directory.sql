/*
  Professional directory: vetted listings by application and admin review.
  See src/components/resources/SPEC.md and the plan approved 2026-12-12.

  Professionals apply with a signed-in account. An admin checks each credential
  (state bar lookup for attorneys, IAAP for CPACC/WAS/CPWA, portfolio and a
  reference for developers), marks the ones that check out, and approves,
  asks for changes, or rejects. Only approved listings that are not past their
  yearly reconfirmation date are visible, to everyone (signed out too), and only
  with the credentials an admin verified.

  Owners edit through submit_professional_listing. Editing a fact we vetted
  (category, name, website, credentials, services, service area, pro bono)
  sends the listing back to review and hides it; editing the description,
  contact details, location, languages or pricing note keeps it live.

  Browsers never read the table directly: every read and write is a SECURITY
  DEFINER function below, like program_applications.

  The original 2025 table had 0 rows in production when this was written and
  nothing references it, so it is replaced, not altered. The DO block refuses
  to run if any row exists.

  Reversal: drop the functions below and the table, then re-run the
  professional_resources part of 20251228141455_create_initial_schema.sql.
*/

DO $$
BEGIN
  IF to_regclass('public.professional_resources') IS NOT NULL
    AND EXISTS (SELECT 1 FROM public.professional_resources)
  THEN
    RAISE EXCEPTION 'professional_resources has rows; migrate them by hand before replacing the table';
  END IF;
END;
$$;

DROP TABLE IF EXISTS public.professional_resources;

-- 1. Listings ---------------------------------------------------------------------

CREATE TABLE public.professional_resources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  category text NOT NULL CHECK (category IN (
    'ada_attorney', 'accessibility_auditor', 'remediation_developer', 'accessibility_consultant'
  )),
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 2 AND 120),
  organization text CHECK (organization IS NULL OR char_length(organization) <= 120),
  description text NOT NULL CHECK (char_length(btrim(description)) BETWEEN 40 AND 500),
  website text NOT NULL CHECK (website ~ '^https://' AND char_length(website) <= 200),
  contact_email text CHECK (contact_email IS NULL OR char_length(contact_email) <= 254),
  phone text CHECK (phone IS NULL OR char_length(phone) <= 40),
  location text CHECK (location IS NULL OR char_length(location) <= 120),
  service_states text[] NOT NULL DEFAULT '{}' CHECK (cardinality(service_states) <= 60),
  remote boolean NOT NULL DEFAULT false,
  services text[] NOT NULL DEFAULT '{}' CHECK (cardinality(services) BETWEEN 1 AND 10),
  languages text[] NOT NULL DEFAULT '{}' CHECK (cardinality(languages) <= 10),
  pricing_note text CHECK (pricing_note IS NULL OR char_length(pricing_note) <= 160),
  pro_bono boolean NOT NULL DEFAULT false,
  -- [{kind, identifier, jurisdiction, url, verified_at}]; verified_at is set only by an admin.
  credentials jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(credentials) = 'array' AND jsonb_array_length(credentials) BETWEEN 1 AND 6),
  attestation_version text NOT NULL,
  attested_at timestamptz NOT NULL,
  status text NOT NULL CHECK (status IN (
    'pending_review', 'changes_requested', 'approved', 'rejected', 'suspended', 'withdrawn'
  )),
  submitted_at timestamptz NOT NULL DEFAULT now(),
  reviewed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  review_note text CHECK (review_note IS NULL OR char_length(review_note) <= 500),
  approved_at timestamptz,
  reconfirm_by timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (status <> 'approved' OR (approved_at IS NOT NULL AND reconfirm_by IS NOT NULL)),
  CHECK (remote OR cardinality(service_states) >= 1)
);

-- One listing per account that is not closed. A rejected or withdrawn one can
-- be followed by a new application.
CREATE UNIQUE INDEX professional_resources_one_open
  ON public.professional_resources (owner_user_id) WHERE status NOT IN ('rejected', 'withdrawn');
CREATE INDEX professional_resources_review_idx
  ON public.professional_resources (submitted_at) WHERE status = 'pending_review';
CREATE INDEX professional_resources_public_idx
  ON public.professional_resources (category, name) WHERE status = 'approved';

ALTER TABLE public.professional_resources ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.professional_resources FROM PUBLIC, anon, authenticated;
-- No policies: everyone reads and writes through the functions below.

-- 2. Rules ------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.directory_allowed_services(p_category text)
RETURNS text[]
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE p_category
    WHEN 'ada_attorney' THEN ARRAY['demand_letter_defense', 'litigation_defense', 'compliance_counseling', 'settlement_review']
    WHEN 'accessibility_auditor' THEN ARRAY['manual_audit', 'vpat_acr', 'assistive_tech_testing', 'remediation_verification', 'document_audit']
    WHEN 'remediation_developer' THEN ARRAY['code_remediation', 'design_system', 'document_remediation', 'mobile_remediation', 'remediation_verification']
    WHEN 'accessibility_consultant' THEN ARRAY['training', 'policy_program', 'procurement', 'design_review', 'manual_audit']
  END
$$;

-- Normalises and validates submitted credentials. Drops any verified_at the
-- caller sent. Returns NULL when the list is not acceptable for the category.
CREATE OR REPLACE FUNCTION public.directory_clean_credentials(p_category text, p_credentials jsonb)
RETURNS jsonb
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  v_item jsonb;
  v_kind text;
  v_identifier text;
  v_jurisdiction text;
  v_url text;
  v_out jsonb := '[]';
BEGIN
  IF jsonb_typeof(p_credentials) IS DISTINCT FROM 'array'
    OR jsonb_array_length(p_credentials) NOT BETWEEN 1 AND 6
  THEN
    RETURN NULL;
  END IF;

  FOR v_item IN SELECT value FROM jsonb_array_elements(p_credentials) LOOP
    IF jsonb_typeof(v_item) IS DISTINCT FROM 'object' THEN RETURN NULL; END IF;
    v_kind := v_item->>'kind';
    v_identifier := nullif(btrim(coalesce(v_item->>'identifier', '')), '');
    v_jurisdiction := nullif(upper(btrim(coalesce(v_item->>'jurisdiction', ''))), '');
    v_url := nullif(btrim(coalesce(v_item->>'url', '')), '');

    IF v_kind IS NULL OR v_kind NOT IN ('bar', 'iaap_cpacc', 'iaap_was', 'iaap_cpwa', 'portfolio', 'other')
      OR v_identifier IS NULL OR char_length(v_identifier) > 120
      OR (v_kind = 'bar' AND (v_jurisdiction IS NULL OR v_jurisdiction !~ '^[A-Z]{2}$'))
      OR (v_jurisdiction IS NOT NULL AND v_jurisdiction !~ '^[A-Z]{2}$')
      OR (v_url IS NOT NULL AND (v_url !~ '^https://' OR char_length(v_url) > 200))
      OR (v_kind = 'portfolio' AND v_url IS NULL)
    THEN
      RETURN NULL;
    END IF;

    v_out := v_out || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object(
      'kind', v_kind, 'identifier', v_identifier, 'jurisdiction', v_jurisdiction, 'url', v_url
    )));
  END LOOP;

  -- Attorneys are listed on an active bar admission; the others need a
  -- certification or a portfolio we can check.
  IF p_category = 'ada_attorney' AND NOT v_out @> '[{"kind":"bar"}]' THEN RETURN NULL; END IF;
  IF p_category <> 'ada_attorney' AND v_out @> '[{"kind":"bar"}]' THEN RETURN NULL; END IF;
  RETURN v_out;
END;
$$;

-- The credential list without verification marks, to compare an edit with
-- what was vetted.
CREATE OR REPLACE FUNCTION public.directory_credentials_unmarked(p_credentials jsonb)
RETURNS jsonb
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT coalesce(jsonb_agg(item - 'verified_at' ORDER BY ord), '[]')
  FROM jsonb_array_elements(p_credentials) WITH ORDINALITY AS t(item, ord)
$$;

CREATE OR REPLACE FUNCTION public.directory_require_account()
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
  RETURN v_user;
END;
$$;

REVOKE ALL ON FUNCTION public.directory_allowed_services(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.directory_clean_credentials(text, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.directory_credentials_unmarked(jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.directory_require_account() FROM PUBLIC, anon, authenticated;

-- 3. Public directory -----------------------------------------------------------

-- Approved, current listings with only the credentials an admin verified.
-- Identifiers are kept (a bar number is public record) so readers can check them.
CREATE OR REPLACE FUNCTION public.list_professional_listings()
RETURNS TABLE (
  id uuid,
  category text,
  name text,
  organization text,
  description text,
  website text,
  contact_email text,
  phone text,
  location text,
  service_states text[],
  remote boolean,
  services text[],
  languages text[],
  pricing_note text,
  pro_bono boolean,
  credentials jsonb,
  approved_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    listings.id, listings.category, listings.name, listings.organization, listings.description,
    listings.website, listings.contact_email, listings.phone, listings.location,
    listings.service_states, listings.remote, listings.services, listings.languages,
    listings.pricing_note, listings.pro_bono,
    (
      SELECT coalesce(jsonb_agg(item ORDER BY ord), '[]')
      FROM jsonb_array_elements(listings.credentials) WITH ORDINALITY AS t(item, ord)
      WHERE item ? 'verified_at'
    ),
    listings.approved_at
  FROM public.professional_resources AS listings
  WHERE listings.status = 'approved' AND listings.reconfirm_by > now()
  ORDER BY listings.category, lower(listings.name)
$$;

REVOKE ALL ON FUNCTION public.list_professional_listings() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.list_professional_listings() TO anon, authenticated;

-- 4. Owners ---------------------------------------------------------------------

-- Creates the caller's listing or edits the open one. p_listing keys:
-- category, name, organization, description, website, contact_email, phone,
-- location, service_states, remote, services, languages, pricing_note,
-- pro_bono, credentials, attest (must be true), attestation_version.
-- Returns the listing's status afterwards.
CREATE OR REPLACE FUNCTION public.submit_professional_listing(p_listing jsonb)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user uuid := public.directory_require_account();
  v_current public.professional_resources%ROWTYPE;
  v_category text := p_listing->>'category';
  v_name text := btrim(coalesce(p_listing->>'name', ''));
  v_org text := nullif(btrim(coalesce(p_listing->>'organization', '')), '');
  v_description text := btrim(coalesce(p_listing->>'description', ''));
  v_website text := btrim(coalesce(p_listing->>'website', ''));
  v_email text := nullif(lower(btrim(coalesce(p_listing->>'contact_email', ''))), '');
  v_phone text := nullif(btrim(coalesce(p_listing->>'phone', '')), '');
  v_location text := nullif(btrim(coalesce(p_listing->>'location', '')), '');
  v_pricing text := nullif(btrim(coalesce(p_listing->>'pricing_note', '')), '');
  v_version text := nullif(btrim(coalesce(p_listing->>'attestation_version', '')), '');
  v_remote boolean := coalesce((p_listing->>'remote')::boolean, false);
  v_pro_bono boolean := coalesce((p_listing->>'pro_bono')::boolean, false);
  v_states text[];
  v_services text[];
  v_languages text[];
  v_credentials jsonb;
  v_material boolean;
BEGIN
  IF jsonb_typeof(p_listing) IS DISTINCT FROM 'object' THEN
    RAISE EXCEPTION 'INVALID_INPUT' USING ERRCODE = 'P0001';
  END IF;

  IF jsonb_typeof(coalesce(p_listing->'service_states', '[]')) <> 'array'
    OR jsonb_typeof(coalesce(p_listing->'services', '[]')) <> 'array'
    OR jsonb_typeof(coalesce(p_listing->'languages', '[]')) <> 'array'
  THEN
    RAISE EXCEPTION 'INVALID_INPUT' USING ERRCODE = 'P0001';
  END IF;
  SELECT coalesce(array_agg(DISTINCT upper(btrim(value)) ORDER BY upper(btrim(value))), '{}')
    INTO v_states FROM jsonb_array_elements_text(coalesce(p_listing->'service_states', '[]'));
  SELECT coalesce(array_agg(DISTINCT value ORDER BY value), '{}')
    INTO v_services FROM jsonb_array_elements_text(coalesce(p_listing->'services', '[]'));
  SELECT coalesce(array_agg(DISTINCT btrim(value) ORDER BY btrim(value)), '{}')
    INTO v_languages FROM jsonb_array_elements_text(coalesce(p_listing->'languages', '[]'))
    WHERE btrim(value) <> '';

  IF v_category IS NULL OR public.directory_allowed_services(v_category) IS NULL
    OR char_length(v_name) NOT BETWEEN 2 AND 120
    OR char_length(coalesce(v_org, '')) > 120
    OR char_length(v_description) NOT BETWEEN 40 AND 500
    OR v_website !~ '^https://[a-z0-9.-]+\.[a-z]{2,}(/|$)' OR char_length(v_website) > 200
    OR (v_email IS NOT NULL AND (v_email !~ '^[^@\s]+@[^@\s]+\.[a-z]{2,}$' OR char_length(v_email) > 254))
    OR char_length(coalesce(v_phone, '')) > 40
    OR char_length(coalesce(v_location, '')) > 120
    OR char_length(coalesce(v_pricing, '')) > 160
    OR cardinality(v_states) > 60
    OR EXISTS (SELECT 1 FROM unnest(v_states) AS s WHERE s !~ '^[A-Z]{2}$')
    OR (NOT v_remote AND cardinality(v_states) = 0)
    OR cardinality(v_services) NOT BETWEEN 1 AND 10
    OR NOT (v_services <@ public.directory_allowed_services(v_category))
    OR cardinality(v_languages) > 10
    OR EXISTS (SELECT 1 FROM unnest(v_languages) AS l WHERE char_length(l) > 40)
  THEN
    RAISE EXCEPTION 'INVALID_INPUT' USING ERRCODE = 'P0001';
  END IF;

  v_credentials := public.directory_clean_credentials(v_category, p_listing->'credentials');
  IF v_credentials IS NULL THEN
    RAISE EXCEPTION 'INVALID_CREDENTIALS' USING ERRCODE = 'P0001';
  END IF;
  IF coalesce((p_listing->>'attest')::boolean, false) IS NOT TRUE OR v_version IS NULL OR char_length(v_version) > 40 THEN
    RAISE EXCEPTION 'ATTESTATION_REQUIRED' USING ERRCODE = 'P0001';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('directory:' || v_user::text, 0));

  SELECT * INTO v_current FROM public.professional_resources
  WHERE owner_user_id = v_user AND status NOT IN ('rejected', 'withdrawn')
  FOR UPDATE;

  IF NOT FOUND THEN
    -- Each new application will email every admin, so cap them at 3 a day.
    IF (
      SELECT count(*) FROM public.professional_resources
      WHERE owner_user_id = v_user AND created_at > now() - interval '1 day'
    ) >= 3 THEN
      RAISE EXCEPTION 'SUBMIT_LIMIT' USING ERRCODE = 'P0001';
    END IF;

    INSERT INTO public.professional_resources (
      owner_user_id, category, name, organization, description, website, contact_email, phone,
      location, service_states, remote, services, languages, pricing_note, pro_bono, credentials,
      attestation_version, attested_at, status
    ) VALUES (
      v_user, v_category, v_name, v_org, v_description, v_website, v_email, v_phone,
      v_location, v_states, v_remote, v_services, v_languages, v_pricing, v_pro_bono, v_credentials,
      v_version, now(), 'pending_review'
    );
    RETURN 'pending_review';
  END IF;

  IF v_current.status = 'suspended' THEN
    RAISE EXCEPTION 'SUSPENDED' USING ERRCODE = 'P0001';
  END IF;

  v_material := v_current.category IS DISTINCT FROM v_category
    OR v_current.name IS DISTINCT FROM v_name
    OR v_current.organization IS DISTINCT FROM v_org
    OR v_current.website IS DISTINCT FROM v_website
    OR v_current.service_states IS DISTINCT FROM v_states
    OR v_current.remote IS DISTINCT FROM v_remote
    OR v_current.services IS DISTINCT FROM v_services
    OR v_current.pro_bono IS DISTINCT FROM v_pro_bono
    OR public.directory_credentials_unmarked(v_current.credentials) IS DISTINCT FROM v_credentials;

  UPDATE public.professional_resources SET
    category = v_category,
    name = v_name,
    organization = v_org,
    description = v_description,
    website = v_website,
    contact_email = v_email,
    phone = v_phone,
    location = v_location,
    service_states = v_states,
    remote = v_remote,
    services = v_services,
    languages = v_languages,
    pricing_note = v_pricing,
    pro_bono = v_pro_bono,
    -- Unchanged credentials keep their verification only while the listing stays live.
    credentials = CASE WHEN v_material THEN v_credentials ELSE credentials END,
    attestation_version = v_version,
    attested_at = now(),
    status = CASE
      WHEN v_current.status = 'approved' AND NOT v_material THEN 'approved'
      ELSE 'pending_review'
    END,
    submitted_at = CASE
      WHEN v_current.status = 'approved' AND NOT v_material THEN submitted_at
      ELSE now()
    END,
    updated_at = now()
  WHERE id = v_current.id;

  RETURN CASE WHEN v_current.status = 'approved' AND NOT v_material THEN 'approved' ELSE 'pending_review' END;
END;
$$;

-- Takes the caller's listing out of the directory (or cancels the application).
CREATE OR REPLACE FUNCTION public.withdraw_professional_listing()
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.professional_resources
  SET status = 'withdrawn', updated_at = now()
  WHERE owner_user_id = auth.uid() AND status IN ('pending_review', 'changes_requested', 'approved');
  RETURN FOUND;
END;
$$;

-- Keeps an approved listing live for another 12 months. Opens 30 days before
-- the date, and stays open after it (the listing is hidden until reconfirmed).
CREATE OR REPLACE FUNCTION public.reconfirm_professional_listing()
RETURNS timestamptz
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user uuid := public.directory_require_account();
  v_until timestamptz;
BEGIN
  UPDATE public.professional_resources
  SET reconfirm_by = now() + interval '12 months', attested_at = now(), updated_at = now()
  WHERE owner_user_id = v_user AND status = 'approved' AND reconfirm_by <= now() + interval '30 days'
  RETURNING reconfirm_by INTO v_until;
  IF v_until IS NULL THEN
    RAISE EXCEPTION 'NOT_DUE' USING ERRCODE = 'P0001';
  END IF;
  RETURN v_until;
END;
$$;

-- The caller's current listing (or the last closed one), with the review note.
CREATE OR REPLACE FUNCTION public.my_professional_listing()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT to_jsonb(listing) - 'owner_user_id' - 'reviewed_by'
    || jsonb_build_object(
      'reconfirm_open', listing.status = 'approved' AND listing.reconfirm_by <= now() + interval '30 days',
      'lapsed', listing.status = 'approved' AND listing.reconfirm_by <= now()
    )
  FROM public.professional_resources AS listing
  WHERE listing.owner_user_id = auth.uid()
  ORDER BY (listing.status NOT IN ('rejected', 'withdrawn')) DESC, listing.updated_at DESC
  LIMIT 1
$$;

REVOKE ALL ON FUNCTION public.submit_professional_listing(jsonb) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.withdraw_professional_listing() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.reconfirm_professional_listing() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.my_professional_listing() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_professional_listing(jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.withdraw_professional_listing() TO authenticated;
GRANT EXECUTE ON FUNCTION public.reconfirm_professional_listing() TO authenticated;
GRANT EXECUTE ON FUNCTION public.my_professional_listing() TO authenticated;

-- 5. Admin review ---------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.admin_list_professional_listings(p_filter text DEFAULT 'pending')
RETURNS TABLE (
  id uuid,
  owner_user_id uuid,
  account_email text,
  account_name text,
  category text,
  name text,
  organization text,
  description text,
  website text,
  contact_email text,
  phone text,
  location text,
  service_states text[],
  remote boolean,
  services text[],
  languages text[],
  pricing_note text,
  pro_bono boolean,
  credentials jsonb,
  attestation_version text,
  attested_at timestamptz,
  status text,
  submitted_at timestamptz,
  reviewed_at timestamptz,
  review_note text,
  approved_at timestamptz,
  reconfirm_by timestamptz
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
    listings.id, listings.owner_user_id, users.email::text, profiles.full_name,
    listings.category, listings.name, listings.organization, listings.description, listings.website,
    listings.contact_email, listings.phone, listings.location, listings.service_states, listings.remote,
    listings.services, listings.languages, listings.pricing_note, listings.pro_bono, listings.credentials,
    listings.attestation_version, listings.attested_at, listings.status, listings.submitted_at,
    listings.reviewed_at, listings.review_note, listings.approved_at, listings.reconfirm_by
  FROM public.professional_resources AS listings
  JOIN auth.users AS users ON users.id = listings.owner_user_id
  LEFT JOIN public.user_profiles AS profiles ON profiles.id = listings.owner_user_id
  WHERE CASE coalesce(p_filter, 'pending')
    WHEN 'pending' THEN listings.status = 'pending_review'
    WHEN 'live' THEN listings.status = 'approved'
    WHEN 'other' THEN listings.status IN ('changes_requested', 'rejected', 'suspended', 'withdrawn')
    ELSE true
  END
  ORDER BY CASE WHEN listings.status = 'pending_review' THEN listings.submitted_at END ASC NULLS LAST,
    listings.updated_at DESC
  LIMIT 200;
END;
$$;

-- p_decision: approve, request_changes or reject. On approve, p_verified lists
-- the 0-based positions of the credentials the admin checked; at least one is
-- required, and the rest lose any earlier mark. Approving a suspended listing
-- reinstates it.
CREATE OR REPLACE FUNCTION public.admin_decide_professional_listing(
  p_id uuid,
  p_decision text,
  p_verified integer[] DEFAULT '{}',
  p_note text DEFAULT NULL
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_listing public.professional_resources%ROWTYPE;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_marked jsonb;
BEGIN
  IF NOT public.univia_is_admin() THEN
    RAISE EXCEPTION 'NOT_ALLOWED' USING ERRCODE = 'P0001';
  END IF;
  IF p_decision IS NULL OR p_decision NOT IN ('approve', 'request_changes', 'reject')
    OR char_length(coalesce(v_note, '')) > 500
    OR (p_decision IN ('request_changes', 'reject') AND v_note IS NULL)
  THEN
    RAISE EXCEPTION 'INVALID_INPUT' USING ERRCODE = 'P0001';
  END IF;

  SELECT * INTO v_listing FROM public.professional_resources WHERE id = p_id FOR UPDATE;
  IF NOT FOUND
    OR (p_decision = 'approve' AND v_listing.status NOT IN ('pending_review', 'suspended'))
    OR (p_decision <> 'approve' AND v_listing.status <> 'pending_review')
  THEN
    RAISE EXCEPTION 'INVALID_STATE' USING ERRCODE = 'P0001';
  END IF;

  IF p_decision = 'approve' THEN
    SELECT coalesce(jsonb_agg(
      CASE WHEN (ord - 1)::integer = ANY (coalesce(p_verified, '{}'))
        THEN (item - 'verified_at') || jsonb_build_object('verified_at', coalesce(item->>'verified_at', now()::text))
        ELSE item - 'verified_at'
      END ORDER BY ord), '[]')
    INTO v_marked
    FROM jsonb_array_elements(v_listing.credentials) WITH ORDINALITY AS t(item, ord);

    IF NOT jsonb_path_exists(v_marked, '$[*] ? (exists(@.verified_at))')
      OR (v_listing.category = 'ada_attorney'
        AND NOT jsonb_path_exists(v_marked, '$[*] ? (@.kind == "bar" && exists(@.verified_at))'))
    THEN
      RAISE EXCEPTION 'NOTHING_VERIFIED' USING ERRCODE = 'P0001';
    END IF;

    UPDATE public.professional_resources SET
      credentials = v_marked,
      status = 'approved',
      reviewed_by = auth.uid(), reviewed_at = now(), review_note = v_note,
      approved_at = coalesce(approved_at, now()),
      reconfirm_by = CASE WHEN v_listing.status = 'suspended' AND reconfirm_by > now()
        THEN reconfirm_by ELSE now() + interval '12 months' END,
      updated_at = now()
    WHERE id = p_id;
    RETURN 'approved';
  END IF;

  UPDATE public.professional_resources SET
    status = CASE p_decision WHEN 'reject' THEN 'rejected' ELSE 'changes_requested' END,
    reviewed_by = auth.uid(), reviewed_at = now(), review_note = v_note, updated_at = now()
  WHERE id = p_id;
  RETURN CASE p_decision WHEN 'reject' THEN 'rejected' ELSE 'changes_requested' END;
END;
$$;

-- Hides a live listing (for example after a report) until an admin approves it again.
CREATE OR REPLACE FUNCTION public.admin_suspend_professional_listing(p_id uuid, p_note text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
BEGIN
  IF NOT public.univia_is_admin() THEN
    RAISE EXCEPTION 'NOT_ALLOWED' USING ERRCODE = 'P0001';
  END IF;
  IF v_note IS NULL OR char_length(v_note) > 500 THEN
    RAISE EXCEPTION 'INVALID_INPUT' USING ERRCODE = 'P0001';
  END IF;
  UPDATE public.professional_resources
  SET status = 'suspended', reviewed_by = auth.uid(), reviewed_at = now(), review_note = v_note, updated_at = now()
  WHERE id = p_id AND status = 'approved';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'INVALID_STATE' USING ERRCODE = 'P0001';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_list_professional_listings(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_decide_professional_listing(uuid, text, integer[], text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_suspend_professional_listing(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_list_professional_listings(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_decide_professional_listing(uuid, text, integer[], text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_suspend_professional_listing(uuid, text) TO authenticated;
