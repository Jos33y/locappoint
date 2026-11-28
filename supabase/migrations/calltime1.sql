-- calltime1: a call ends on time, with warning, and a paid call can run a little longer.
--  1. Paid calls end at their booked end (the silent 15 minutes after is gone). Free first calls and
--     visit calls are as before.
--  2. The business may add 5 or 10 minutes during the call, 10 in all, and only what fits before its
--     next booking (the same team member's, or the business's when the booking has no one set).
--  3. Guests can be invited until the call closes, added minutes included.
-- Every statement can be run again.

ALTER TABLE public.call_rooms ADD COLUMN IF NOT EXISTS extra_minutes integer NOT NULL DEFAULT 0;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'call_rooms_extra_minutes_range') THEN
    ALTER TABLE public.call_rooms ADD CONSTRAINT call_rooms_extra_minutes_range CHECK (extra_minutes BETWEEN 0 AND 10);
  END IF;
END $$;

-- When the business's next booking starts, at or after this one's booked end: the same team member's,
-- or any of the business's when this booking has no one set. Null when there is none that day.
CREATE OR REPLACE FUNCTION public.call_next_start(a public.appointments, b public.businesses, p_after timestamptz)
 RETURNS timestamptz
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT min((x.appointment_date + x.appointment_time) AT TIME ZONE b.timezone)
    FROM public.appointments x
   WHERE x.business_id = a.business_id AND x.id <> a.id
     AND x.status IN ('pending', 'confirmed')
     AND x.appointment_date = a.appointment_date
     AND (a.staff_id IS NULL OR x.staff_id IS NULL OR x.staff_id = a.staff_id)
     AND (x.appointment_date + x.appointment_time) AT TIME ZONE b.timezone >= p_after
