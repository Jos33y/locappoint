-- call1c: guests on a call, by email (doc 37). The client or the business invites someone by email;
-- they get their own link that opens the room and nothing else: not the booking, the chat or anyone's
-- number. Four people at most on a call, so two guests at most. A guest link works only inside the
-- room's window and stops when the room closes or the invite is removed. Emails and links go after
-- 90 days.
-- Needs call1b2.sql. Safe to run again.

BEGIN;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                  WHERE table_schema = 'public' AND table_name = 'services' AND column_name = 'is_first') THEN
    RAISE EXCEPTION 'Run call1b2.sql first';
  END IF;
END
$$;

-- 1. The guests. Read and written only by the call function.
CREATE TABLE IF NOT EXISTS public.call_guests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  appointment_id uuid NOT NULL REFERENCES public.appointments(id) ON DELETE CASCADE,
  email text NOT NULL CHECK (length(email) <= 254 AND email ~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$'),
  token text NOT NULL UNIQUE DEFAULT replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  invited_by text NOT NULL,
  invited_by_name text,
  created_at timestamptz NOT NULL DEFAULT now(),
  removed_at timestamptz
);
CREATE UNIQUE INDEX IF NOT EXISTS call_guests_once ON public.call_guests (appointment_id, lower(email)) WHERE removed_at IS NULL;
ALTER TABLE public.call_guests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.call_guests FROM anon, authenticated;

-- 2. The way in, as call1b, now also for a guest's own link.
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
    'role', CASE WHEN v_person = 'client' THEN 'client' WHEN g.id IS NOT NULL THEN 'guest' ELSE 'member' END,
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

-- 3. Invite, list, remove. The call function has already checked who is asking (call_entry): the
--    client or the business side, never a guest.
CREATE OR REPLACE FUNCTION public.call_guest_add(p_appointment uuid, p_by text, p_by_name text, p_email text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  a public.appointments;
  b public.businesses;
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_ends timestamptz;
  g public.call_guests;
BEGIN
  SELECT * INTO a FROM public.appointments WHERE id = p_appointment;
  IF a.id IS NULL OR NOT public.call_room_of(a) THEN RETURN jsonb_build_object('error', 'no_room'); END IF;
  IF a.status NOT IN ('pending', 'confirmed') THEN RETURN jsonb_build_object('error', 'closed'); END IF;
  SELECT * INTO b FROM public.businesses WHERE id = a.business_id;
  v_ends := (a.appointment_date + a.appointment_time) AT TIME ZONE b.timezone + make_interval(mins => a.duration_minutes) + interval '15 minutes';
  IF now() > v_ends THEN RETURN jsonb_build_object('error', 'closed'); END IF;
  IF v_email !~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$' OR length(v_email) > 254 THEN RETURN jsonb_build_object('error', 'bad_email'); END IF;
  IF v_email = lower(coalesce(a.client_email, '')) THEN RETURN jsonb_build_object('error', 'is_client'); END IF;
  IF EXISTS (SELECT 1 FROM public.call_guests x WHERE x.appointment_id = a.id AND lower(x.email) = v_email AND x.removed_at IS NULL) THEN
    RETURN jsonb_build_object('error', 'already');
  END IF;
  IF (SELECT count(*) FROM public.call_guests x WHERE x.appointment_id = a.id AND x.removed_at IS NULL) >= 2 THEN
    RETURN jsonb_build_object('error', 'full');
  END IF;

  INSERT INTO public.call_guests (appointment_id, email, invited_by, invited_by_name)
  VALUES (a.id, v_email, p_by, nullif(btrim(coalesce(p_by_name, '')), ''))
  RETURNING * INTO g;

  INSERT INTO public.notification_queue (kind, recipient_email, business_id, appointment_id, payload, dedupe_key)
  VALUES ('call_invite', g.email, a.business_id, a.id, jsonb_build_object(
    'guest_token', g.token,
    'by', coalesce(g.invited_by_name, CASE WHEN p_by = 'client' THEN a.client_name ELSE b.business_name END),
    'client_name', a.client_name,
    'business_name', b.business_name,
    'service_name', coalesce((SELECT s.service_name FROM public.services s WHERE s.id = a.service_id), 'A call'),
    'date', a.appointment_date,
    'time', to_char(a.appointment_time, 'HH24:MI'),
    'minutes', a.duration_minutes,
    'ways', coalesce((SELECT to_jsonb(s.call_ways) FROM public.services s WHERE s.id = a.service_id), '["video", "audio"]'::jsonb),
    'timezone', b.timezone,
    'city', b.city
  ), 'call_invite:' || g.id);

  RETURN jsonb_build_object('id', g.id, 'email', g.email);
END;
$function$;

CREATE OR REPLACE FUNCTION public.call_guests_of(p_appointment uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT coalesce(jsonb_agg(jsonb_build_object(
    'id', g.id,
    'email', g.email,
    'invited_by', g.invited_by,
    'by_name', g.invited_by_name,
    'joined', EXISTS (SELECT 1 FROM public.call_people p WHERE p.appointment_id = g.appointment_id AND p.person = 'guest:' || g.id)
  ) ORDER BY g.created_at), '[]'::jsonb)
  FROM public.call_guests g
  WHERE g.appointment_id = p_appointment AND g.removed_at IS NULL;
$function$;

CREATE OR REPLACE FUNCTION public.call_guest_remove(p_appointment uuid, p_guest uuid)
 RETURNS boolean
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  WITH gone AS (
    UPDATE public.call_guests SET removed_at = now()
     WHERE id = p_guest AND appointment_id = p_appointment AND removed_at IS NULL
    RETURNING 1
  )
  SELECT EXISTS (SELECT 1 FROM gone);
$function$;

REVOKE EXECUTE ON FUNCTION public.call_entry(uuid, text, uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.call_guest_add(uuid, text, text, text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.call_guests_of(uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.call_guest_remove(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.call_entry(uuid, text, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.call_guest_add(uuid, text, text, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.call_guests_of(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.call_guest_remove(uuid, uuid) TO service_role;

-- 4. Tidying, as call1a, now also the guests.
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
