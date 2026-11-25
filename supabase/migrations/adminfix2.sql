-- adminfix2: App errors grouped and resolved instead of deleted, and the WhatsApp agent's inbox.
--
-- App errors
-- - One error is one problem, whatever release it came in: rows that share a message and the first
--   line of the stack are grouped under group_key.
-- - Each error counts the people it hit (a signed-in account, or a browser seen from one address,
--   kept only as a hash) and how often it happened each day, for 60 days like the errors themselves.
-- - Staff resolve an error instead of deleting it. If it happens again it opens itself and says it
--   came back.
--
-- WhatsApp agent
-- - admin_wa_inbox: every conversation with what came of it (booked, not delivered, left without an
--   answer, an owner's alerts, or just talk), counts for each, and the agent's numbers for the header.
--
-- Needs guard.sql (client_errors), whatsapp.sql and agent.sql. Safe to run again. 

BEGIN;

-- 1. App errors: the group, who it hit, each day, and resolved.
ALTER TABLE public.client_errors ADD COLUMN IF NOT EXISTS group_key text;
ALTER TABLE public.client_errors ADD COLUMN IF NOT EXISTS people integer NOT NULL DEFAULT 1;
ALTER TABLE public.client_errors ADD COLUMN IF NOT EXISTS resolved_at timestamptz;
ALTER TABLE public.client_errors ADD COLUMN IF NOT EXISTS resolved_by uuid;
ALTER TABLE public.client_errors ADD COLUMN IF NOT EXISTS came_back_at timestamptz;

UPDATE public.client_errors
   SET group_key = md5(message || '|' || coalesce(split_part(stack, E'\n', 2), ''))
 WHERE group_key IS NULL;
CREATE INDEX IF NOT EXISTS client_errors_group ON public.client_errors (group_key);

-- Who an error reached, one row per person per error. Never read outside this file's functions.
CREATE TABLE IF NOT EXISTS public.client_error_people (
  fingerprint text NOT NULL REFERENCES public.client_errors (fingerprint) ON DELETE CASCADE,
  who text NOT NULL,
  PRIMARY KEY (fingerprint, who)
);
ALTER TABLE public.client_error_people ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.client_error_people FROM PUBLIC, anon, authenticated;

-- How often, each day.
CREATE TABLE IF NOT EXISTS public.client_error_days (
  fingerprint text NOT NULL REFERENCES public.client_errors (fingerprint) ON DELETE CASCADE,
  day date NOT NULL,
  n integer NOT NULL DEFAULT 0,
  PRIMARY KEY (fingerprint, day)
);
ALTER TABLE public.client_error_days ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.client_error_days FROM PUBLIC, anon, authenticated;

-- Errors from before this file: what they counted so far lands on the day last seen, and the one
-- person known. Only once, so running this again never counts anyone twice.
INSERT INTO public.client_error_days (fingerprint, day, n)
SELECT e.fingerprint, (e.last_seen_at AT TIME ZONE 'UTC')::date, e.count
  FROM public.client_errors e
 WHERE NOT EXISTS (SELECT 1 FROM public.client_error_days d WHERE d.fingerprint = e.fingerprint)
ON CONFLICT (fingerprint, day) DO NOTHING;
INSERT INTO public.client_error_people (fingerprint, who)
SELECT e.fingerprint, coalesce(e.user_id::text, 'first:' || e.fingerprint)
  FROM public.client_errors e
 WHERE NOT EXISTS (SELECT 1 FROM public.client_error_people p WHERE p.fingerprint = e.fingerprint)
ON CONFLICT DO NOTHING;

-- The same as guard.sql, and: the group, the person, the day, and a resolved error opens again.
CREATE OR REPLACE FUNCTION public.report_client_error(p_message text, p_stack text, p_app text, p_path text, p_release text, p_user_agent text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_ip text := public.request_origin();
  v_message text := left(COALESCE(NULLIF(trim(p_message), ''), 'Unknown error'), 500);
  v_stack text := left(p_stack, 4000);
  v_release text := left(p_release, 40);
  -- Same error in the same release is one row: message plus the first frame of the stack.
  v_fp text := md5(v_message || '|' || COALESCE(split_part(v_stack, E'\n', 2), '') || '|' || COALESCE(v_release, ''));
  v_group text := md5(v_message || '|' || COALESCE(split_part(v_stack, E'\n', 2), ''));
  -- A person: their account, or a hash of where and what they browse with. Nothing readable is kept.
  v_who text := COALESCE(auth.uid()::text, md5(COALESCE(v_ip, '') || '|' || COALESCE(left(p_user_agent, 300), '')));
  v_new integer;
BEGIN
  IF NOT public.rate_ok(CASE WHEN v_ip IS NOT NULL THEN 'errors:' || v_ip END, 20, 3600) THEN
    RETURN;
  END IF;
  UPDATE public.client_errors
     SET count = count + 1, last_seen_at = now(), path = left(p_path, 300), group_key = v_group,
         came_back_at = CASE WHEN resolved_at IS NOT NULL THEN now() ELSE came_back_at END,
         resolved_at = NULL, resolved_by = NULL
   WHERE fingerprint = v_fp;
  IF NOT FOUND THEN
    -- A runaway bug should not fill the database.
    IF (SELECT count(*) FROM public.client_errors) >= 2000 THEN
      RETURN;
    END IF;
    INSERT INTO public.client_errors (fingerprint, group_key, message, stack, app, path, release, user_agent, user_id, people)
    VALUES (v_fp, v_group, v_message, v_stack, left(p_app, 20), left(p_path, 300), v_release, left(p_user_agent, 300), auth.uid(), 0)
    ON CONFLICT (fingerprint) DO UPDATE SET count = public.client_errors.count + 1, last_seen_at = now();
  END IF;
  INSERT INTO public.client_error_people (fingerprint, who) VALUES (v_fp, v_who) ON CONFLICT DO NOTHING;
  GET DIAGNOSTICS v_new = ROW_COUNT;
  IF v_new > 0 THEN
    UPDATE public.client_errors SET people = people + 1 WHERE fingerprint = v_fp;
  END IF;
  INSERT INTO public.client_error_days (fingerprint, day, n) VALUES (v_fp, (now() AT TIME ZONE 'UTC')::date, 1)
  ON CONFLICT (fingerprint, day) DO UPDATE SET n = public.client_error_days.n + 1;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.report_client_error(text, text, text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.report_client_error(text, text, text, text, text, text) TO anon, authenticated;

-- Staff: the errors grouped, open first. p_view 'open' or 'resolved'.
CREATE OR REPLACE FUNCTION public.admin_errors(p_view text DEFAULT 'open')
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admins only' USING ERRCODE = '42501';
  END IF;
  IF coalesce(p_view, 'open') NOT IN ('open', 'resolved') THEN
    RAISE EXCEPTION 'Unknown view' USING ERRCODE = '22023';
  END IF;
  RETURN (
    WITH g AS (
      SELECT e.group_key AS key,
             sum(e.count) AS times,
             min(e.first_seen_at) AS first_seen,
             max(e.last_seen_at) AS last_seen,
             bool_and(e.resolved_at IS NOT NULL) AS resolved,
             max(e.resolved_at) AS resolved_at,
             max(e.came_back_at) AS came_back_at,
             bool_or(e.user_id IS NOT NULL) AS signed_in
        FROM public.client_errors e
       WHERE e.group_key IS NOT NULL
       GROUP BY e.group_key),
    rows AS (
      SELECT g.*,
             latest.message, latest.stack, latest.path, latest.user_agent, latest.app, latest.release,
             (SELECT count(DISTINCT p.who) FROM public.client_error_people p
                JOIN public.client_errors x ON x.fingerprint = p.fingerprint WHERE x.group_key = g.key) AS people,
             (SELECT coalesce(jsonb_agg(DISTINCT x.release) FILTER (WHERE x.release IS NOT NULL), '[]'::jsonb)
                FROM public.client_errors x WHERE x.group_key = g.key) AS releases,
             (SELECT coalesce(jsonb_agg(DISTINCT x.path) FILTER (WHERE x.path IS NOT NULL), '[]'::jsonb)
                FROM public.client_errors x WHERE x.group_key = g.key) AS paths,
             (SELECT coalesce(jsonb_agg(DISTINCT x.user_agent) FILTER (WHERE x.user_agent IS NOT NULL), '[]'::jsonb)
                FROM public.client_errors x WHERE x.group_key = g.key) AS user_agents,
             (SELECT jsonb_agg(coalesce(d.n, 0) ORDER BY s.day)
                FROM generate_series((now() AT TIME ZONE 'UTC')::date - 13, (now() AT TIME ZONE 'UTC')::date, interval '1 day') AS s(day)
                LEFT JOIN LATERAL (SELECT sum(cd.n) AS n FROM public.client_error_days cd
                                     JOIN public.client_errors x ON x.fingerprint = cd.fingerprint
                                    WHERE x.group_key = g.key AND cd.day = s.day::date) d ON true) AS days
        FROM g
        CROSS JOIN LATERAL (SELECT x.message, x.stack, x.path, x.user_agent, x.app, x.release
                              FROM public.client_errors x WHERE x.group_key = g.key
                             ORDER BY x.last_seen_at DESC LIMIT 1) latest)
    SELECT jsonb_build_object(
      'counts', jsonb_build_object('open', (SELECT count(*) FROM g WHERE NOT g.resolved), 'resolved', (SELECT count(*) FROM g WHERE g.resolved)),
      'rows', coalesce((SELECT jsonb_agg(to_jsonb(r) ORDER BY r.last_seen DESC)
                          FROM rows r WHERE r.resolved = (coalesce(p_view, 'open') = 'resolved')), '[]'::jsonb)));
END;
$$;
REVOKE EXECUTE ON FUNCTION public.admin_errors(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_errors(text) TO authenticated;

-- Staff: resolve an error (every release of it), or open it again.
CREATE OR REPLACE FUNCTION public.admin_error_resolve(p_key text, p_resolved boolean DEFAULT true)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admins only' USING ERRCODE = '42501';
  END IF;
  UPDATE public.client_errors
     SET resolved_at = CASE WHEN p_resolved THEN now() END,
         resolved_by = CASE WHEN p_resolved THEN auth.uid() END,
         came_back_at = CASE WHEN p_resolved THEN came_back_at END
   WHERE group_key = p_key;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'That error is gone' USING ERRCODE = 'P0002';
  END IF;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.admin_error_resolve(text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_error_resolve(text, boolean) TO authenticated;

-- The Overview's "needs you" counts open errors only, one per problem. The same as admin1.sql
-- otherwise.
CREATE OR REPLACE FUNCTION public.admin_pulse(p_days integer DEFAULT 30, p_country text DEFAULT NULL)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_days integer := CASE WHEN p_days IN (1, 7, 30, 90) THEN p_days ELSE 30 END;
  v_country text := CASE WHEN p_country IN ('NG', 'PT') THEN p_country END;
  v_tz text := CASE WHEN p_country = 'NG' THEN 'Africa/Lagos' ELSE 'Europe/Lisbon' END;
  v_to timestamptz := now();
  v_from timestamptz;
  v_prev timestamptz;
  v_today date;
  v_step interval;
  v_steps integer;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admins only' USING ERRCODE = '42501';
  END IF;

  v_from := v_to - make_interval(days => v_days);
  v_prev := v_from - make_interval(days => v_days);
  v_today := (v_to AT TIME ZONE v_tz)::date;
  -- 24 hours go by the hour; longer periods by the day.
  v_step := CASE WHEN v_days = 1 THEN interval '1 hour' ELSE interval '1 day' END;
  v_steps := CASE WHEN v_days = 1 THEN 24 ELSE v_days END;

  RETURN (
    WITH biz AS (
      SELECT b.* FROM public.businesses b
       WHERE NOT coalesce(b.is_demo, false) AND (v_country IS NULL OR b.country = v_country)
    ),
    bk AS (
      SELECT a.*, b.country AS b_country
        FROM public.appointments a JOIN biz b ON b.id = a.business_id
    ),
    made AS (
      SELECT bk.*, (bk.created_at >= v_from) AS cur FROM bk WHERE bk.created_at >= v_prev
    ),
    steps AS (
      SELECT i, v_from + (i * v_step) AS t0 FROM generate_series(0, v_steps - 1) i
    )
    SELECT jsonb_build_object(
      'days', v_days,
      'country', v_country,
      'timezone', v_tz,
      'updated_at', v_to,

      'bookings', jsonb_build_object(
        'cur', (SELECT count(*) FROM made WHERE cur),
        'prev', (SELECT count(*) FROM made WHERE NOT cur),
        'series', (
          SELECT jsonb_agg(jsonb_build_object(
                   'at', s.t0,
                   'cur', (SELECT count(*) FROM made m WHERE m.created_at >= s.t0 AND m.created_at < s.t0 + v_step),
                   'prev', (SELECT count(*) FROM made m WHERE m.created_at >= s.t0 - make_interval(days => v_days)
                                                          AND m.created_at < s.t0 - make_interval(days => v_days) + v_step)
                 ) ORDER BY s.i)
            FROM steps s
        ),
        'sources', coalesce((
          SELECT jsonb_agg(jsonb_build_object('source', x.source, 'cur', x.cur, 'prev', x.prev) ORDER BY x.cur DESC, x.source)
            FROM (SELECT coalesce(m.source, 'unknown') AS source,
                         count(*) FILTER (WHERE m.cur) AS cur, count(*) FILTER (WHERE NOT m.cur) AS prev
                    FROM made m GROUP BY 1) x
        ), '[]'::jsonb),
        'value', coalesce((
          SELECT jsonb_agg(jsonb_build_object('currency', x.currency, 'cur', x.cur, 'prev', x.prev) ORDER BY x.currency)
            FROM (SELECT CASE WHEN m.b_country = 'NG' THEN 'NGN' ELSE 'EUR' END AS currency,
                         coalesce(sum(m.price) FILTER (WHERE m.cur), 0) AS cur,
                         coalesce(sum(m.price) FILTER (WHERE NOT m.cur), 0) AS prev
                    FROM made m WHERE m.status <> 'cancelled' AND m.price IS NOT NULL GROUP BY 1) x
        ), '[]'::jsonb)
      ),

      -- Visit to booking: bookings made on the page against page visits, by the day.
      'conversion', (
        SELECT jsonb_build_object(
          'views', coalesce(sum(p.count) FILTER (WHERE p.day >= (v_from AT TIME ZONE v_tz)::date), 0),
          'views_prev', coalesce(sum(p.count) FILTER (WHERE p.day < (v_from AT TIME ZONE v_tz)::date), 0),
          'booked', (SELECT count(*) FROM made m WHERE m.cur AND m.source = 'web'),
          'booked_prev', (SELECT count(*) FROM made m WHERE NOT m.cur AND m.source = 'web'),
          'trend', (
            SELECT jsonb_agg(x.n ORDER BY x.k)
              FROM (SELECT k, (SELECT count(*) FROM made m WHERE m.source = 'web'
                                  AND m.created_at >= v_from + (k * (v_to - v_from) / 8)
                                  AND m.created_at < v_from + ((k + 1) * (v_to - v_from) / 8)) AS n
                      FROM generate_series(0, 7) k) x
          )
        )
          FROM public.page_stats p JOIN biz b ON b.id = p.business_id
         WHERE p.event = 'view' AND p.day >= (v_prev AT TIME ZONE v_tz)::date
      ),

      -- How long owners take to answer a booking request: the median, and how many answers.
      'answer', (
        SELECT jsonb_build_object(
          'cur_min', round((percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM a.answered_at - a.requested_at)) FILTER (WHERE a.requested_at >= v_from) / 60)::numeric),
          'prev_min', round((percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM a.answered_at - a.requested_at)) FILTER (WHERE a.requested_at < v_from) / 60)::numeric),
          'answered', count(*) FILTER (WHERE a.requested_at >= v_from)
        )
          FROM bk a
         WHERE a.requested_at >= v_prev AND a.answered_at IS NOT NULL AND public.is_client_booking(a.source)
      ),

      -- No-shows among visits that were due in the period.
      'no_shows', (
        SELECT jsonb_build_object(
          'cur', count(*) FILTER (WHERE a.status = 'no_show' AND a.appointment_date > v_today - v_days),
          'cur_of', count(*) FILTER (WHERE a.appointment_date > v_today - v_days),
          'prev', count(*) FILTER (WHERE a.status = 'no_show' AND a.appointment_date <= v_today - v_days),
          'prev_of', count(*) FILTER (WHERE a.appointment_date <= v_today - v_days)
        )
          FROM bk a
         WHERE a.status IN ('completed', 'no_show')
           AND a.appointment_date > v_today - (2 * v_days) AND a.appointment_date <= v_today
      ),

      -- Calls someone joined; nothing is recorded, so this counts calls, not minutes.
      'calls', (
        SELECT jsonb_build_object(
          'cur', count(*) FILTER (WHERE c.first_in >= v_from),
          'prev', count(*) FILTER (WHERE c.first_in < v_from),
          'free_first', count(*) FILTER (WHERE c.first_in >= v_from AND c.free),
          'video', count(*) FILTER (WHERE c.first_in >= v_from AND c.video)
        )
          FROM (
            SELECT cp.appointment_id, min(cp.created_at) AS first_in, bool_or(cp.way = 'video') AS video,
                   coalesce(bool_or(public.service_is_free_call(s)), false) AS free
              FROM public.call_people cp
              JOIN bk a ON a.id = cp.appointment_id
              LEFT JOIN public.services s ON s.id = a.service_id
             GROUP BY cp.appointment_id
          ) c
         WHERE c.first_in >= v_prev
      ),

      -- Contact kept inside the booking: the chat stopped someone sending a number, email, handle or link.
      'stops', (
        SELECT jsonb_build_object(
          'cur', count(*) FILTER (WHERE s.created_at >= v_from),
          'prev', count(*) FILTER (WHERE s.created_at < v_from),
          'by_kind', jsonb_build_object(
            'phone', count(*) FILTER (WHERE s.created_at >= v_from AND s.kind = 'phone'),
            'email', count(*) FILTER (WHERE s.created_at >= v_from AND s.kind = 'email'),
            'handle', count(*) FILTER (WHERE s.created_at >= v_from AND s.kind = 'handle'),
            'link', count(*) FILTER (WHERE s.created_at >= v_from AND s.kind = 'link')),
          'by_side', jsonb_build_object(
            'client', count(*) FILTER (WHERE s.created_at >= v_from AND s.side = 'client'),
            'business', count(*) FILTER (WHERE s.created_at >= v_from AND s.side = 'business')),
          'bookings', count(DISTINCT s.appointment_id) FILTER (WHERE s.created_at >= v_from)
        )
          FROM public.chat_contact_stops s JOIN bk a ON a.id = s.appointment_id
         WHERE s.created_at >= v_prev
      ),

      -- What needs a person now, whatever the period.
      'attention', jsonb_build_object(
        'waiting', (
          SELECT jsonb_build_object('count', count(*), 'businesses', count(DISTINCT a.business_id), 'oldest', min(a.requested_at))
            FROM bk a
           WHERE a.status = 'pending' AND a.appointment_date >= v_today
             AND a.requested_at < now() - interval '2 hours'
        ),
        'photos', (
          SELECT jsonb_build_object('count', count(*), 'businesses', count(DISTINCT p.business_id), 'oldest', min(p.created_at))
            FROM public.business_photos p JOIN biz b ON b.id = p.business_id
           WHERE p.state = 'review'
        ),
        'tickets', (
          SELECT jsonb_build_object('count', count(*), 'urgent', count(*) FILTER (WHERE t.priority = 1), 'oldest', min(t.created_at))
            FROM public.support_tickets t
           WHERE t.status = 'open'
             AND (v_country IS NULL OR t.business_id IS NULL OR EXISTS (SELECT 1 FROM biz b WHERE b.id = t.business_id))
        ),
        'verifications', (
          SELECT jsonb_build_object('count', count(*), 'oldest', min(v.updated_at))
            FROM public.business_verifications v JOIN biz b ON b.id = v.business_id
           WHERE v.status = 'submitted'
        ),
        'blocks', (
          SELECT jsonb_build_object('count', count(*), 'oldest', min(k.created_at))
            FROM public.client_blocks k JOIN biz b ON b.id = k.business_id
           WHERE k.review = 'pending'
        ),
        'messages', (
          SELECT jsonb_build_object('count', count(*), 'whatsapp', count(*) FILTER (WHERE q.channel = 'whatsapp'),
                                    'email', count(*) FILTER (WHERE q.channel = 'email'), 'push', count(*) FILTER (WHERE q.channel = 'push'),
                                    'oldest', min(q.created_at))
            FROM public.notification_queue q
           WHERE q.status = 'failed' AND q.created_at > now() - interval '7 days'
        ),
        'errors', (
          SELECT jsonb_build_object('count', count(DISTINCT coalesce(e.group_key, e.fingerprint)), 'times', coalesce(sum(e.count), 0), 'oldest', min(e.first_seen_at))
            FROM public.client_errors e WHERE e.last_seen_at > now() - interval '7 days' AND e.resolved_at IS NULL
        )
      ),

      -- Businesses keeping clients waiting, longest wait first.
      'slow', coalesce((
        SELECT jsonb_agg(to_jsonb(x) ORDER BY x.oldest)
          FROM (
            SELECT b.id, b.business_name AS name, b.slug, coalesce(m.name, nullif(trim(b.city), '')) AS city,
                   count(*) AS waiting, min(a.requested_at) AS oldest,
                   (SELECT round((percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM z.answered_at - z.requested_at)) / 60)::numeric)
                      FROM public.appointments z
                     WHERE z.business_id = b.id AND z.answered_at IS NOT NULL AND z.requested_at > now() - interval '30 days') AS median_min
              FROM bk a
              JOIN biz b ON b.id = a.business_id
              LEFT JOIN public.markets m ON m.code = b.market
             WHERE a.status = 'pending' AND a.appointment_date >= v_today AND a.requested_at IS NOT NULL
             GROUP BY b.id, b.business_name, b.slug, m.name, b.city
             ORDER BY min(a.requested_at)
             LIMIT 6
          ) x
      ), '[]'::jsonb),

      -- Where people search, against what is live there.
      'demand', coalesce((
        SELECT jsonb_agg(to_jsonb(x) ORDER BY x.searches DESC, x.name)
          FROM (
            SELECT mk.code, mk.name, mk.country,
                   count(sl.id) FILTER (WHERE sl.created_at >= v_from) AS searches,
                   count(sl.id) FILTER (WHERE sl.created_at < v_from) AS searches_prev,
                   count(sl.id) FILTER (WHERE sl.created_at >= v_from AND sl.matched = 0) AS empty,
                   (SELECT count(*) FROM biz b WHERE b.market = mk.code AND b.launched_at IS NOT NULL AND b.is_active) AS live
              FROM public.markets mk
              LEFT JOIN public.search_log sl ON sl.market = mk.code AND sl.created_at >= v_prev
             WHERE v_country IS NULL OR mk.country = v_country
             GROUP BY mk.code, mk.name, mk.country
            HAVING count(sl.id) > 0
                OR (SELECT count(*) FROM biz b WHERE b.market = mk.code AND b.launched_at IS NOT NULL AND b.is_active) > 0
             ORDER BY 4 DESC
             LIMIT 6
          ) x
      ), '[]'::jsonb),

      'platform', jsonb_build_object(
        'live', (SELECT count(*) FROM biz b WHERE b.launched_at IS NOT NULL AND b.is_active),
        'setup', (SELECT count(*) FROM biz b WHERE b.launched_at IS NULL),
        'paused', (SELECT count(*) FROM biz b WHERE b.launched_at IS NOT NULL AND NOT b.is_active),
        'went_live', (SELECT count(*) FROM biz b WHERE b.launched_at >= v_from),
        'went_live_prev', (SELECT count(*) FROM biz b WHERE b.launched_at >= v_prev AND b.launched_at < v_from),
        'people', (SELECT count(*) FROM public.users u WHERE u.created_at >= v_from AND u.deleted_at IS NULL),
        'people_prev', (SELECT count(*) FROM public.users u WHERE u.created_at >= v_prev AND u.created_at < v_from),
        'push_phones', (SELECT count(*) FROM public.push_tokens)
      )
    )
  );
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.admin_pulse(integer, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_pulse(integer, text) TO authenticated;

-- 2. The WhatsApp agent's inbox. p_view: '' (all), booked, failed, unanswered, owners, talk.
CREATE OR REPLACE FUNCTION public.admin_wa_inbox(p_search text DEFAULT NULL, p_view text DEFAULT NULL, p_limit integer DEFAULT 50, p_offset integer DEFAULT 0)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_q text := NULLIF(regexp_replace(coalesce(p_search, ''), '[^0-9A-Za-z ]', '', 'g'), '');
  v_view text := NULLIF(p_view, '');
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admins only' USING ERRCODE = '42501';
  END IF;
  IF v_view IS NOT NULL AND v_view NOT IN ('booked', 'failed', 'unanswered', 'owners', 'talk') THEN
    RAISE EXCEPTION 'Unknown view' USING ERRCODE = '22023';
  END IF;
  RETURN (
    WITH t AS (
      SELECT m.phone, max(m.created_at) AS last_at, min(m.created_at) AS first_at, count(*) AS messages,
             count(*) FILTER (WHERE m.direction = 'in') AS inbound,
             count(*) FILTER (WHERE m.kind IN ('failed', 'undelivered')) AS failed
        FROM public.wa_messages m
       GROUP BY m.phone),
    rows AS (
      SELECT t.*, c.profile_name, u.full_name AS linked_name,
             last.direction AS last_direction, last.kind AS last_kind, left(last.body, 160) AS last_body,
             (SELECT count(*) FROM public.appointments a WHERE a.source = 'whatsapp'
                 AND regexp_replace(coalesce(a.client_phone, ''), '\D', '', 'g') = t.phone) AS bookings,
             (SELECT a.status FROM public.appointments a WHERE a.source = 'whatsapp'
                 AND regexp_replace(coalesce(a.client_phone, ''), '\D', '', 'g') = t.phone
               ORDER BY a.created_at DESC LIMIT 1) AS last_booking_status
        FROM t
        CROSS JOIN LATERAL (SELECT x.direction, x.kind, x.body FROM public.wa_messages x WHERE x.phone = t.phone ORDER BY x.id DESC LIMIT 1) last
        LEFT JOIN public.wa_contacts c ON c.phone = t.phone
        LEFT JOIN public.users u ON u.id = c.user_id AND c.verified_at IS NOT NULL
       WHERE v_q IS NULL
          OR (regexp_replace(v_q, '\D', '', 'g') <> '' AND t.phone LIKE '%' || regexp_replace(v_q, '\D', '', 'g') || '%')
          OR c.profile_name ILIKE '%' || v_q || '%' OR u.full_name ILIKE '%' || v_q || '%'),
    -- What came of it, worst first: our last message did not arrive, they wrote and nobody answered,
    -- a booking, an owner on alerts, or talk that did not end in a booking.
    marked AS (
      SELECT r.*,
             CASE WHEN r.last_direction = 'out' AND r.last_kind IN ('failed', 'undelivered') THEN 'failed'
                  WHEN r.last_direction = 'in' AND r.last_at < now() - interval '5 minutes' THEN 'unanswered'
                  WHEN r.bookings > 0 THEN 'booked'
                  WHEN r.linked_name IS NOT NULL THEN 'owners'
                  ELSE 'talk' END AS outcome
        FROM rows r)
    SELECT jsonb_build_object(
      'total', (SELECT count(*) FROM marked WHERE v_view IS NULL OR outcome = v_view),
      'counts', jsonb_build_object(
          'all', (SELECT count(*) FROM marked),
          'booked', (SELECT count(*) FROM marked WHERE outcome = 'booked'),
          'failed', (SELECT count(*) FROM marked WHERE outcome = 'failed'),
          'unanswered', (SELECT count(*) FROM marked WHERE outcome = 'unanswered'),
          'owners', (SELECT count(*) FROM marked WHERE outcome = 'owners'),
          'talk', (SELECT count(*) FROM marked WHERE outcome = 'talk')),
      'numbers', jsonb_build_object(
          'people_7d', (SELECT count(DISTINCT m.phone) FROM public.wa_messages m WHERE m.direction = 'in' AND m.created_at > now() - interval '7 days'),
          'people_30d', (SELECT count(DISTINCT m.phone) FROM public.wa_messages m WHERE m.direction = 'in' AND m.created_at > now() - interval '30 days'),
          'booked_30d', (SELECT count(*) FROM public.appointments a WHERE a.source = 'whatsapp' AND a.created_at > now() - interval '30 days'),
          'booked_people_30d', (SELECT count(DISTINCT regexp_replace(coalesce(a.client_phone, ''), '\D', '', 'g')) FROM public.appointments a WHERE a.source = 'whatsapp' AND a.created_at > now() - interval '30 days'),
          'failed_7d', (SELECT count(*) FROM public.wa_messages m WHERE m.kind IN ('failed', 'undelivered') AND m.created_at > now() - interval '7 days'),
          'calls_30d', (SELECT coalesce(sum(d.calls), 0) FROM public.wa_agent_days d WHERE d.day > (now() AT TIME ZONE 'UTC')::date - 30),
          'cost_30d', (SELECT coalesce(round(sum(d.cost_eur)::numeric, 2), 0) FROM public.wa_agent_days d WHERE d.day > (now() AT TIME ZONE 'UTC')::date - 30),
          'agent_on', (SELECT c.agent_on FROM public.wa_config c WHERE c.id = 1),
          'live', (SELECT c.live FROM public.wa_config c WHERE c.id = 1),
          'cap_eur', (SELECT c.agent_cap_eur FROM public.wa_config c WHERE c.id = 1),
          'today_eur', (SELECT coalesce(d.cost_eur, 0) FROM public.wa_agent_days d WHERE d.day = (now() AT TIME ZONE 'UTC')::date)),
      'rows', coalesce((SELECT jsonb_agg(to_jsonb(r) ORDER BY r.last_at DESC) FROM (
                 SELECT * FROM marked WHERE v_view IS NULL OR outcome = v_view
                  ORDER BY last_at DESC LIMIT least(greatest(coalesce(p_limit, 50), 1), 100) OFFSET greatest(coalesce(p_offset, 0), 0)) r), '[]'::jsonb)));
END;
$$;
REVOKE EXECUTE ON FUNCTION public.admin_wa_inbox(text, text, integer, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_wa_inbox(text, text, integer, integer) TO authenticated;

NOTIFY pgrst, 'reload schema';

COMMIT;
