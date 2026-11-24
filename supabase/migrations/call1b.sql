-- call1b: the owner says how each online service's calls happen (doc 37, call1b). A LocAppoint room
-- or their own link, and in a room, video, audio only, or both. With both, each person picks in the
-- lobby and can switch during the call. The call function only lets people in the ways allowed.
-- Needs call1a.sql. Safe to run again.

BEGIN;

DO $$
BEGIN
  IF to_regprocedure('public.call_entry(uuid, text, uuid)') IS NULL THEN
    RAISE EXCEPTION 'Run call1a.sql first';
  END IF;
END
$$;

-- 1. The ways into a service's room. Both by default, never empty, nothing else.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                  WHERE table_schema = 'public' AND table_name = 'services' AND column_name = 'call_ways') THEN
    ALTER TABLE public.services ADD COLUMN call_ways text[] NOT NULL DEFAULT ARRAY['video', 'audio'];
    ALTER TABLE public.services ADD CONSTRAINT services_call_ways
      CHECK (cardinality(call_ways) BETWEEN 1 AND 2 AND call_ways <@ ARRAY['video', 'audio']);
  END IF;
END
$$;

-- 2. call_entry, as call1a, now also saying which ways the service allows.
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
    'joined_before', EXISTS (SELECT 1 FROM public.call_people p WHERE p.appointment_id = a.id AND p.person = v_person),
    'ways', coalesce((SELECT to_jsonb(s.call_ways) FROM public.services s WHERE s.id = a.service_id), '["video", "audio"]'::jsonb)
  );
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.call_entry(uuid, text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.call_entry(uuid, text, uuid) TO service_role;

COMMIT;
