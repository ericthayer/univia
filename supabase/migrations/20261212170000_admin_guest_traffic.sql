/*
  Admin guest traffic breakdown.

  Every guest (anonymous auth user) is put in one segment from the
  browser string and IP of its latest session:
    team       IP also used by an admin account's session
    lighthouse Lighthouse or PageSpeed runs
    headless   other headless browsers and automation
    crawler    search, SEO and link-preview bots, scripts and CLIs
    browser    everything else: likely real people
    unknown    no session left to classify
  "active" means the guest has a saved audit or demand letter (Analyze
  Report saves nothing, so it is not counted).

  Admin only (univia_is_admin). Returns counts, never IPs or user agents.
*/

CREATE OR REPLACE FUNCTION public.admin_guest_traffic(p_days integer DEFAULT 30)
RETURNS TABLE (segment text, guests integer, active integer)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT public.univia_is_admin() THEN
    RAISE EXCEPTION 'NOT_ALLOWED' USING ERRCODE = 'P0001';
  END IF;
  IF p_days IS NULL OR p_days < 1 OR p_days > 365 THEN
    RAISE EXCEPTION 'INVALID_INPUT' USING ERRCODE = 'P0001';
  END IF;

  RETURN QUERY
  WITH team_ips AS (
    SELECT DISTINCT s.ip
    FROM auth.sessions s
    JOIN public.user_profiles p ON p.id = s.user_id
    WHERE p.is_admin AND s.ip IS NOT NULL
  ),
  guests AS (
    SELECT
      u.id,
      latest.ip,
      coalesce(latest.user_agent, '') AS ua,
      latest.ip IS NULL AS no_session
    FROM auth.users u
    LEFT JOIN LATERAL (
      SELECT s.ip, s.user_agent
      FROM auth.sessions s
      WHERE s.user_id = u.id
      ORDER BY s.created_at DESC
      LIMIT 1
    ) latest ON true
    WHERE u.is_anonymous
      AND u.created_at >= now() - make_interval(days => p_days)
  ),
  classified AS (
    SELECT
      g.id,
      CASE
        WHEN g.no_session THEN 'unknown'
        WHEN g.ip IN (SELECT t.ip FROM team_ips t) THEN 'team'
        WHEN g.ua ~* '(lighthouse|pagespeed|gtmetrix)' THEN 'lighthouse'
        WHEN g.ua ~* '(headless|phantomjs|puppeteer|playwright|selenium|lightpanda)' THEN 'headless'
        WHEN g.ua = ''
          OR g.ua ~* '(bot|crawl|spider|slurp|facebookexternalhit|preview|embed|dataprovider|curl|wget|python|node|axios|go-http|java/|okhttp|deno)'
          THEN 'crawler'
        ELSE 'browser'
      END AS segment,
      (
        EXISTS (SELECT 1 FROM public.accessibility_audits a WHERE a.user_id = g.id)
        OR EXISTS (SELECT 1 FROM public.demand_letters l WHERE l.user_id = g.id)
      ) AS is_active
    FROM guests g
  )
  SELECT c.segment, count(*)::integer, (count(*) FILTER (WHERE c.is_active))::integer
  FROM classified c
  GROUP BY c.segment
  ORDER BY count(*) DESC;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_guest_traffic(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_guest_traffic(integer) TO authenticated;
