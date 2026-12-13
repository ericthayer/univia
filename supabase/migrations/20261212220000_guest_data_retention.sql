/*
  Guest data retention (#95, rule decided in #72).

  Guest (anonymous) letters, their stored files and guest audits are deleted
  30 days after they were created. Account data is untouched: a guest who
  signs up keeps the same user id with is_anonymous = false, so nothing of
  theirs matches.

  Guests idle for 30 days who own nothing any more are deleted too, with the
  same rule as univia-qa/anonymous-purge/purge-inactive-anonymous-PROD.sql
  (minus the retired prototype table user_roles, which is not in migrations;
  a guest still referenced by a leftover table is skipped, not deleted).
  "Idle" also looks at their newest session, so a guest who keeps using the
  same session is not removed.

  Storage objects cannot be deleted from SQL, so the work is split:
    - pg_cron calls public.run_guest_retention() every hour. It deletes expired
      guest audits itself, and wakes the guest-retention Edge Function only
      when letters or guests are waiting.
    - The function removes the files through the Storage API, then calls the
      service-role functions below to delete the rows. A failed file removal
      leaves the rows in place, so the next run retries and no file is orphaned.

  The function is woken with the scan worker's Vault secrets ('scan_worker_url',
  'scan_worker_secret'), like send-alerts. Without them only audits are purged.
*/

-- 1. The rule ---------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.guest_retention_cutoff()
RETURNS timestamptz
LANGUAGE sql
STABLE
SET search_path = ''
AS $$
  SELECT now() - interval '30 days';
$$;

-- A guest with no data left, idle since before the cutoff.
CREATE OR REPLACE FUNCTION public.is_idle_empty_guest(p_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM auth.users u
    WHERE u.id = p_user_id
      AND u.is_anonymous
      AND greatest(
            u.created_at,
            u.last_sign_in_at,
            (SELECT max(greatest(s.created_at, s.updated_at)) FROM auth.sessions s WHERE s.user_id = u.id)
          ) < public.guest_retention_cutoff()
      AND NOT EXISTS (SELECT 1 FROM public.accessibility_audits x WHERE x.user_id = u.id)
      AND NOT EXISTS (SELECT 1 FROM public.demand_letters x WHERE x.user_id = u.id)
      AND NOT EXISTS (SELECT 1 FROM public.sites x WHERE x.owner_id = u.id)
      AND NOT EXISTS (SELECT 1 FROM public.businesses x WHERE x.owner_id = u.id)
      AND NOT EXISTS (SELECT 1 FROM public.shared_analysis_links x WHERE x.created_by = u.id)
      AND NOT EXISTS (SELECT 1 FROM public.action_plans x WHERE x.user_id = u.id)
      AND NOT EXISTS (SELECT 1 FROM public.remediation_records x WHERE x.owner_id = u.id)
      AND NOT EXISTS (SELECT 1 FROM public.subscriptions x WHERE x.user_id = u.id)
  );
$$;

-- 2. Audits: no files, so SQL alone -------------------------------------------------

-- Violations cascade; action plans that pointed at an audit keep the plan.
CREATE OR REPLACE FUNCTION public.purge_expired_guest_audits(p_limit integer DEFAULT 5000)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_deleted integer;
BEGIN
  WITH doomed AS (
    SELECT a.id
    FROM public.accessibility_audits a
    JOIN auth.users u ON u.id = a.user_id
    WHERE u.is_anonymous
      AND a.created_at < public.guest_retention_cutoff()
    ORDER BY a.created_at
    LIMIT greatest(coalesce(p_limit, 0), 0)
  )
  DELETE FROM public.accessibility_audits a
  USING doomed
  WHERE a.id = doomed.id;
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RETURN v_deleted;
END;
$$;

-- 3. Letters: the function removes files first ---------------------------------------

