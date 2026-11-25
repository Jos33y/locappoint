-- chat1a: the booking chat (doc 37). Opens when the booking is confirmed, closes 24 hours after the
-- booked end; after that, a support ticket. Only the booking's client and, on the business side, the
-- owner and the team member doing the booking can read it: database rules, not the screen. Messages
-- are written only through chat_send, which checks who and when. Deleted 90 days after it closes.
-- Live for both sides through Realtime, which sends each person only the rows they may read.
-- Needs call1c.sql. Safe to run again.

BEGIN;

DO $$
BEGIN
  IF to_regclass('public.call_guests') IS NULL THEN
    RAISE EXCEPTION 'Run call1c.sql first';
  END IF;
END
$$;

-- 1. Messages, and how far each person has read.
CREATE TABLE IF NOT EXISTS public.booking_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  appointment_id uuid NOT NULL REFERENCES public.appointments(id) ON DELETE CASCADE,
  side text NOT NULL CHECK (side IN ('client', 'business')),
  sender_user uuid REFERENCES public.users(id) ON DELETE SET NULL,
  sender_name text,
  kind text NOT NULL DEFAULT 'text' CHECK (kind IN ('text')),
  body text NOT NULL CHECK (length(btrim(body)) BETWEEN 1 AND 2000),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS booking_messages_thread ON public.booking_messages (appointment_id, created_at);

