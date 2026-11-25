-- contact2c: free first calls are capped, at 15 minutes for now, and each client gets one free first
-- booking per business (doc 41, section 0). Every statement can be run again. 

-- 1. The cap, in one place: change the number here to give free calls more time later.
CREATE OR REPLACE FUNCTION public.free_call_minutes()
 RETURNS integer
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  SELECT 15;
$function$;
GRANT EXECUTE ON FUNCTION public.free_call_minutes() TO anon, authenticated;

-- A free call: the service offered first, at no charge, that can happen online.
CREATE OR REPLACE FUNCTION public.service_is_free_call(s public.services)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  SELECT coalesce(s.is_first, false) AND coalesce(s.price, 0) = 0 AND 'online' = ANY (coalesce(s.modes, '{}'::text[]));
$function$;

-- 2. A free call service is never longer than the cap, however it is saved (the page says so first).
CREATE OR REPLACE FUNCTION public.services_free_call_cap()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
BEGIN
  IF public.service_is_free_call(NEW) AND NEW.duration_minutes > public.free_call_minutes() THEN
    NEW.duration_minutes := public.free_call_minutes();
  END IF;
  RETURN NEW;
END;
$function$;
DROP TRIGGER IF EXISTS services_free_call_cap ON public.services;
CREATE TRIGGER services_free_call_cap BEFORE INSERT OR UPDATE ON public.services
  FOR EACH ROW EXECUTE FUNCTION public.services_free_call_cap();

-- Free calls set up longer before this: brought to the cap. Bookings already made keep their length,
-- but their call ends at the cap (call_entry below).
UPDATE public.services s SET duration_minutes = public.free_call_minutes()
 WHERE public.service_is_free_call(s) AND s.duration_minutes > public.free_call_minutes();

-- 3. One free first booking per client per business, online or in person, however it is booked (page,
--    app, WhatsApp). A booking the business makes itself is its own choice. A cancelled one does not count.
CREATE OR REPLACE FUNCTION public.appointments_one_free_first()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_phone text := right(regexp_replace(coalesce(NEW.client_phone, ''), '\D', '', 'g'), 9);
  v_email text := lower(nullif(trim(NEW.client_email), ''));
  v_name text;
BEGIN
  IF NEW.source IS NOT DISTINCT FROM 'manual' THEN RETURN NEW; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.services s WHERE s.id = NEW.service_id AND s.is_first AND coalesce(s.price, 0) = 0) THEN
    RETURN NEW;
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.appointments x
      JOIN public.services s ON s.id = x.service_id AND s.is_first AND coalesce(s.price, 0) = 0
     WHERE x.business_id = NEW.business_id AND x.id <> NEW.id
       AND x.status IN ('pending', 'confirmed', 'completed', 'no_show')
       -- The same person by any of what they gave: their account, their phone or their email.
       AND ((NEW.client_id IS NOT NULL AND x.client_id = NEW.client_id)
         OR (length(v_phone) >= 6 AND right(regexp_replace(coalesce(x.client_phone, ''), '\D', '', 'g'), 9) = v_phone)
         OR (v_email IS NOT NULL AND lower(trim(x.client_email)) = v_email))
  ) THEN
    SELECT business_name INTO v_name FROM public.businesses WHERE id = NEW.business_id;
    RAISE EXCEPTION 'You have already booked a free first call with %. Pick one of their other services.', coalesce(v_name, 'this business')
      USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$function$;
DROP TRIGGER IF EXISTS appointments_one_free_first ON public.appointments;
CREATE TRIGGER appointments_one_free_first BEFORE INSERT ON public.appointments
  FOR EACH ROW EXECUTE FUNCTION public.appointments_one_free_first();
REVOKE EXECUTE ON FUNCTION public.appointments_one_free_first() FROM PUBLIC, anon, authenticated;

-- 4. Who may join a call and until when: as call1c, with the free call ending at the cap.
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
  g public.call_guests;
  v_person text;
  v_name text;
  v_other text;
  v_starts timestamptz;
  v_state text;
  v_meeting text;
  v_free boolean;
  v_ends timestamptz;
  v_closes timestamptz;
BEGIN
  IF p_token IS NOT NULL THEN
    SELECT ap.* INTO a FROM public.booking_links l JOIN public.appointments ap ON ap.id = l.appointment_id
     WHERE l.token = p_token AND length(p_token) >= 32;
    -- call1c: not a manage link, so perhaps a guest's own link to the call.
    IF a.id IS NULL THEN
      SELECT x.* INTO g FROM public.call_guests x WHERE x.token = p_token AND x.removed_at IS NULL AND length(p_token) >= 32;
      IF g.id IS NOT NULL THEN
        SELECT ap.* INTO a FROM public.appointments ap WHERE ap.id = g.appointment_id;
      END IF;
    END IF;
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

  IF g.id IS NOT NULL THEN
    v_person := 'guest:' || g.id;
    v_name := split_part(g.email, '@', 1);
    v_other := a.client_name || ' and ' || coalesce((SELECT s.display_name FROM public.business_members s WHERE s.id = a.staff_id), b.business_name);
  ELSIF p_token IS NOT NULL OR (p_user IS NOT NULL AND a.client_id = p_user AND m.id IS NULL) THEN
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
  -- contact2c: a free first call lasts up to free_call_minutes() and ends there, with no grace after;
  -- every other call keeps its booked length and 15 minutes after.
  v_free := coalesce((SELECT public.service_is_free_call(s) FROM public.services s WHERE s.id = a.service_id), false);
  v_ends := v_starts + make_interval(mins => CASE WHEN v_free THEN least(a.duration_minutes, public.free_call_minutes()) ELSE a.duration_minutes END);
  v_closes := CASE WHEN v_free THEN v_ends ELSE v_ends + interval '15 minutes' END;
  v_state := CASE
    WHEN NOT public.call_room_of(a) THEN 'no_room'
    WHEN a.status <> 'confirmed' THEN 'not_confirmed'
    WHEN now() < v_starts - interval '10 minutes' THEN 'early'
    WHEN now() > v_closes THEN 'ended'
    ELSE 'open'
  END;
  SELECT r.meeting_id INTO v_meeting FROM public.call_rooms r WHERE r.appointment_id = a.id;

  RETURN jsonb_build_object(
    'appointment_id', a.id,
    'person', v_person,
    'role', CASE WHEN v_person = 'client' THEN 'client' WHEN g.id IS NOT NULL THEN 'guest' ELSE 'member' END,
    'name', v_name,
    'other_name', v_other,
    'business_name', b.business_name,
    'service_name', coalesce((SELECT s.service_name FROM public.services s WHERE s.id = a.service_id), 'Booking'),
    'state', v_state,
    'opens_at', v_starts - interval '10 minutes',
    'starts_at', v_starts,
    'ends_at', v_ends,
    'closes_at', v_closes,
    'free_minutes', CASE WHEN v_free THEN public.free_call_minutes() END,
    'meeting_id', v_meeting,
    'people', (SELECT count(DISTINCT p.person) FROM public.call_people p WHERE p.appointment_id = a.id),
    'joined_before', EXISTS (SELECT 1 FROM public.call_people p WHERE p.appointment_id = a.id AND p.person = v_person),
    'ways', coalesce((SELECT to_jsonb(s.call_ways) FROM public.services s WHERE s.id = a.service_id), '["video", "audio"]'::jsonb)
  );
END;
$function$;
