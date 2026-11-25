-- contact2b: a client's phone and email are private to the business unless the business brought the
-- client in itself (a booking it made) or the client chose to share (doc 41, section 0). Clients can
-- now share too. Every statement can be run again.

-- 1. Closed at the database. Anyone may read every booking column the policies allow except these two;
--    the people allowed to see them get them through booking_contacts. As with businesses, a column added
--    to appointments later must be followed by  SELECT public.appointments_open_reads();
CREATE OR REPLACE FUNCTION public.appointments_open_reads()
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE
  c text;
BEGIN
  REVOKE SELECT ON public.appointments FROM anon, authenticated;
  FOR c IN SELECT column_name FROM information_schema.columns
            WHERE table_schema = 'public' AND table_name = 'appointments'
              AND column_name NOT IN ('client_phone', 'client_email') LOOP
    EXECUTE format('GRANT SELECT (%I) ON public.appointments TO anon, authenticated', c);
  END LOOP;
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.appointments_open_reads() FROM PUBLIC, anon, authenticated;
SELECT public.appointments_open_reads();

-- 2. When the team sees how to reach the client of one booking.
CREATE OR REPLACE FUNCTION public.contact_open(a public.appointments)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT a.source = 'manual'
      OR EXISTS (SELECT 1 FROM public.contact_shares cs WHERE cs.appointment_id = a.id AND cs.side = 'client');
$function$;
REVOKE EXECUTE ON FUNCTION public.contact_open(public.appointments) FROM PUBLIC, anon, authenticated;

-- 3. The Clients list used a key made of the phone or email (p:912345678), which showed the number.
--    The page now holds an opaque reference, made with a secret only the database knows.
CREATE TABLE IF NOT EXISTS public.private_salt (one boolean PRIMARY KEY DEFAULT true CHECK (one), salt text NOT NULL);
ALTER TABLE public.private_salt ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.private_salt FROM anon, authenticated;
INSERT INTO public.private_salt (salt) VALUES (gen_random_uuid()::text || gen_random_uuid()::text) ON CONFLICT (one) DO NOTHING;

CREATE OR REPLACE FUNCTION public.client_ref(p_business uuid, p_key text)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT 'k:' || md5((SELECT salt FROM public.private_salt) || ':' || p_business::text || ':' || p_key);
$function$;
REVOKE EXECUTE ON FUNCTION public.client_ref(uuid, text) FROM PUBLIC, anon, authenticated;

-- The key behind a reference, among the clients this person may see. Nothing else is accepted.
CREATE OR REPLACE FUNCTION public.client_key_of(p_business uuid, p_ref text)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT v.client_key FROM public.client_visits(p_business) v
   WHERE p_ref LIKE 'k:%' AND public.client_ref(p_business, v.client_key) = p_ref
   LIMIT 1;
$function$;
REVOKE EXECUTE ON FUNCTION public.client_key_of(uuid, text) FROM PUBLIC, anon, authenticated;

-- 4. How to reach the client of each booking, for the people who may know: the client themself, admins,
--    and the team when the business brought the client in or the client shared. Otherwise private: true.
CREATE OR REPLACE FUNCTION public.booking_contacts(p_ids uuid[])
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT coalesce(jsonb_agg(jsonb_build_object(
           'id', a.id,
           'client_phone', CASE WHEN x.see THEN nullif(a.client_phone, '') END,
           'client_email', CASE WHEN x.see THEN nullif(a.client_email, '') END,
           'contact_private', NOT x.see AND (nullif(a.client_phone, '') IS NOT NULL OR nullif(a.client_email, '') IS NOT NULL),
           'client_ref', CASE WHEN x.team THEN public.client_ref(a.business_id, public.client_key(a.client_phone, a.client_email, a.client_id, a.client_name)) END)), '[]'::jsonb)
    FROM public.appointments a
    CROSS JOIN LATERAL (
      SELECT (public.is_business_owner(a.business_id) OR a.staff_id = public.my_member_id(a.business_id)) AS team,
             coalesce(a.client_id = auth.uid(), false) OR public.is_admin() AS self
    ) t
    CROSS JOIN LATERAL (SELECT t.team, t.self OR (t.team AND public.contact_open(a)) AS see) x
   WHERE a.id = ANY (p_ids[1:500]) AND (t.team OR t.self);
