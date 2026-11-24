-- call1a: a LocAppoint call room for online bookings (doc 37). The room is made in Cloudflare
-- RealtimeKit by the call Edge Function the first time someone joins, inside the window: from 10 min
-- before the start to 15 min after the end. The Cloudflare key never reaches the browser. Calls are
-- never recorded. Who may join: the client (signed in, or from the manage link) and, on the business
-- side, the owner and the team member doing the booking; 4 people at most.
-- Services keep the owner's own link when they already had one (services.call_via = 'link').
-- Needs fix0.sql. Safe to run again.

BEGIN;

DO $$
BEGIN
  IF to_regprocedure('public.client_fee_of(jsonb, numeric, numeric, numeric, numeric, text)') IS NULL
     OR position('''people''' IN pg_get_functiondef('public.booking_by_link(text)'::regprocedure)) = 0 THEN
    RAISE EXCEPTION 'Run fix0.sql first';
  END IF;
END
$$;

-- 1. How a service's online sessions happen. Only on the first run: services of businesses that
--    already gave clients their own link keep that link.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                  WHERE table_schema = 'public' AND table_name = 'services' AND column_name = 'call_via') THEN
    ALTER TABLE public.services ADD COLUMN call_via text NOT NULL DEFAULT 'room';
    ALTER TABLE public.services ADD CONSTRAINT services_call_via CHECK (call_via IN ('room', 'link'));
    UPDATE public.services s SET call_via = 'link'
      FROM public.businesses b
     WHERE b.id = s.business_id AND 'online' = ANY (s.modes) AND NULLIF(btrim(b.meeting_url), '') IS NOT NULL;
  END IF;
END
$$;

CREATE OR REPLACE FUNCTION public.call_room_of(a public.appointments)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT a.mode = 'online'
     AND coalesce((SELECT s.call_via FROM public.services s WHERE s.id = a.service_id), 'room') = 'room';
$function$;
REVOKE EXECUTE ON FUNCTION public.call_room_of(public.appointments) FROM PUBLIC, anon, authenticated;

