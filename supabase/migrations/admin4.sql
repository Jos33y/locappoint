-- admin4: Calls and chat for staff. Counts only: no message, no name of a client, nothing said.
--
-- Calls: the bookings held in a Locappoint call room, by when they were booked to start.
-- - Held: the client and someone from the business were both in the room.
-- - Video: at least one of them came in with video.
-- - Free first calls: held on a free first-call service, and how many of those clients then booked
--   something paid at the same business.
-- - Did not connect, once the time was over: the client waited and the business never came, the
--   business waited and the client never came, or nobody came.
-- Chat: chats with a message in the period, messages from each side, how many clients the business
-- answered and how fast (the median), services suggested, sends held back for contact details, chats
-- shared with us in a report and how often staff read one.
-- Each figure has the same period before it; the businesses with the most activity are listed with
-- theirs. Needs call1a.sql, call1b2.sql, call1c.sql, chat1a.sql, chat1b.sql, chat2c.sql and admin1.sql.
-- Safe to run again.

BEGIN;

CREATE INDEX IF NOT EXISTS booking_messages_when ON public.booking_messages (created_at);
CREATE INDEX IF NOT EXISTS call_people_room ON public.call_people (appointment_id);

-- p_days: 1, 7, 30 or 90. p_country: 'NG', 'PT' or null for both. The demo business is left out.
CREATE OR REPLACE FUNCTION public.admin_calls_chat(p_days integer DEFAULT 30, p_country text DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_days integer := CASE WHEN p_days IN (1, 7, 30, 90) THEN p_days ELSE 30 END;
  v_country text := CASE WHEN p_country IN ('NG', 'PT') THEN p_country END;
  v_to timestamptz := now();
  v_from timestamptz;
  v_prev timestamptz;
  v_step interval;
  v_steps integer;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admins only' USING ERRCODE = '42501';
  END IF;
  v_from := v_to - make_interval(days => v_days);
  v_prev := v_from - make_interval(days => v_days);
  v_step := CASE WHEN v_days = 1 THEN interval '1 hour' ELSE interval '1 day' END;
  v_steps := CASE WHEN v_days = 1 THEN 24 ELSE v_days END;

  RETURN (
    WITH biz AS (
      SELECT b.id, b.business_name, b.city, b.timezone FROM public.businesses b
       WHERE NOT coalesce(b.is_demo, false) AND (v_country IS NULL OR b.country = v_country)
    ),
    -- Every call-room booking in the two periods, with who came in.
    rooms AS (
      SELECT a.id, a.business_id, a.client_id, a.status, a.created_at,
             regexp_replace(coalesce(a.client_phone, ''), '\D', '', 'g') AS phone,
             ((a.appointment_date + a.appointment_time) AT TIME ZONE coalesce(b.timezone, 'Europe/Lisbon')) AS starts_at,
             ((a.appointment_date + a.appointment_time) AT TIME ZONE coalesce(b.timezone, 'Europe/Lisbon')) + make_interval(mins => coalesce(a.duration_minutes, 30)) AS ends_at,
             coalesce(public.service_is_free_call(s), false) AS free,
             coalesce(j.client_in, false) AS client_in,
             coalesce(j.team_in, false) AS team_in,
             coalesce(j.video, false) AS video
        FROM public.appointments a
        JOIN biz b ON b.id = a.business_id
        LEFT JOIN public.services s ON s.id = a.service_id
        LEFT JOIN LATERAL (
          SELECT bool_or(cp.person = 'client') AS client_in, bool_or(cp.person LIKE 'member:%') AS team_in, bool_or(cp.way = 'video') AS video
            FROM public.call_people cp WHERE cp.appointment_id = a.id) j ON true
       WHERE a.mode = 'online' AND coalesce(s.call_via, 'room') = 'room'
         AND ((a.appointment_date + a.appointment_time) AT TIME ZONE coalesce(b.timezone, 'Europe/Lisbon')) >= v_prev
         AND ((a.appointment_date + a.appointment_time) AT TIME ZONE coalesce(b.timezone, 'Europe/Lisbon')) < v_to),
    calls AS (
      SELECT r.*, r.starts_at >= v_from AS cur,
             (r.client_in AND r.team_in) AS held,
             (r.status <> 'cancelled' AND r.ends_at < v_to AND r.client_in AND NOT r.team_in) AS client_waited,
             (r.status <> 'cancelled' AND r.ends_at < v_to AND r.team_in AND NOT r.client_in) AS team_waited,
             (r.status <> 'cancelled' AND r.ends_at < v_to AND NOT r.client_in AND NOT r.team_in) AS nobody,
             -- A free first call that led to something paid at the same business, booked after it.
             (r.free AND r.client_in AND r.team_in AND EXISTS (
                SELECT 1 FROM public.appointments x
                  LEFT JOIN public.services xs ON xs.id = x.service_id
                 WHERE x.business_id = r.business_id AND x.id <> r.id AND x.created_at > r.starts_at
                   AND x.status <> 'cancelled' AND NOT coalesce(public.service_is_free_call(xs), false)
                   AND ((r.client_id IS NOT NULL AND x.client_id = r.client_id)
                        OR (length(r.phone) >= 9 AND right(regexp_replace(coalesce(x.client_phone, ''), '\D', '', 'g'), 9) = right(r.phone, 9))))) AS free_booked
        FROM rooms r),
    -- Chat: written messages and suggested services, never their words.
    msgs AS (
      SELECT m.appointment_id, m.side, m.kind, m.created_at, a.business_id, m.created_at >= v_from AS cur
        FROM public.booking_messages m
        JOIN public.appointments a ON a.id = m.appointment_id
        JOIN biz b ON b.id = a.business_id
       WHERE m.created_at >= v_prev AND m.kind IN ('text', 'offer')),
    -- Each chat the client opened in the period, and when the business first answered.
    asks AS (
      SELECT c.appointment_id, c.business_id, c.first_ask, c.first_ask >= v_from AS cur,
             (SELECT min(r.created_at) FROM public.booking_messages r
               WHERE r.appointment_id = c.appointment_id AND r.side = 'business' AND r.kind IN ('text', 'offer') AND r.created_at > c.first_ask) AS answered_at
        FROM (SELECT m.appointment_id, m.business_id, min(m.created_at) AS first_ask
                FROM msgs m WHERE m.side = 'client' AND m.kind = 'text'
               GROUP BY m.appointment_id, m.business_id) c),
    stops AS (
      SELECT s.appointment_id, s.side, s.kind, a.business_id, s.created_at >= v_from AS cur
        FROM public.chat_contact_stops s
        JOIN public.appointments a ON a.id = s.appointment_id
        JOIN biz b ON b.id = a.business_id
       WHERE s.created_at >= v_prev),
    steps AS (
      SELECT i, v_from + (i * v_step) AS t0 FROM generate_series(0, v_steps - 1) i)
    SELECT jsonb_build_object(
      'days', v_days,
      'country', v_country,
      'updated_at', v_to,
      'calls', jsonb_build_object(
        'held', (SELECT count(*) FROM calls WHERE cur AND held),
        'held_prev', (SELECT count(*) FROM calls WHERE NOT cur AND held),
        'video', (SELECT count(*) FROM calls WHERE cur AND held AND video),
        'free', (SELECT count(*) FROM calls WHERE cur AND held AND free),
        'free_prev', (SELECT count(*) FROM calls WHERE NOT cur AND held AND free),
        'free_booked', (SELECT count(*) FROM calls WHERE cur AND free_booked),
        'client_waited', (SELECT count(*) FROM calls WHERE cur AND client_waited),
        'team_waited', (SELECT count(*) FROM calls WHERE cur AND team_waited),
        'nobody', (SELECT count(*) FROM calls WHERE cur AND nobody),
        'missed_prev', (SELECT count(*) FROM calls WHERE NOT cur AND (client_waited OR team_waited OR nobody)),
        'booked', (SELECT count(*) FROM calls WHERE cur AND status <> 'cancelled'),
        'guests', (SELECT count(*) FROM public.call_guests g JOIN calls c ON c.id = g.appointment_id WHERE c.cur AND g.removed_at IS NULL),
        'series', (SELECT jsonb_agg(jsonb_build_object(
                     'at', s.t0,
                     'cur', (SELECT count(*) FROM calls c WHERE c.held AND c.starts_at >= s.t0 AND c.starts_at < s.t0 + v_step),
                     'prev', (SELECT count(*) FROM calls c WHERE c.held AND c.starts_at >= s.t0 - make_interval(days => v_days)
                                                            AND c.starts_at < s.t0 - make_interval(days => v_days) + v_step)) ORDER BY s.i)
                     FROM steps s)),
      'chat', jsonb_build_object(
        'chats', (SELECT count(DISTINCT appointment_id) FROM msgs WHERE cur AND kind = 'text'),
        'chats_prev', (SELECT count(DISTINCT appointment_id) FROM msgs WHERE NOT cur AND kind = 'text'),
        'from_client', (SELECT count(*) FROM msgs WHERE cur AND kind = 'text' AND side = 'client'),
        'from_business', (SELECT count(*) FROM msgs WHERE cur AND kind = 'text' AND side = 'business'),
        'offers', (SELECT count(*) FROM msgs WHERE cur AND kind = 'offer'),
        'asked', (SELECT count(*) FROM asks WHERE cur),
        'answered', (SELECT count(*) FROM asks WHERE cur AND answered_at IS NOT NULL),
        'answered_prev', (SELECT count(*) FROM asks WHERE NOT cur AND answered_at IS NOT NULL),
        'asked_prev', (SELECT count(*) FROM asks WHERE NOT cur),
        'median_min', (SELECT round((percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM answered_at - first_ask) / 60))::numeric)
                         FROM asks WHERE cur AND answered_at IS NOT NULL),
        'median_prev', (SELECT round((percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM answered_at - first_ask) / 60))::numeric)
                         FROM asks WHERE NOT cur AND answered_at IS NOT NULL),
        'stops', (SELECT count(*) FROM stops WHERE cur),
        'stops_prev', (SELECT count(*) FROM stops WHERE NOT cur),
        'stops_by_kind', jsonb_build_object(
            'phone', (SELECT count(*) FROM stops WHERE cur AND kind = 'phone'),
            'email', (SELECT count(*) FROM stops WHERE cur AND kind = 'email'),
            'handle', (SELECT count(*) FROM stops WHERE cur AND kind = 'handle'),
            'link', (SELECT count(*) FROM stops WHERE cur AND kind = 'link')),
        'stops_by_side', jsonb_build_object(
            'client', (SELECT count(*) FROM stops WHERE cur AND side = 'client'),
            'business', (SELECT count(*) FROM stops WHERE cur AND side = 'business')),
        'shared', (SELECT count(*) FROM public.support_tickets t WHERE t.chat_shared_at >= v_from),
        'reads', (SELECT count(*) FROM public.chat_access_log l WHERE l.read_at >= v_from)),
      'businesses', coalesce((
        SELECT jsonb_agg(to_jsonb(y) ORDER BY y.activity DESC, y.name) FROM (SELECT x.* FROM (
          SELECT b.id, b.business_name AS name, b.city,
                 (SELECT count(*) FROM calls c WHERE c.business_id = b.id AND c.cur AND c.held) AS calls,
                 (SELECT count(*) FROM calls c WHERE c.business_id = b.id AND c.cur AND (c.client_waited OR c.nobody)) AS missed,
                 (SELECT count(*) FROM calls c WHERE c.business_id = b.id AND c.cur AND c.client_waited) AS client_waited,
                 (SELECT count(DISTINCT m.appointment_id) FROM msgs m WHERE m.business_id = b.id AND m.cur AND m.kind = 'text') AS chats,
                 (SELECT count(*) FROM asks k WHERE k.business_id = b.id AND k.cur) AS asked,
                 (SELECT count(*) FROM asks k WHERE k.business_id = b.id AND k.cur AND k.answered_at IS NOT NULL) AS answered,
                 (SELECT round((percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM k.answered_at - k.first_ask) / 60))::numeric)
                    FROM asks k WHERE k.business_id = b.id AND k.cur AND k.answered_at IS NOT NULL) AS median_min,
                 (SELECT count(*) FROM stops s WHERE s.business_id = b.id AND s.cur) AS stops,
                 (SELECT count(*) FROM calls c WHERE c.business_id = b.id AND c.cur AND c.held)
                 + (SELECT count(*) FROM calls c WHERE c.business_id = b.id AND c.cur AND (c.client_waited OR c.nobody))
                 + (SELECT count(DISTINCT m.appointment_id) FROM msgs m WHERE m.business_id = b.id AND m.cur AND m.kind = 'text')
                 + (SELECT count(*) FROM stops s WHERE s.business_id = b.id AND s.cur) AS activity
            FROM biz b) x
         WHERE x.activity > 0
         ORDER BY x.activity DESC, x.name
         LIMIT 25) y), '[]'::jsonb)
    ));
END;
$$;
REVOKE EXECUTE ON FUNCTION public.admin_calls_chat(integer, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_calls_chat(integer, text) TO authenticated;

NOTIFY pgrst, 'reload schema';

COMMIT;