$function$;
REVOKE EXECUTE ON FUNCTION public.call_next_start(public.appointments, public.businesses, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.call_next_start(public.appointments, public.businesses, timestamptz) TO service_role;

-- 1. Who may join and until when: as contact2d, with added minutes and no silent 15 after.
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
  v_extra integer := 0;
  v_next timestamptz;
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
  -- calltime1: every other call ends at its booked end, plus any minutes the business added (10 at most).
  -- contact2d: a visit (at the business or at the client's place) has a call too: audio only, to say
  -- "I'm outside" or "running late" without either number. From 2 hours before until 1 hour after.
  v_visit := NOT public.call_room_of(a) AND a.mode IN ('at_business', 'at_client');
  IF v_visit AND g.id IS NOT NULL THEN RETURN jsonb_build_object('error', 'not_yours'); END IF;
  v_free := NOT v_visit AND coalesce((SELECT public.service_is_free_call(s) FROM public.services s WHERE s.id = a.service_id), false);
  v_ends := v_starts + make_interval(mins => CASE WHEN v_free THEN least(a.duration_minutes, public.free_call_minutes()) ELSE a.duration_minutes END);
  SELECT coalesce(r.extra_minutes, 0) INTO v_extra FROM public.call_rooms r WHERE r.appointment_id = a.id;
  v_extra := coalesce(v_extra, 0);
  v_closes := CASE WHEN v_free THEN v_ends WHEN v_visit THEN v_ends + interval '1 hour' ELSE v_ends + make_interval(mins => v_extra) END;
  v_next := public.call_next_start(a, b, v_ends);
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
    'extra_minutes', v_extra,
    -- calltime1: what the business may still add: 10 in all, and only what fits before its next booking.
    'can_add', CASE WHEN v_person LIKE 'member:%' AND NOT v_free AND NOT v_visit AND v_state = 'open'
                    THEN greatest(0, least(10 - v_extra, CASE WHEN v_next IS NULL THEN 10 ELSE floor(extract(epoch FROM (v_next - v_closes)) / 60)::integer END))
                    ELSE 0 END,
    'next_at', CASE WHEN v_person LIKE 'member:%' THEN v_next END,
    'meeting_id', v_meeting,
    'people', (SELECT count(DISTINCT p.person) FROM public.call_people p WHERE p.appointment_id = a.id),
    'joined_before', EXISTS (SELECT 1 FROM public.call_people p WHERE p.appointment_id = a.id AND p.person = v_person),
    'ways', CASE WHEN v_visit THEN '["audio"]'::jsonb
                 ELSE coalesce((SELECT to_jsonb(s.call_ways) FROM public.services s WHERE s.id = a.service_id), '["video", "audio"]'::jsonb) END
  );
END;
$function$;

-- 2. Add minutes. Called by the call function for a team member already let in by call_entry; it checks
--    again here so two taps at once cannot go past 10 or into the next booking.
CREATE OR REPLACE FUNCTION public.call_add_minutes(p_appointment uuid, p_minutes integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  a public.appointments;
  b public.businesses;
  r public.call_rooms;
  v_starts timestamptz;
  v_ends timestamptz;
  v_closes timestamptz;
  v_next timestamptz;
  v_fit integer;
BEGIN
  IF p_minutes NOT IN (5, 10) THEN RETURN jsonb_build_object('error', 'bad_minutes'); END IF;
  SELECT * INTO a FROM public.appointments WHERE id = p_appointment;
  IF a.id IS NULL OR NOT public.call_room_of(a) THEN RETURN jsonb_build_object('error', 'no_room'); END IF;
  IF coalesce((SELECT public.service_is_free_call(s) FROM public.services s WHERE s.id = a.service_id), false) THEN
    RETURN jsonb_build_object('error', 'free');
  END IF;
  SELECT * INTO r FROM public.call_rooms WHERE appointment_id = a.id FOR UPDATE;
  IF r.appointment_id IS NULL THEN RETURN jsonb_build_object('error', 'no_room'); END IF;
  SELECT * INTO b FROM public.businesses WHERE id = a.business_id;
  v_starts := (a.appointment_date + a.appointment_time) AT TIME ZONE b.timezone;
  v_ends := v_starts + make_interval(mins => a.duration_minutes);
  v_closes := v_ends + make_interval(mins => r.extra_minutes);
  IF a.status <> 'confirmed' OR now() > v_closes OR now() < v_starts - interval '10 minutes' THEN
    RETURN jsonb_build_object('error', 'closed');
  END IF;
  IF r.extra_minutes + p_minutes > 10 THEN RETURN jsonb_build_object('error', 'too_much', 'extra_minutes', r.extra_minutes); END IF;
  v_next := public.call_next_start(a, b, v_ends);
  v_fit := CASE WHEN v_next IS NULL THEN 10 ELSE floor(extract(epoch FROM (v_next - v_closes)) / 60)::integer END;
  IF p_minutes > v_fit THEN RETURN jsonb_build_object('error', 'next_booking', 'next_at', v_next, 'fits', greatest(0, v_fit)); END IF;
  UPDATE public.call_rooms SET extra_minutes = extra_minutes + p_minutes WHERE appointment_id = a.id
  RETURNING * INTO r;
  RETURN jsonb_build_object('extra_minutes', r.extra_minutes, 'closes_at', v_ends + make_interval(mins => r.extra_minutes));
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.call_add_minutes(uuid, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.call_add_minutes(uuid, integer) TO service_role;

-- 3. Guests can be invited until the call closes, the added minutes included.
DO $$
DECLARE
  v_def text := pg_get_functiondef('public.call_guest_add(uuid, text, text, text)'::regprocedure);
  v_old text := $q$v_ends := (a.appointment_date + a.appointment_time) AT TIME ZONE b.timezone + make_interval(mins => a.duration_minutes) + interval '15 minutes';$q$;
  v_new text := $q$v_ends := (a.appointment_date + a.appointment_time) AT TIME ZONE b.timezone + make_interval(mins => a.duration_minutes)
    + make_interval(mins => coalesce((SELECT r.extra_minutes FROM public.call_rooms r WHERE r.appointment_id = a.id), 0));$q$;
BEGIN
  IF position(v_old in v_def) > 0 THEN
    EXECUTE replace(v_def, v_old, v_new);
  ELSIF position('r.extra_minutes' in v_def) = 0 THEN
    RAISE EXCEPTION 'calltime1: call_guest_add is not the version this expects; nothing changed there';
  END IF;
END $$;

-- Check: the column, the add function, and call_guest_add counting added minutes.
SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'call_rooms' AND column_name = 'extra_minutes') AS extra_column,
       to_regprocedure('public.call_add_minutes(uuid, integer)') IS NOT NULL AS add_function,
       position('extra_minutes' in pg_get_functiondef('public.call_guest_add(uuid, text, text, text)'::regprocedure)) > 0 AS guests_until_close;