-- 2. Rooms and the people given a way in. Only the call function writes or reads them.
CREATE TABLE IF NOT EXISTS public.call_rooms (
  appointment_id uuid PRIMARY KEY REFERENCES public.appointments(id) ON DELETE CASCADE,
  meeting_id text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.call_people (
  appointment_id uuid NOT NULL REFERENCES public.call_rooms(appointment_id) ON DELETE CASCADE,
  person text NOT NULL CHECK (person ~ '^(client|member:[0-9a-f-]{36})$'),
  way text NOT NULL CHECK (way IN ('video', 'audio')),
  participant_id text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (appointment_id, person, way)
);
ALTER TABLE public.call_rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.call_people ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.call_rooms FROM anon, authenticated;
REVOKE ALL ON public.call_people FROM anon, authenticated;

-- 3. Who is asking, and whether the room is open. A manage link speaks for the client; a signed-in
--    person is the client, the owner, or the team member doing the booking. Nobody else.
CREATE OR REPLACE FUNCTION public.call_entry(p_appointment uuid, p_token text, p_user uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  a public.appointments;
  b public.businesses;
  m public.business_members;
  v_person text;
  v_name text;
  v_other text;
  v_starts timestamptz;
  v_state text;
  v_meeting text;
BEGIN
  IF p_token IS NOT NULL THEN
    SELECT ap.* INTO a FROM public.booking_links l JOIN public.appointments ap ON ap.id = l.appointment_id
     WHERE l.token = p_token AND length(p_token) >= 32;
  ELSE
    SELECT ap.* INTO a FROM public.appointments ap WHERE ap.id = p_appointment;
  END IF;
  IF a.id IS NULL THEN
    RETURN jsonb_build_object('error', 'not_found');
  END IF;
  SELECT * INTO b FROM public.businesses WHERE id = a.business_id;

  IF p_token IS NULL AND p_user IS NOT NULL THEN
    SELECT * INTO m FROM public.business_members x
     WHERE x.business_id = a.business_id AND x.user_id = p_user AND x.status = 'active'
     ORDER BY (x.role = 'owner') DESC LIMIT 1;
  END IF;

  IF p_token IS NOT NULL OR (p_user IS NOT NULL AND a.client_id = p_user AND m.id IS NULL) THEN
    v_person := 'client';
    v_name := a.client_name;
    v_other := coalesce((SELECT s.display_name FROM public.business_members s WHERE s.id = a.staff_id), b.business_name);
  ELSIF m.id IS NOT NULL AND (m.role = 'owner' OR m.id = a.staff_id) THEN
    v_person := 'member:' || m.id;
    v_name := m.display_name;
    v_other := a.client_name;
  ELSE
    RETURN jsonb_build_object('error', 'not_yours');
  END IF;

  v_starts := (a.appointment_date + a.appointment_time) AT TIME ZONE b.timezone;
  v_state := CASE
    WHEN NOT public.call_room_of(a) THEN 'no_room'
    WHEN a.status <> 'confirmed' THEN 'not_confirmed'
    WHEN now() < v_starts - interval '10 minutes' THEN 'early'
    WHEN now() > v_starts + make_interval(mins => a.duration_minutes) + interval '15 minutes' THEN 'ended'
    ELSE 'open'
  END;
  SELECT r.meeting_id INTO v_meeting FROM public.call_rooms r WHERE r.appointment_id = a.id;

  RETURN jsonb_build_object(
    'appointment_id', a.id,
    'person', v_person,
    'role', CASE WHEN v_person = 'client' THEN 'client' ELSE 'member' END,
    'name', v_name,
    'other_name', v_other,
    'business_name', b.business_name,
    'service_name', coalesce((SELECT s.service_name FROM public.services s WHERE s.id = a.service_id), 'Booking'),
    'state', v_state,
    'opens_at', v_starts - interval '10 minutes',
    'starts_at', v_starts,
    'ends_at', v_starts + make_interval(mins => a.duration_minutes),
    'closes_at', v_starts + make_interval(mins => a.duration_minutes) + interval '15 minutes',
    'meeting_id', v_meeting,
    'people', (SELECT count(DISTINCT p.person) FROM public.call_people p WHERE p.appointment_id = a.id),
    'joined_before', EXISTS (SELECT 1 FROM public.call_people p WHERE p.appointment_id = a.id AND p.person = v_person)
  );
END;
$function$;

-- 4. Kept by the call function: the room (the first one wins a race), then each person's way in.
CREATE OR REPLACE FUNCTION public.call_room_save(p_appointment uuid, p_meeting text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
  INSERT INTO public.call_rooms (appointment_id, meeting_id) VALUES (p_appointment, p_meeting)
  ON CONFLICT (appointment_id) DO NOTHING;
  RETURN (SELECT r.meeting_id FROM public.call_rooms r WHERE r.appointment_id = p_appointment);
END;
$function$;

CREATE OR REPLACE FUNCTION public.call_person_save(p_appointment uuid, p_person text, p_way text, p_participant text)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  INSERT INTO public.call_people (appointment_id, person, way, participant_id)
  VALUES (p_appointment, p_person, p_way, p_participant)
  ON CONFLICT (appointment_id, person, way) DO UPDATE SET participant_id = EXCLUDED.participant_id;
$function$;

REVOKE EXECUTE ON FUNCTION public.call_entry(uuid, text, uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.call_room_save(uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.call_person_save(uuid, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.call_entry(uuid, text, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.call_room_save(uuid, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.call_person_save(uuid, text, text, text) TO service_role;

-- 5. Emails, the bell, WhatsApp and the manage page say whether it is a LocAppoint room; the owner's
--    own link is shown only when it is not.
CREATE OR REPLACE FUNCTION public.booking_notice_payload(a appointments)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT jsonb_build_object(
    'business_name', b.business_name,
    'slug', b.slug,
    'address', b.address,
    'city', b.city,
    'country', b.country,
    'timezone', b.timezone,
    'business_phone', b.phone,
    'business_whatsapp', b.whatsapp,
    'auto_confirm', b.auto_confirm,
    'cancel_cutoff_minutes', b.cancel_cutoff_minutes,
    'service_name', s.service_name || CASE WHEN a.people > 1 THEN ' for ' || a.people || ' people' ELSE '' END,
    'people', a.people,
    'staff_name', m.display_name,
    'date', a.appointment_date,
    'time', to_char(a.appointment_time, 'HH24:MI'),
    'duration_minutes', a.duration_minutes,
    'price', a.price,
    'status', a.status,
    'client_name', a.client_name,
    'client_phone', a.client_phone,
    'notes', a.notes,
    'cancelled_by', a.cancelled_by,
    'moved_from', to_char(a.rescheduled_from, 'YYYY-MM-DD"T"HH24:MI'),
    'has_account', a.client_id IS NOT NULL,
    'manage_token', (SELECT l.token FROM public.booking_links l WHERE l.appointment_id = a.id),
    'payment_status', a.payment_status,
    'total', a.total,
    'client_fee', a.client_fee,
    'currency', a.currency,
    'refund', (SELECT sum(f.amount) FROM public.payment_refunds f WHERE f.appointment_id = a.id AND f.status <> 'failed'),
    'mode', a.mode,
    'call_room', public.call_room_of(a),
    'meeting_url', CASE WHEN a.mode = 'online' AND NOT public.call_room_of(a) THEN coalesce(a.meeting_url, b.meeting_url) END,
    'client_zone', a.client_zone,
    'travel_fee', a.travel_fee,
    -- The address goes to the business only once it has confirmed the visit.
    'client_address', CASE WHEN a.mode = 'at_client' AND a.status IN ('confirmed', 'completed') THEN a.client_address END,
    'client_landmark', CASE WHEN a.mode = 'at_client' AND a.status IN ('confirmed', 'completed') THEN a.client_landmark END
  )
    FROM public.businesses b
    LEFT JOIN public.services s ON s.id = a.service_id
    LEFT JOIN public.business_members m ON m.id = a.staff_id
   WHERE b.id = a.business_id;
$function$;


CREATE OR REPLACE FUNCTION public.booking_by_link(p_token text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT jsonb_build_object(
    'id', a.id,
    'status', a.status,
    'appointment_date', a.appointment_date,
    'appointment_time', a.appointment_time,
    'duration_minutes', a.duration_minutes,
    'price', a.price,
    'notes', a.notes,
    'client_name', a.client_name,
    'client_email', a.client_email,
    'cancelled_by', a.cancelled_by,
    'rescheduled_from', a.rescheduled_from,
    'service_id', a.service_id,
    'has_account', a.client_id IS NOT NULL,
    'mode', a.mode,
    'people', a.people,
    'call_room', public.call_room_of(a),
    'meeting_url', CASE WHEN a.mode = 'online' AND a.status = 'confirmed' AND NOT public.call_room_of(a) THEN coalesce(a.meeting_url, b.meeting_url) END,
    'client_address', a.client_address,
    'client_landmark', a.client_landmark,
    'client_zone', a.client_zone,
    'travel_fee', a.travel_fee,
    'payment_status', a.payment_status,
    'total', a.total,
    'client_fee', a.client_fee,
    'currency', a.currency,
    'refund', (SELECT sum(f.amount) FROM public.payment_refunds f WHERE f.appointment_id = a.id AND f.status <> 'failed'),
    'policy', (SELECT jsonb_build_object('free_hours', r.free_cancel_hours, 'keep_pct', r.late_cancel_fee_max_pct)
                 FROM public.market_rules r WHERE r.market = b.market),
    'services', jsonb_build_object('id', s.id, 'service_name', s.service_name, 'duration_minutes', s.duration_minutes, 'price', s.price,
                                   'max_people', s.max_people, 'price_per', s.price_per, 'extra_person_minutes', s.extra_person_minutes),
    'businesses', jsonb_build_object(
      'id', b.id, 'business_name', b.business_name, 'slug', b.slug, 'address', b.address, 'city', b.city,
      'country', b.country, 'phone', b.phone, 'whatsapp', b.whatsapp, 'timezone', b.timezone,
      'banner_url', b.banner_url, 'logo_url', b.logo_url, 'category', b.category, 'category_detail', b.category_detail,
      'auto_confirm', b.auto_confirm, 'cancel_cutoff_minutes', b.cancel_cutoff_minutes)
  )
    FROM public.booking_links l
    JOIN public.appointments a ON a.id = l.appointment_id
    JOIN public.businesses b ON b.id = a.business_id
    LEFT JOIN public.services s ON s.id = a.service_id
   WHERE l.token = p_token AND length(p_token) >= 32;
$function$;


CREATE OR REPLACE FUNCTION public.wa_client_view(p_appointment uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT jsonb_build_object(
    'id', a.id, 'status', a.status, 'payment_status', a.payment_status, 'hold_until', a.hold_until,
    'price', a.price, 'total', a.total, 'client_fee', a.client_fee, 'travel_fee', a.travel_fee, 'currency', coalesce(a.currency, b.currency),
    'business_id', b.id, 'business_name', b.business_name, 'slug', b.slug,
    'address', CASE WHEN a.mode = 'at_client' THEN a.client_address ELSE b.address END,
    'city', CASE WHEN a.mode = 'at_client' THEN a.client_zone ELSE b.city END,
    'landmark', CASE WHEN a.mode = 'at_client' THEN a.client_landmark END,
    'service_id', a.service_id, 'service_name', coalesce(s.service_name, 'Booking'), 'date', a.appointment_date, 'time', to_char(a.appointment_time, 'HH24:MI'),
    'minutes', a.duration_minutes, 'staff_name', m.display_name, 'mode', a.mode, 'people', a.people,
    'timezone', b.timezone, 'cancel_cutoff_minutes', b.cancel_cutoff_minutes,
    'call_room', public.call_room_of(a),
    'meeting_url', CASE WHEN a.mode = 'online' AND a.status = 'confirmed' AND NOT public.call_room_of(a) THEN coalesce(a.meeting_url, b.meeting_url) END,
    'manage_token', (SELECT l.token FROM public.booking_links l WHERE l.appointment_id = a.id))
    FROM public.appointments a
    JOIN public.businesses b ON b.id = a.business_id
    LEFT JOIN public.services s ON s.id = a.service_id
    LEFT JOIN public.business_members m ON m.id = a.staff_id
   WHERE a.id = p_appointment
$function$;

-- 6. Rooms are tidied with everything else.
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
