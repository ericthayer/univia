/*
  Directory review fix (PR 3 review): approvals must name the credentials the
  admin reviewed. An owner can replace or reorder credentials while a listing
  is pending, so p_verified positions are applied only when
  p_reviewed_credentials still equals the stored credentials; otherwise the
  call raises INVALID_STATE and the admin reloads the queue.

  The 4-argument version is dropped so no caller can approve without the
  snapshot. Reversal: re-run admin_decide_professional_listing from
  20261212190000_professional_directory.sql and drop the 5-argument version.
*/

DROP FUNCTION IF EXISTS public.admin_decide_professional_listing(uuid, text, integer[], text);

CREATE OR REPLACE FUNCTION public.admin_decide_professional_listing(
  p_id uuid,
  p_decision text,
  p_verified integer[] DEFAULT '{}',
  p_note text DEFAULT NULL,
  p_reviewed_credentials jsonb DEFAULT NULL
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
    -- The owner can edit a pending listing while it is open in the queue. The
    -- ticked positions only make sense against the credentials the admin saw.
    IF p_reviewed_credentials IS NULL OR p_reviewed_credentials IS DISTINCT FROM v_listing.credentials THEN
      RAISE EXCEPTION 'INVALID_STATE' USING ERRCODE = 'P0001';
    END IF;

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

REVOKE ALL ON FUNCTION public.admin_decide_professional_listing(uuid, text, integer[], text, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_decide_professional_listing(uuid, text, integer[], text, jsonb) TO authenticated;