CREATE OR REPLACE FUNCTION public.list_expired_guest_letters(p_limit integer DEFAULT 200)
RETURNS TABLE (letter_id uuid, user_id uuid, file_storage_path text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT d.id, d.user_id, d.file_storage_path
  FROM public.demand_letters d
  JOIN auth.users u ON u.id = d.user_id
  WHERE u.is_anonymous
    AND d.created_at < public.guest_retention_cutoff()
  ORDER BY d.created_at
  LIMIT least(greatest(coalesce(p_limit, 0), 0), 1000);
$$;

-- Re-checks every id, so a letter whose owner signed up in the meantime stays.
-- Share links cascade.
CREATE OR REPLACE FUNCTION public.delete_expired_guest_letters(p_letter_ids uuid[])
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_deleted integer;
BEGIN
  DELETE FROM public.demand_letters d
  USING auth.users u
  WHERE d.id = ANY (coalesce(p_letter_ids, '{}'))
    AND u.id = d.user_id
    AND u.is_anonymous
    AND d.created_at < public.guest_retention_cutoff();
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RETURN v_deleted;
END;
$$;

-- 4. Guests: the function empties their Storage folder first ---------------------------

CREATE OR REPLACE FUNCTION public.list_idle_empty_guests(p_limit integer DEFAULT 200)
RETURNS TABLE (user_id uuid)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT u.id
  FROM auth.users u
  WHERE u.is_anonymous
    AND u.created_at < public.guest_retention_cutoff()
    AND public.is_idle_empty_guest(u.id)
  ORDER BY u.created_at
  LIMIT least(greatest(coalesce(p_limit, 0), 0), 1000);
$$;

-- Re-checks every id. Profiles, quota claims, settings and outbox rows cascade.
-- One at a time, so a guest still referenced by a table without a cascade is
-- skipped instead of failing the whole batch.
CREATE OR REPLACE FUNCTION public.delete_idle_empty_guests(p_user_ids uuid[])
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_id uuid;
  v_rows integer;
  v_deleted integer := 0;
BEGIN
  FOREACH v_id IN ARRAY coalesce(p_user_ids, '{}') LOOP
    BEGIN
      DELETE FROM auth.users u
      WHERE u.id = v_id
        AND public.is_idle_empty_guest(u.id);
      GET DIAGNOSTICS v_rows = ROW_COUNT;
      v_deleted := v_deleted + v_rows;
    EXCEPTION WHEN foreign_key_violation THEN
      NULL;
    END;
  END LOOP;
  RETURN v_deleted;
END;
$$;

-- 5. Schedule -----------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.run_guest_retention()
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_url text;
  v_secret text;
BEGIN
  PERFORM public.purge_expired_guest_audits();

  IF NOT EXISTS (SELECT 1 FROM public.list_expired_guest_letters(1))
     AND NOT EXISTS (SELECT 1 FROM public.list_idle_empty_guests(1)) THEN
    RETURN NULL;
  END IF;

  SELECT decrypted_secret INTO v_url FROM vault.decrypted_secrets WHERE name = 'scan_worker_url';
  SELECT decrypted_secret INTO v_secret FROM vault.decrypted_secrets WHERE name = 'scan_worker_secret';
  IF v_url IS NULL OR v_secret IS NULL OR v_url !~ '/scan-worker$' THEN
    RETURN NULL;
  END IF;

  -- The function stops starting new batches after about 40 seconds.
  RETURN net.http_post(
    url := regexp_replace(v_url, '/scan-worker$', '/guest-retention'),
    body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-scan-worker-secret', v_secret),
    timeout_milliseconds := 120000
  );
END;
$$;

REVOKE ALL ON FUNCTION public.guest_retention_cutoff() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.is_idle_empty_guest(uuid) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.purge_expired_guest_audits(integer) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.list_expired_guest_letters(integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.delete_expired_guest_letters(uuid[]) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.list_idle_empty_guests(integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.delete_idle_empty_guests(uuid[]) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.run_guest_retention() FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.list_expired_guest_letters(integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.delete_expired_guest_letters(uuid[]) TO service_role;
GRANT EXECUTE ON FUNCTION public.list_idle_empty_guests(integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.delete_idle_empty_guests(uuid[]) TO service_role;

SELECT cron.schedule('guest-retention-hourly', '41 * * * *', 'SELECT public.run_guest_retention()');
