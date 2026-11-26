-- traffic1: visits to every public page of locappoint.com, counted without cookies.
--
-- The site sends one count per page it shows. The database adds one to a daily total by page,
-- where the visit came from, phone or computer, and country. Nothing is stored on the visitor's
-- device, no IP address is kept, and nothing ties a count to a person.
--
-- A visit is one open of the site in a tab. Each visit also says, later, whether it reached a
-- business page and whether it booked, so a landing page (a blog post, a city page) can be judged by
-- the bookings it brings. Visitors are counted per day from a hash of the connection that uses a
-- salt made fresh each day and deleted the day after, so the same person cannot be followed from
-- one day to the next. Staff, bots and private screens (portal, admin, a booking's own pages) are
-- not counted.
--
-- Safe to run again.

BEGIN;

CREATE TABLE IF NOT EXISTS public.site_stats (
  day date NOT NULL,
  kind text NOT NULL CHECK (kind IN ('visit', 'view', 'business', 'booked')),
  page_group text NOT NULL,
  path text NOT NULL,
  source text NOT NULL,
  device text NOT NULL CHECK (device IN ('mobile', 'desktop')),
  country text NOT NULL DEFAULT '',
  n integer NOT NULL DEFAULT 0,
  PRIMARY KEY (day, kind, page_group, path, source, device, country)
);
CREATE INDEX IF NOT EXISTS site_stats_day ON public.site_stats (day, kind);
ALTER TABLE public.site_stats ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.site_stats FROM anon, authenticated;

-- Today's salt and today's hashed visitors only; both go the next night.
CREATE TABLE IF NOT EXISTS public.site_salts (day date PRIMARY KEY, salt text NOT NULL);
CREATE TABLE IF NOT EXISTS public.site_visitors (day date NOT NULL, who text NOT NULL, PRIMARY KEY (day, who));
CREATE TABLE IF NOT EXISTS public.site_days (day date PRIMARY KEY, visitors integer NOT NULL DEFAULT 0);
ALTER TABLE public.site_salts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_visitors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_days ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.site_salts, public.site_visitors, public.site_days FROM anon, authenticated;

-- A path as a page group and a short path. Null for private screens, which are never counted.
-- New sections (help, blog, guides, cities) are grouped from the day they go live.
CREATE OR REPLACE FUNCTION public.site_page(p_path text)
RETURNS text[]
LANGUAGE plpgsql
IMMUTABLE
SET search_path TO ''
AS $$
DECLARE
  v text := lower(coalesce(p_path, '/'));
  v_parts text[];
BEGIN
  v := split_part(split_part(v, '?', 1), '#', 1);
  v := regexp_replace(v, '/+$', '');
  IF v = '' THEN v := '/'; END IF;
  IF v !~ '^/[a-z0-9/_.-]*$' THEN RETURN ARRAY['other', '/other']; END IF;
  IF v ~ '^/(portal|client|admin|b|me|join|team|chat|call|r|pay|payouts|forgot-password|reset-password|auth/confirm)(/|$)' THEN
    RETURN NULL;
  END IF;
  v_parts := string_to_array(trim(both '/' from v), '/');
  RETURN CASE
    WHEN v = '/' THEN ARRAY['home', '/']
    WHEN v = '/businesses' THEN ARRAY['businesses', v]
    WHEN v = '/app' THEN ARRAY['app', v]
    WHEN v ~ '^/auth' THEN ARRAY['auth', '/auth']
    WHEN v ~ '^/(legal|privacy|terms)(/|$)' THEN ARRAY['legal', left(v, 60)]
    WHEN v ~ '^/(contact|partnership)$' THEN ARRAY['contact', v]
    WHEN v ~ '^/help(/|$)' THEN ARRAY['help', left(v, 120)]
    WHEN v ~ '^/blog(/|$)' THEN ARRAY['blog', left(v, 120)]
    WHEN v ~ '^/guides?(/|$)' THEN ARRAY['guides', left(v, 120)]
    WHEN v ~ '^/(lisbon|porto|lagos|abuja|portugal|nigeria|cities)(/|$)' THEN ARRAY['places', left(v, 120)]
    WHEN array_length(v_parts, 1) = 1 THEN ARRAY['business', left(v, 80)]
    ELSE ARRAY['other', '/other']
  END;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.site_page(text) FROM PUBLIC, anon, authenticated;

-- One count from the site. p_kind: 'visit' (the first page of a tab, with its source), 'view' (any
-- page), 'business' (the visit reached a business page), 'booked' (the visit made a booking). For
-- business and booked, p_path is the page the visit landed on.
CREATE OR REPLACE FUNCTION public.site_count(p_kind text, p_path text, p_source text, p_device text, p_country text, p_agent text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_page text[] := public.site_page(p_path);
  v_day date := (now() AT TIME ZONE 'Europe/Lisbon')::date;
  v_ip text := public.request_origin();
  v_agent text := left(coalesce(p_agent, ''), 300);
  v_source text := CASE WHEN p_source IN ('direct', 'google', 'bing', 'duckduckgo', 'yahoo', 'ecosia', 'chatgpt', 'perplexity', 'claude', 'gemini', 'copilot',
                                          'whatsapp', 'instagram', 'facebook', 'tiktok', 'x', 'linkedin', 'youtube', 'email', 'qr', 'app', 'other')
                        THEN p_source ELSE 'other' END;
  v_salt text;
BEGIN
  IF p_kind NOT IN ('visit', 'view', 'business', 'booked') OR v_page IS NULL THEN
    RETURN;
  END IF;
  -- Bots, previews and headless browsers are not visitors.
  IF v_agent = '' OR v_agent ~* '(bot|crawl|spider|slurp|headless|preview|scanner|lighthouse|pagespeed|python|curl|wget|axios|node-fetch|go-http|java/|facebookexternalhit|whatsapp/)' THEN
    RETURN;
  END IF;
  -- Staff looking around are not visitors.
  IF auth.uid() IS NOT NULL AND public.is_admin() THEN
    RETURN;
  END IF;
  IF NOT public.rate_ok(CASE WHEN v_ip IS NOT NULL THEN 'site:' || v_ip END, 600, 3600) THEN
    RETURN;
  END IF;

  INSERT INTO public.site_stats (day, kind, page_group, path, source, device, country, n)
  VALUES (v_day, p_kind, v_page[1], v_page[2], v_source,
          CASE WHEN p_device = 'mobile' THEN 'mobile' ELSE 'desktop' END,
          CASE WHEN p_country ~ '^[A-Z]{2}$' THEN p_country ELSE '' END, 1)
  ON CONFLICT (day, kind, page_group, path, source, device, country) DO UPDATE SET n = public.site_stats.n + 1;

  IF p_kind = 'visit' THEN
    INSERT INTO public.site_salts (day, salt) VALUES (v_day, md5(gen_random_uuid()::text || clock_timestamp()::text))
    ON CONFLICT (day) DO NOTHING;
    SELECT salt INTO v_salt FROM public.site_salts WHERE day = v_day;
    INSERT INTO public.site_visitors (day, who)
    VALUES (v_day, md5(v_salt || '|' || coalesce(v_ip, '') || '|' || v_agent))
    ON CONFLICT DO NOTHING;
  END IF;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.site_count(text, text, text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.site_count(text, text, text, text, text, text) TO anon, authenticated;

-- Each night: yesterday's visitors become one number, and the salts and hashes go.
CREATE OR REPLACE FUNCTION public.site_tidy()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_today date := (now() AT TIME ZONE 'Europe/Lisbon')::date;
BEGIN
  INSERT INTO public.site_days (day, visitors)
  SELECT day, count(*) FROM public.site_visitors WHERE day < v_today GROUP BY day
  ON CONFLICT (day) DO UPDATE SET visitors = EXCLUDED.visitors;
  DELETE FROM public.site_visitors WHERE day < v_today;
  DELETE FROM public.site_salts WHERE day < v_today;
  -- Daily totals are kept 25 months, for a year against the year before.
  DELETE FROM public.site_stats WHERE day < v_today - interval '25 months';
END;
$$;
REVOKE EXECUTE ON FUNCTION public.site_tidy() FROM PUBLIC, anon, authenticated;
SELECT cron.unschedule('site-tidy') WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'site-tidy');
SELECT cron.schedule('site-tidy', '7 0 * * *', 'SELECT public.site_tidy()');

-- Staff: one period against the one before, for all countries or one visitor country.
CREATE OR REPLACE FUNCTION public.admin_traffic(p_days integer DEFAULT 30, p_country text DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_days integer := CASE WHEN p_days IN (7, 30, 90) THEN p_days ELSE 30 END;
  v_country text := CASE WHEN p_country ~ '^[A-Z]{2}$' THEN p_country END;
  v_today date := (now() AT TIME ZONE 'Europe/Lisbon')::date;
  v_from date;
  v_prev date;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admins only' USING ERRCODE = '42501';
  END IF;
  v_from := v_today - (v_days - 1);
  v_prev := v_from - v_days;

  RETURN (
    WITH s AS (
      SELECT x.*, x.day >= v_from AS cur
        FROM public.site_stats x
       WHERE x.day >= v_prev AND (v_country IS NULL OR x.country = v_country)),
    uniq AS (
      SELECT day, visitors FROM public.site_days WHERE day >= v_prev
      UNION ALL
      SELECT day, count(*)::integer FROM public.site_visitors WHERE day >= v_prev
         AND NOT EXISTS (SELECT 1 FROM public.site_days d WHERE d.day = site_visitors.day) GROUP BY day)
    SELECT jsonb_build_object(
      'days', v_days,
      'country', v_country,
      'from', v_from,
      'totals', jsonb_build_object(
        'visits', (SELECT coalesce(sum(n), 0) FROM s WHERE cur AND kind = 'visit'),
        'visits_prev', (SELECT coalesce(sum(n), 0) FROM s WHERE NOT cur AND kind = 'visit'),
        'views', (SELECT coalesce(sum(n), 0) FROM s WHERE cur AND kind = 'view'),
        'views_prev', (SELECT coalesce(sum(n), 0) FROM s WHERE NOT cur AND kind = 'view'),
        'business', (SELECT coalesce(sum(n), 0) FROM s WHERE cur AND kind = 'business'),
        'business_prev', (SELECT coalesce(sum(n), 0) FROM s WHERE NOT cur AND kind = 'business'),
        'booked', (SELECT coalesce(sum(n), 0) FROM s WHERE cur AND kind = 'booked'),
        'booked_prev', (SELECT coalesce(sum(n), 0) FROM s WHERE NOT cur AND kind = 'booked'),
        -- Visitors are counted per day, so this is a sum of daily visitors, for every country.
        'visitors', (SELECT coalesce(sum(visitors), 0) FROM uniq WHERE day >= v_from),
        'visitors_prev', (SELECT coalesce(sum(visitors), 0) FROM uniq WHERE day < v_from)),
      'series', (
        SELECT jsonb_agg(jsonb_build_object(
                 'at', (d::timestamp AT TIME ZONE 'Europe/Lisbon'),
                 'cur', (SELECT coalesce(sum(n), 0) FROM s WHERE kind = 'visit' AND s.day = d),
                 'prev', (SELECT coalesce(sum(n), 0) FROM s WHERE kind = 'visit' AND s.day = d - v_days)) ORDER BY d)
          FROM generate_series(v_from, v_today, interval '1 day') g(dd), LATERAL (SELECT g.dd::date AS d) z),
      'groups', coalesce((
        SELECT jsonb_agg(jsonb_build_object('group', page_group, 'views', views, 'views_prev', views_prev, 'visits', visits, 'business', business, 'booked', booked)
                         ORDER BY views DESC, visits DESC)
          FROM (SELECT page_group,
                       coalesce(sum(n) FILTER (WHERE cur AND kind = 'view'), 0) AS views,
                       coalesce(sum(n) FILTER (WHERE NOT cur AND kind = 'view'), 0) AS views_prev,
                       coalesce(sum(n) FILTER (WHERE cur AND kind = 'visit'), 0) AS visits,
                       coalesce(sum(n) FILTER (WHERE cur AND kind = 'business'), 0) AS business,
                       coalesce(sum(n) FILTER (WHERE cur AND kind = 'booked'), 0) AS booked
                  FROM s GROUP BY page_group
                HAVING sum(n) FILTER (WHERE cur) > 0) g), '[]'::jsonb),
      'pages', coalesce((
        SELECT jsonb_agg(jsonb_build_object('path', path, 'group', page_group, 'views', views, 'views_prev', views_prev, 'visits', visits, 'business', business, 'booked', booked)
                         ORDER BY views DESC, visits DESC)
          FROM (SELECT path, page_group,
                       coalesce(sum(n) FILTER (WHERE cur AND kind = 'view'), 0) AS views,
                       coalesce(sum(n) FILTER (WHERE NOT cur AND kind = 'view'), 0) AS views_prev,
                       coalesce(sum(n) FILTER (WHERE cur AND kind = 'visit'), 0) AS visits,
                       coalesce(sum(n) FILTER (WHERE cur AND kind = 'business'), 0) AS business,
                       coalesce(sum(n) FILTER (WHERE cur AND kind = 'booked'), 0) AS booked
                  FROM s GROUP BY path, page_group
                HAVING sum(n) FILTER (WHERE cur) > 0
                 ORDER BY 3 DESC, 5 DESC LIMIT 50) p), '[]'::jsonb),
      'sources', coalesce((
        SELECT jsonb_agg(jsonb_build_object('source', source, 'visits', visits, 'visits_prev', visits_prev, 'business', business, 'booked', booked) ORDER BY visits DESC)
          FROM (SELECT source,
                       coalesce(sum(n) FILTER (WHERE cur AND kind = 'visit'), 0) AS visits,
                       coalesce(sum(n) FILTER (WHERE NOT cur AND kind = 'visit'), 0) AS visits_prev,
                       coalesce(sum(n) FILTER (WHERE cur AND kind = 'business'), 0) AS business,
                       coalesce(sum(n) FILTER (WHERE cur AND kind = 'booked'), 0) AS booked
                  FROM s GROUP BY source
                HAVING sum(n) FILTER (WHERE kind = 'visit') > 0) o), '[]'::jsonb),
      'countries', coalesce((
        SELECT jsonb_agg(jsonb_build_object('country', country, 'visits', visits, 'visits_prev', visits_prev) ORDER BY visits DESC)
          FROM (SELECT country,
                       coalesce(sum(n) FILTER (WHERE cur AND kind = 'visit'), 0) AS visits,
                       coalesce(sum(n) FILTER (WHERE NOT cur AND kind = 'visit'), 0) AS visits_prev
                  FROM s GROUP BY country
                HAVING sum(n) FILTER (WHERE kind = 'visit') > 0
                 ORDER BY 2 DESC LIMIT 30) c), '[]'::jsonb),
      'devices', (
        SELECT jsonb_build_object(
                 'mobile', coalesce(sum(n) FILTER (WHERE cur AND kind = 'visit' AND device = 'mobile'), 0),
                 'desktop', coalesce(sum(n) FILTER (WHERE cur AND kind = 'visit' AND device = 'desktop'), 0))
          FROM s)
    )
  );
END;
$$;
REVOKE EXECUTE ON FUNCTION public.admin_traffic(integer, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_traffic(integer, text) TO authenticated;

COMMIT;
