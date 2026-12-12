/*
  Account Settings: show a free-program member when their plan ended (#107).

  my_program_status() already returns the active membership's expires_at and
  renewal_open. For an expired membership it only returned closed_at, which is
  coalesce(decided_at, updated_at): expiry keeps decided_at (the approval
  time), so the client could not tell when the plan ended. This adds the
  row's expires_at to last_closed. Everything else is unchanged: same
  signature, SECURITY DEFINER, only the caller's own rows (auth.uid()), and
  the same grants (authenticated only). No RLS change; browsers still cannot
  read program_applications.

  Safe to run more than once. Prod copy: univia-qa/free-programs/program-status-end-date-PROD.sql
*/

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
        'closed_at', coalesce(decided_at, updated_at),
        'expires_at', expires_at
      )
      FROM public.program_applications
      WHERE user_id = auth.uid() AND status IN ('declined', 'revoked', 'expired')
      ORDER BY updated_at DESC
      LIMIT 1
    )
  )
  WHERE auth.uid() IS NOT NULL
$$;

REVOKE ALL ON FUNCTION public.my_program_status() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_program_status() TO authenticated;