$function$;
REVOKE EXECUTE ON FUNCTION public.booking_contacts(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.booking_contacts(uuid[]) TO authenticated;

-- 5. A signed-in person's own bookings, made with their account or as a guest with their confirmed
--    email. The page used to filter on client_email itself, which is closed now.
CREATE OR REPLACE FUNCTION public.my_booking_ids()
 RETURNS uuid[]
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT coalesce(array_agg(a.id), '{}')
    FROM public.appointments a
   WHERE a.client_id = auth.uid()
      OR (nullif(a.client_email, '') IS NOT NULL AND lower(a.client_email) = (
            SELECT lower(u.email) FROM auth.users u WHERE u.id = auth.uid() AND u.email_confirmed_at IS NOT NULL));
$function$;
REVOKE EXECUTE ON FUNCTION public.my_booking_ids() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_booking_ids() TO authenticated;

-- 6. The Clients list, a client's history and notes: as clients.sql, with the opaque reference and the
--    phone and email only where the team may see them.
CREATE OR REPLACE FUNCTION public.business_clients(p_business_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_today date;
BEGIN
  IF NOT public.is_business_member(p_business_id) THEN
    RAISE EXCEPTION 'Only the team can see clients' USING ERRCODE = '42501';
  END IF;
  SELECT (now() AT TIME ZONE b.timezone)::date INTO v_today FROM public.businesses b WHERE b.id = p_business_id;

  RETURN coalesce((
    WITH v AS (SELECT * FROM public.client_visits(p_business_id) WHERE client_key <> 'n:'),
    latest AS (
      SELECT DISTINCT ON (client_key) client_key, client_name, service_id, staff_id
        FROM v ORDER BY client_key, appointment_date DESC, appointment_time DESC
    ),
    agg AS (
      SELECT v.client_key,
             (array_agg(v.client_phone ORDER BY v.appointment_date DESC) FILTER (WHERE nullif(v.client_phone, '') IS NOT NULL))[1] AS phone,
             (array_agg(v.client_email ORDER BY v.appointment_date DESC) FILTER (WHERE nullif(v.client_email, '') IS NOT NULL))[1] AS email,
             -- contact2b: the team sees how to reach a client it brought in itself, or one who shared.
             bool_or(v.source = 'manual' OR EXISTS (SELECT 1 FROM public.contact_shares cs WHERE cs.appointment_id = v.id AND cs.side = 'client')) AS open,
             count(*) FILTER (WHERE outcome = 'came') AS visits,
             count(*) FILTER (WHERE outcome = 'no_show') AS no_shows,
             count(*) FILTER (WHERE outcome = 'late_cancel') AS late_cancels,
             coalesce(sum(price) FILTER (WHERE outcome = 'came'), 0) AS spent,
             min(appointment_date) FILTER (WHERE outcome = 'came') AS first_visit,
             max(appointment_date) FILTER (WHERE outcome = 'came') AS last_visit,
             min(appointment_date + appointment_time) FILTER (WHERE outcome = 'upcoming' AND status IN ('pending', 'confirmed')) AS next_at,
             max(appointment_date) AS last_seen,
             (array_agg(outcome ORDER BY appointment_date DESC, appointment_time DESC)
               FILTER (WHERE outcome IN ('came', 'no_show', 'late_cancel')))[1:12] AS recent
        FROM v GROUP BY v.client_key
    )
    SELECT jsonb_agg(jsonb_build_object(
             'key', public.client_ref(p_business_id, a.client_key),
             'name', coalesce(nullif(trim(l.client_name), ''), 'Client'),
             'phone', CASE WHEN a.open THEN a.phone END,
             'email', CASE WHEN a.open THEN a.email END,
             'private', NOT a.open AND (a.phone IS NOT NULL OR a.email IS NOT NULL),
             'visits', a.visits,
             'no_shows', a.no_shows,
             'late_cancels', a.late_cancels,
             'reliability', CASE WHEN a.visits + a.no_shows + a.late_cancels >= 2
                                 THEN round(100.0 * a.visits / (a.visits + a.no_shows + a.late_cancels)) END,
             'spent', a.spent,
             'first_visit', a.first_visit,
             'last_visit', a.last_visit,
             'next_at', a.next_at,
             'gap_days', g.gap,
             'due_on', CASE WHEN g.gap IS NOT NULL AND a.next_at IS NULL THEN a.last_visit + g.gap END,
             'recent', coalesce(to_jsonb(a.recent), '[]'::jsonb),
             'service_id', l.service_id,
             'staff_id', l.staff_id,
             'has_note', EXISTS (SELECT 1 FROM public.client_notes n WHERE n.business_id = p_business_id AND n.client_key = a.client_key))
           ORDER BY coalesce(a.next_at::date, a.last_seen) DESC, l.client_name)
      FROM agg a
      JOIN latest l ON l.client_key = a.client_key
      CROSS JOIN LATERAL (
        SELECT CASE WHEN a.visits >= 2 AND a.last_visit > a.first_visit
                    THEN greatest(7, round((a.last_visit - a.first_visit)::numeric / (a.visits - 1))::int) END AS gap
      ) g
  ), '[]'::jsonb);
END;
$$;

CREATE OR REPLACE FUNCTION public.client_history(p_business_id uuid, p_key text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_key text;
BEGIN
  IF NOT public.is_business_member(p_business_id) THEN
    RAISE EXCEPTION 'Only the team can see clients' USING ERRCODE = '42501';
  END IF;
  -- contact2b: the page holds an opaque reference, never a key built from a phone or email.
  v_key := public.client_key_of(p_business_id, p_key);
  RETURN jsonb_build_object(
    'note', (SELECT jsonb_build_object('body', n.body, 'updated_at', n.updated_at)
               FROM public.client_notes n WHERE n.business_id = p_business_id AND n.client_key = v_key),
    'visits', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
               'id', v.id, 'date', v.appointment_date, 'time', to_char(v.appointment_time, 'HH24:MI'),
               'service', s.service_name, 'staff', m.display_name, 'price', v.price,
               'status', v.status, 'outcome', v.outcome, 'source', v.source)
             ORDER BY v.appointment_date DESC, v.appointment_time DESC)
        FROM (SELECT * FROM public.client_visits(p_business_id) WHERE client_key = v_key
               ORDER BY appointment_date DESC, appointment_time DESC LIMIT 50) v
        LEFT JOIN public.services s ON s.id = v.service_id
        LEFT JOIN public.business_members m ON m.id = v.staff_id), '[]'::jsonb)
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.save_client_note(p_business_id uuid, p_key text, p_body text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_key text;
BEGIN
  IF NOT public.is_business_member(p_business_id) THEN
    RAISE EXCEPTION 'Only the team can keep client notes' USING ERRCODE = '42501';
  END IF;
  v_key := public.client_key_of(p_business_id, p_key);
  IF v_key IS NULL THEN RAISE EXCEPTION 'That client is not in your list' USING ERRCODE = 'P0001'; END IF;
  IF nullif(trim(coalesce(p_body, '')), '') IS NULL THEN
    DELETE FROM public.client_notes WHERE business_id = p_business_id AND client_key = v_key;
    RETURN;
  END IF;
  IF char_length(trim(p_body)) > 2000 THEN
    RAISE EXCEPTION 'Keep the note under 2000 characters' USING ERRCODE = 'P0001';
  END IF;
  INSERT INTO public.client_notes (business_id, client_key, body, updated_by)
  VALUES (p_business_id, v_key, trim(p_body), auth.uid())
  ON CONFLICT (business_id, client_key) DO UPDATE
    SET body = excluded.body, updated_at = now(), updated_by = excluded.updated_by;
END;
$$;

-- 7. Sharing a number, now from either side. The client shares the phone on their booking.
CREATE OR REPLACE FUNCTION public.number_share(p_appointment uuid, p_side text, p_user uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  a public.appointments;
  b public.businesses;
  v_phone text;
  v_name text;
  m public.booking_messages;
BEGIN
  SELECT * INTO a FROM public.appointments WHERE id = p_appointment;
  SELECT * INTO b FROM public.businesses WHERE id = a.business_id;
  IF a.id IS NULL OR p_side NOT IN ('business', 'client') THEN RAISE EXCEPTION 'This booking is not yours' USING ERRCODE = 'P0001'; END IF;
  IF p_side = 'business' AND b.user_id IS DISTINCT FROM p_user THEN
    RAISE EXCEPTION 'Only the owner can share the business number' USING ERRCODE = 'P0001';
  END IF;
  IF a.status <> 'confirmed' OR now() >= public.chat_closes_at(a.id) THEN
    RAISE EXCEPTION 'You can share your number once the booking is confirmed, while its chat is open' USING ERRCODE = 'P0001';
  END IF;
  v_phone := CASE WHEN p_side = 'business' THEN b.phone ELSE a.client_phone END;
  IF length(regexp_replace(coalesce(v_phone, ''), '\D', '', 'g')) < 7 THEN
    RAISE EXCEPTION '%', CASE WHEN p_side = 'business' THEN 'Add your phone on Your business first' ELSE 'There is no phone number on this booking' END USING ERRCODE = 'P0001';
  END IF;
  IF EXISTS (SELECT 1 FROM public.contact_shares WHERE appointment_id = a.id AND side = p_side) THEN
    RAISE EXCEPTION 'Your number is already shared in this booking' USING ERRCODE = 'P0001';
  END IF;
  v_name := CASE WHEN p_side = 'business' THEN b.business_name ELSE coalesce(nullif(trim(a.client_name), ''), 'The client') END;
  INSERT INTO public.contact_shares (appointment_id, side, shared_by, phone) VALUES (a.id, p_side, p_user, v_phone);
  INSERT INTO public.booking_messages (appointment_id, side, sender_user, sender_name, kind, body, payload)
  VALUES (a.id, p_side, p_user, v_name, 'event', v_name || ' shared their number: ' || v_phone,
          jsonb_build_object('event', 'number', 'side', p_side, 'phone', v_phone))
  RETURNING * INTO m;
  RETURN to_jsonb(m);
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.number_share(uuid, text, uuid) FROM PUBLIC, anon, authenticated;

-- Signed in: the side comes from who is asking. As contact2a for an owner.
CREATE OR REPLACE FUNCTION public.chat_share_number(p_appointment uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_side text := public.chat_side(p_appointment, auth.uid());
BEGIN
  IF v_side IS NULL THEN RAISE EXCEPTION 'This booking is not yours' USING ERRCODE = 'P0001'; END IF;
  RETURN public.number_share(p_appointment, v_side, auth.uid());
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.chat_share_number(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.chat_share_number(uuid) TO authenticated;

-- A guest, from their booking link: always the client side.
CREATE OR REPLACE FUNCTION public.chat_share_number_link(p_token text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_appointment uuid;
BEGIN
  SELECT l.appointment_id INTO v_appointment FROM public.booking_links l WHERE l.token = p_token AND length(p_token) >= 32;
  IF v_appointment IS NULL THEN RAISE EXCEPTION 'This link has expired' USING ERRCODE = 'P0001'; END IF;
  RETURN public.number_share(v_appointment, 'client', NULL);
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.chat_share_number_link(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.chat_share_number_link(text) TO anon, authenticated;

-- 8. The chat header: as contact2a, with sharing for both sides.
CREATE OR REPLACE FUNCTION public.chat_view(p_appointment uuid, p_side text, p_read timestamptz)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_side text := p_side;
  a public.appointments;
  b public.businesses;
  v_staff text;
  v_closes timestamptz;
BEGIN
  IF v_side IS NULL THEN RETURN jsonb_build_object('error', 'not_yours'); END IF;
  SELECT * INTO a FROM public.appointments WHERE id = p_appointment;
  SELECT * INTO b FROM public.businesses WHERE id = a.business_id;
  SELECT display_name INTO v_staff FROM public.business_members WHERE id = a.staff_id;
  v_closes := public.chat_closes_at(a.id);
  RETURN jsonb_build_object(
    'appointment_id', a.id,
    'has_account', a.client_id IS NOT NULL,
    'client_email', CASE WHEN p_side = 'client' THEN a.client_email END,
    'business_id', a.business_id,
    'currency', coalesce(b.currency, 'EUR'),
    'service_id', a.service_id,
    'staff_id', a.staff_id,
    'side', v_side,
    'open', a.status IN ('confirmed', 'completed', 'no_show') AND now() < v_closes
            AND NOT (p_side = 'client' AND public.client_is_blocked(a.business_id, a.client_id, a.client_email, a.client_phone)),
    'blocked', p_side = 'business' AND public.client_is_blocked(a.business_id, a.client_id, a.client_email, a.client_phone),
    'state', CASE WHEN a.status IN ('pending') THEN 'not_confirmed'
                  WHEN a.status = 'cancelled' THEN 'cancelled'
                  WHEN now() >= v_closes THEN 'closed'
                  WHEN p_side = 'client' AND public.client_is_blocked(a.business_id, a.client_id, a.client_email, a.client_phone) THEN 'closed'
                  ELSE 'open' END,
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
    -- contact2b: either side may share; this says whether this side has, and gives this side its own number.
    'number_shared', EXISTS (SELECT 1 FROM public.contact_shares cs WHERE cs.appointment_id = a.id AND cs.side = v_side),
    'my_number', CASE WHEN v_side = 'business' THEN b.phone ELSE nullif(a.client_phone, '') END,
    'unread', (SELECT count(*) FROM public.booking_messages m
                WHERE m.appointment_id = a.id AND m.side <> v_side AND m.kind <> 'event' AND m.created_at > coalesce(p_read, '-infinity'::timestamptz))
  );
END;
$function$;