CREATE TABLE IF NOT EXISTS public.chat_reads (
  appointment_id uuid NOT NULL REFERENCES public.appointments(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  read_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (appointment_id, user_id)
);

-- 2. Which side of a booking a person is on, if any. The owner, or the team member doing it, is the
--    business; the booking's own client is the client. Nobody else.
CREATE OR REPLACE FUNCTION public.chat_side(p_appointment uuid, p_user uuid)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT CASE
    WHEN EXISTS (SELECT 1 FROM public.business_members x
                  WHERE x.business_id = a.business_id AND x.user_id = p_user AND x.status = 'active'
                    AND (x.role = 'owner' OR x.id = a.staff_id)) THEN 'business'
    WHEN a.client_id = p_user THEN 'client'
  END
  FROM public.appointments a
  WHERE a.id = p_appointment AND p_user IS NOT NULL;
$function$;

-- Open from the confirmation to 24 hours after the booked end. A cancelled or pending booking has none.
CREATE OR REPLACE FUNCTION public.chat_closes_at(p_appointment uuid)
 RETURNS timestamptz
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT (a.appointment_date + a.appointment_time) AT TIME ZONE b.timezone + make_interval(mins => a.duration_minutes) + interval '24 hours'
  FROM public.appointments a JOIN public.businesses b ON b.id = a.business_id
  WHERE a.id = p_appointment;
$function$;

ALTER TABLE public.booking_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_reads ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.booking_messages FROM anon, authenticated;
REVOKE ALL ON public.chat_reads FROM anon, authenticated;
GRANT SELECT ON public.booking_messages TO authenticated;

DROP POLICY IF EXISTS booking_messages_read ON public.booking_messages;
CREATE POLICY booking_messages_read ON public.booking_messages
  FOR SELECT TO authenticated
  USING (public.chat_side(appointment_id, auth.uid()) IS NOT NULL);

-- 3. The chat's header: whose it is, the booking, whether it is open, and what is unread.
CREATE OR REPLACE FUNCTION public.chat_info(p_appointment uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_side text := public.chat_side(p_appointment, auth.uid());
  a public.appointments;
  b public.businesses;
  v_staff text;
  v_closes timestamptz;
  v_read timestamptz;
BEGIN
  IF v_side IS NULL THEN RETURN jsonb_build_object('error', 'not_yours'); END IF;
  SELECT * INTO a FROM public.appointments WHERE id = p_appointment;
  SELECT * INTO b FROM public.businesses WHERE id = a.business_id;
  SELECT display_name INTO v_staff FROM public.business_members WHERE id = a.staff_id;
  v_closes := public.chat_closes_at(a.id);
  SELECT read_at INTO v_read FROM public.chat_reads WHERE appointment_id = a.id AND user_id = auth.uid();
  RETURN jsonb_build_object(
    'appointment_id', a.id,
    'side', v_side,
    'open', a.status IN ('confirmed', 'completed', 'no_show') AND now() < v_closes,
    'state', CASE WHEN a.status IN ('pending') THEN 'not_confirmed'
                  WHEN a.status = 'cancelled' THEN 'cancelled'
                  WHEN now() >= v_closes THEN 'closed' ELSE 'open' END,
    'closes_at', v_closes,
    'status', a.status,
    'client_name', a.client_name,
    'staff_name', v_staff,
    'business_name', b.business_name,
    'business_slug', b.slug,
    'logo_url', b.logo_url,
    'timezone', b.timezone,
    'service_name', coalesce((SELECT s.service_name FROM public.services s WHERE s.id = a.service_id), 'Booking'),
    'date', a.appointment_date,
    'time', to_char(a.appointment_time, 'HH24:MI'),
    'minutes', a.duration_minutes,
    'mode', a.mode,
    'people', a.people,
    'call_room', public.call_room_of(a),
    'call_ways', coalesce((SELECT to_jsonb(s.call_ways) FROM public.services s WHERE s.id = a.service_id), '["video", "audio"]'::jsonb),
    'unread', (SELECT count(*) FROM public.booking_messages m
                WHERE m.appointment_id = a.id AND m.side <> v_side AND m.created_at > coalesce(v_read, '-infinity'::timestamptz))
  );
END;
$function$;

-- 4. Sending. Who and when are checked here; the name shown is the sender's at the time.
CREATE OR REPLACE FUNCTION public.chat_send(p_appointment uuid, p_body text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_side text := public.chat_side(p_appointment, auth.uid());
  a public.appointments;
  v_name text;
  v_body text := btrim(coalesce(p_body, ''));
  m public.booking_messages;
BEGIN
  IF v_side IS NULL THEN RAISE EXCEPTION 'This chat belongs to another booking' USING ERRCODE = 'P0001'; END IF;
  SELECT * INTO a FROM public.appointments WHERE id = p_appointment;
  IF a.status NOT IN ('confirmed', 'completed', 'no_show') OR now() >= public.chat_closes_at(a.id) THEN
    RAISE EXCEPTION 'This chat is closed. Write to us from the booking instead.' USING ERRCODE = 'P0001';
  END IF;
  IF length(v_body) = 0 THEN RAISE EXCEPTION 'Write a message first' USING ERRCODE = 'P0001'; END IF;
  IF length(v_body) > 2000 THEN RAISE EXCEPTION 'Keep it under 2000 characters' USING ERRCODE = 'P0001'; END IF;
  -- Thirty messages a minute is far more than a person types; it stops a stuck loop or abuse.
  IF (SELECT count(*) FROM public.booking_messages x WHERE x.sender_user = auth.uid() AND x.created_at > now() - interval '1 minute') >= 30 THEN
    RAISE EXCEPTION 'Slow down a little, then try again' USING ERRCODE = 'P0001';
  END IF;
  v_name := CASE WHEN v_side = 'client' THEN a.client_name
                 ELSE coalesce((SELECT x.display_name FROM public.business_members x
                                 WHERE x.business_id = a.business_id AND x.user_id = auth.uid() AND x.status = 'active'
                                 ORDER BY (x.role = 'owner') DESC LIMIT 1), 'The business') END;
  INSERT INTO public.booking_messages (appointment_id, side, sender_user, sender_name, body)
  VALUES (a.id, v_side, auth.uid(), v_name, v_body)
  RETURNING * INTO m;
  INSERT INTO public.chat_reads (appointment_id, user_id, read_at) VALUES (a.id, auth.uid(), m.created_at)
  ON CONFLICT (appointment_id, user_id) DO UPDATE SET read_at = excluded.read_at;
  RETURN to_jsonb(m);
END;
$function$;

CREATE OR REPLACE FUNCTION public.chat_read(p_appointment uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
  IF public.chat_side(p_appointment, auth.uid()) IS NULL THEN RETURN; END IF;
  INSERT INTO public.chat_reads (appointment_id, user_id, read_at) VALUES (p_appointment, auth.uid(), now())
  ON CONFLICT (appointment_id, user_id) DO UPDATE SET read_at = excluded.read_at;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.chat_side(uuid, uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.chat_closes_at(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.chat_info(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.chat_send(uuid, text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.chat_read(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.chat_side(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.chat_closes_at(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.chat_info(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.chat_send(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.chat_read(uuid) TO authenticated;

-- 5. Live: Realtime sends each person only the messages the policy above lets them read.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime')
     AND NOT EXISTS (SELECT 1 FROM pg_publication_tables
                      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'booking_messages') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.booking_messages;
  END IF;
END
$$;

-- 6. Tidying, as call1c, now also the chats.
CREATE OR REPLACE FUNCTION public.trim_old_data()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
  DELETE FROM public.rate_hits WHERE window_start < now() - interval '2 days';
  DELETE FROM public.client_errors WHERE last_seen_at < now() - interval '60 days';
  DELETE FROM public.analytics_events WHERE created_at < now() - interval '13 months';
  DELETE FROM public.analytics_sessions WHERE created_at < now() - interval '13 months';
  UPDATE public.notification_queue
     SET payload = '{}'::jsonb, recipient_email = NULL, last_error = NULL
   WHERE status NOT IN ('pending', 'sending')
     AND created_at < now() - interval '90 days'
     AND (payload <> '{}'::jsonb OR recipient_email IS NOT NULL);
  -- Call rooms keep only ids, never what was said; gone after 90 days like the rest.
  DELETE FROM public.call_rooms WHERE created_at < now() - interval '90 days';
  -- call1c: guests' emails and links, 90 days after they were invited.
  DELETE FROM public.call_guests WHERE created_at < now() - interval '90 days';
  -- chat1a: a booking's chat goes 90 days after it closed (24 hours after the booked end).
  DELETE FROM public.booking_messages m
   USING public.appointments a, public.businesses b
   WHERE a.id = m.appointment_id AND b.id = a.business_id
     AND (a.appointment_date + a.appointment_time) AT TIME ZONE b.timezone
         + make_interval(mins => a.duration_minutes) + interval '24 hours' + interval '90 days' < now();
  DELETE FROM public.chat_reads r WHERE NOT EXISTS (SELECT 1 FROM public.booking_messages m WHERE m.appointment_id = r.appointment_id);
  -- The periods the Privacy Policy promises.
  DELETE FROM public.contact_messages WHERE created_at < now() - interval '24 months';
  DELETE FROM public.partnership_requests WHERE created_at < now() - interval '24 months';
  DELETE FROM public.waitlist w
   WHERE w.created_at < now() - interval '24 months'
     AND NOT EXISTS (SELECT 1 FROM public.users u WHERE lower(u.email) = lower(w.email));
END;
$function$;

NOTIFY pgrst, 'reload schema';

COMMIT;
