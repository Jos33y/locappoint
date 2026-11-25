-- contact2d: calling through LocAppoint for a visit, so neither side needs the other's number. Audio
-- only, from 2 hours before the visit until 1 hour after. Whoever calls first rings the other side: a
-- note in the booking chat and a push to their phone. Every statement can be run again.

-- 1. Who may join a call and when: as contact2c, with visits.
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
  v_visit boolean;
  v_opens timestamptz;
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
  -- contact2d: a visit (at the business or at the client's place) has a call too: audio only, to say
  -- "I'm outside" or "running late" without either number. From 2 hours before until 1 hour after.
  v_visit := NOT public.call_room_of(a) AND a.mode IN ('at_business', 'at_client');
  IF v_visit AND g.id IS NOT NULL THEN RETURN jsonb_build_object('error', 'not_yours'); END IF;
  v_free := NOT v_visit AND coalesce((SELECT public.service_is_free_call(s) FROM public.services s WHERE s.id = a.service_id), false);
  v_ends := v_starts + make_interval(mins => CASE WHEN v_free THEN least(a.duration_minutes, public.free_call_minutes()) ELSE a.duration_minutes END);
  v_closes := CASE WHEN v_free THEN v_ends WHEN v_visit THEN v_ends + interval '1 hour' ELSE v_ends + interval '15 minutes' END;
  v_opens := CASE WHEN v_visit THEN v_starts - interval '2 hours' ELSE v_starts - interval '10 minutes' END;
  v_state := CASE
    WHEN NOT public.call_room_of(a) AND NOT v_visit THEN 'no_room'
    WHEN a.status <> 'confirmed' THEN 'not_confirmed'
    WHEN now() < v_opens THEN 'early'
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
    'opens_at', v_opens,
    'kind', CASE WHEN v_visit THEN 'visit' ELSE 'room' END,
    'starts_at', v_starts,
    'ends_at', v_ends,
    'closes_at', v_closes,
    'free_minutes', CASE WHEN v_free THEN public.free_call_minutes() END,
    'meeting_id', v_meeting,
    'people', (SELECT count(DISTINCT p.person) FROM public.call_people p WHERE p.appointment_id = a.id),
    'joined_before', EXISTS (SELECT 1 FROM public.call_people p WHERE p.appointment_id = a.id AND p.person = v_person),
    'ways', CASE WHEN v_visit THEN '["audio"]'::jsonb
                 ELSE coalesce((SELECT to_jsonb(s.call_ways) FROM public.services s WHERE s.id = a.service_id), '["video", "audio"]'::jsonb) END
  );
END;
$function$;

-- 2. A ring: called by the call function when someone opens a visit call and nobody else is in it.
--    One note and one push per side every 2 minutes, however often they retry.
CREATE OR REPLACE FUNCTION public.call_ring(p_appointment uuid, p_from text)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  a public.appointments;
  b public.businesses;
  r record;
  v_name text;
  v_slot bigint := floor(extract(epoch FROM now()) / 120)::bigint;
  v_queued integer := 0;
BEGIN
  IF p_from NOT IN ('client', 'business') THEN RETURN 0; END IF;
  SELECT * INTO a FROM public.appointments WHERE id = p_appointment;
  IF a.id IS NULL OR a.status <> 'confirmed' THEN RETURN 0; END IF;
  SELECT * INTO b FROM public.businesses WHERE id = a.business_id;
  v_name := CASE WHEN p_from = 'client' THEN coalesce(nullif(trim(a.client_name), ''), 'Your client')
                 ELSE coalesce((SELECT s.display_name FROM public.business_members s WHERE s.id = a.staff_id), b.business_name) END;

  IF NOT EXISTS (SELECT 1 FROM public.booking_messages m
                  WHERE m.appointment_id = a.id AND m.kind = 'event' AND m.side = p_from
                    AND m.payload->>'event' = 'call' AND m.created_at > now() - interval '2 minutes') THEN
    INSERT INTO public.booking_messages (appointment_id, side, sender_name, kind, body, payload)
    VALUES (a.id, p_from, v_name, 'event', v_name || ' called through LocAppoint',
            jsonb_build_object('event', 'call', 'side', p_from));
  END IF;

  FOR r IN SELECT * FROM public.chat_recipients(a.id, p_from) LOOP
    CONTINUE WHEN NOT EXISTS (SELECT 1 FROM public.push_tokens t JOIN public.users u ON u.id = t.user_id
                               WHERE t.user_id = r.user_id AND u.push_enabled);
    INSERT INTO public.notification_queue (kind, channel, recipient_user, business_id, appointment_id, payload, dedupe_key)
    VALUES ('visit_call', 'push', r.user_id, a.business_id, a.id,
            jsonb_build_object('audience', r.side, 'from_name', v_name, 'business_name', b.business_name,
                               'service_name', coalesce((SELECT s.service_name FROM public.services s WHERE s.id = a.service_id), 'your booking'),
                               'time', to_char(a.appointment_time, 'HH24:MI'), 'call', a.id),
            'ring:' || a.id || ':' || r.user_id || ':' || v_slot)
    ON CONFLICT (dedupe_key) DO NOTHING;
    IF FOUND THEN v_queued := v_queued + 1; END IF;
  END LOOP;
  RETURN v_queued;
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.call_ring(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.call_ring(uuid, text) TO service_role;
