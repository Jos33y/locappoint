-- admin1: the admin Overview, rebuilt (where-we-are 25 November, "Admin: how it is built"), and the
-- blocked-attempt log for the chat contact filter (decision of 25 November).
-- Every statement can be run again. No column is added to businesses or appointments.

-- 1. The blocked-attempt log. When someone presses Send while the chat warns about a number, an email,
--    a handle or a link, we keep that it happened: the booking, which side, which kind, when.
--    Never the text. At most once a minute per booking and side. Kept 12 months.
CREATE TABLE IF NOT EXISTS public.chat_contact_stops (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  appointment_id uuid NOT NULL REFERENCES public.appointments(id) ON DELETE CASCADE,
  side text NOT NULL CHECK (side IN ('client', 'business')),
  kind text NOT NULL CHECK (kind IN ('phone', 'email', 'handle', 'link')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS chat_contact_stops_when ON public.chat_contact_stops (created_at);
CREATE INDEX IF NOT EXISTS chat_contact_stops_booking ON public.chat_contact_stops (appointment_id, side, created_at);
ALTER TABLE public.chat_contact_stops ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.chat_contact_stops FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.chat_contact_stop_add(p_appointment uuid, p_side text, p_kind text)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  INSERT INTO public.chat_contact_stops (appointment_id, side, kind)
  SELECT p_appointment, p_side, p_kind
   WHERE p_appointment IS NOT NULL
     AND p_side IN ('client', 'business')
     AND p_kind IN ('phone', 'email', 'handle', 'link')
     AND NOT EXISTS (SELECT 1 FROM public.chat_contact_stops s
                      WHERE s.appointment_id = p_appointment AND s.side = p_side
                        AND s.created_at > now() - interval '1 minute');
$function$;
REVOKE EXECUTE ON FUNCTION public.chat_contact_stop_add(uuid, text, text) FROM PUBLIC, anon, authenticated;

-- Signed in: the side is whatever chat_side says; someone outside the booking writes nothing.
CREATE OR REPLACE FUNCTION public.chat_contact_stop(p_appointment uuid, p_kind text)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT public.chat_contact_stop_add(p_appointment, public.chat_side(p_appointment, auth.uid()), p_kind);
$function$;
REVOKE EXECUTE ON FUNCTION public.chat_contact_stop(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.chat_contact_stop(uuid, text) TO authenticated;

-- A guest from their booking link is always the client.
CREATE OR REPLACE FUNCTION public.chat_contact_stop_link(p_token text, p_kind text)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT public.chat_contact_stop_add(
    (SELECT l.appointment_id FROM public.booking_links l WHERE l.token = p_token AND length(p_token) >= 32),
    'client', p_kind);
$function$;
REVOKE EXECUTE ON FUNCTION public.chat_contact_stop_link(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.chat_contact_stop_link(text, text) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.chat_contact_stops_tidy()
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  DELETE FROM public.chat_contact_stops WHERE created_at < now() - interval '12 months';
$function$;
REVOKE EXECUTE ON FUNCTION public.chat_contact_stops_tidy() FROM PUBLIC, anon, authenticated;
SELECT cron.schedule('chat-contact-stops-tidy', '41 4 * * *', 'SELECT public.chat_contact_stops_tidy()');

-- 2. The Overview: one call, one period, one country, every figure beside the same period before.
--    p_days: 1, 7, 30 or 90. p_country: 'NG', 'PT' or null for both. The demo business is left out.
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
          SELECT jsonb_build_object('count', count(*), 'times', coalesce(sum(e.count), 0), 'oldest', min(e.first_seen_at))
            FROM public.client_errors e WHERE e.last_seen_at > now() - interval '7 days'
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
