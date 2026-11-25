-- chat2b: guests in the booking chat (doc 37, section 4). A guest chats from their manage link, with
-- no account; signing up with the same confirmed email carries the chat into the app. The rules stay
-- in the database: the link token is the guest's key, as it already is for moving and cancelling.
-- - chat_view and chat_post hold the header and the posting once; chat_info and chat_send (signed in)
--   and chat_info_link and chat_send_link (the link) wrap them, so both paths follow the same rules.
-- - Guests cannot use live updates (those need an account), so their page asks for new messages
--   every few seconds through chat_messages_link.
-- - A guest who has not read a message after 10 minutes gets one nudge in six hours: WhatsApp when
--   their number talks to us and the template is on, otherwise an email.
-- - Moves and cancellations are told in guest chats too.
-- Needs chat2a.sql. Safe to run again.

BEGIN;

DO $$
BEGIN
  IF to_regprocedure('public.chat_reach()') IS NULL THEN
    RAISE EXCEPTION 'Run chat2a.sql first';
  END IF;
END
$$;

-- 1. How far a guest has read, on their link.
ALTER TABLE public.booking_links ADD COLUMN IF NOT EXISTS chat_read_at timestamptz;

-- 2. Whose side: as chat1a, and a guest booking once its guest signs up with the same confirmed email.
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
    -- chat2b: a guest booking, once its guest signs up with the same confirmed email.
    WHEN a.client_id IS NULL AND a.client_email IS NOT NULL AND EXISTS (
      SELECT 1 FROM auth.users u
       WHERE u.id = p_user AND u.email_confirmed_at IS NOT NULL AND lower(u.email) = lower(a.client_email)) THEN 'client'
  END
  FROM public.appointments a
  WHERE a.id = p_appointment AND p_user IS NOT NULL;
$function$;

-- 3. The header, once.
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
                WHERE m.appointment_id = a.id AND m.side <> v_side AND m.kind <> 'event' AND m.created_at > coalesce(p_read, '-infinity'::timestamptz))
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.chat_info(p_appointment uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT CASE WHEN s.side IS NULL THEN jsonb_build_object('error', 'not_yours')
              ELSE public.chat_view(p_appointment, s.side,
                     (SELECT r.read_at FROM public.chat_reads r WHERE r.appointment_id = p_appointment AND r.user_id = auth.uid())) END
  FROM (SELECT public.chat_side(p_appointment, auth.uid()) AS side) s;
$function$;

CREATE OR REPLACE FUNCTION public.chat_info_link(p_token text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT coalesce(
    (SELECT public.chat_view(l.appointment_id, 'client', l.chat_read_at) || jsonb_build_object('via_link', true)
       FROM public.booking_links l WHERE l.token = p_token AND length(p_token) >= 32),
    jsonb_build_object('error', 'not_found'));
$function$;

-- 4. Posting, once; then the two ways in.
CREATE OR REPLACE FUNCTION public.chat_post(p_appointment uuid, p_side text, p_user uuid, p_name text, p_body text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  a public.appointments;
  v_body text := btrim(coalesce(p_body, ''));
  m public.booking_messages;
BEGIN
  SELECT * INTO a FROM public.appointments WHERE id = p_appointment;
  IF a.status NOT IN ('confirmed', 'completed', 'no_show') OR now() >= public.chat_closes_at(a.id) THEN
    RAISE EXCEPTION 'This chat is closed. Write to us from the booking instead.' USING ERRCODE = 'P0001';
  END IF;
  IF length(v_body) = 0 THEN RAISE EXCEPTION 'Write a message first' USING ERRCODE = 'P0001'; END IF;
  IF length(v_body) > 2000 THEN RAISE EXCEPTION 'Keep it under 2000 characters' USING ERRCODE = 'P0001'; END IF;
  -- Thirty messages a minute is far more than a person types; it stops a stuck loop or abuse.
  IF (SELECT count(*) FROM public.booking_messages x WHERE x.appointment_id = a.id AND x.side = p_side AND x.created_at > now() - interval '1 minute') >= 30 THEN
    RAISE EXCEPTION 'Slow down a little, then try again' USING ERRCODE = 'P0001';
  END IF;
  INSERT INTO public.booking_messages (appointment_id, side, sender_user, sender_name, body)
  VALUES (a.id, p_side, p_user, p_name, v_body)
  RETURNING * INTO m;
  RETURN to_jsonb(m);
END;
$function$;

CREATE OR REPLACE FUNCTION public.chat_send(p_appointment uuid, p_body text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_side text := public.chat_side(p_appointment, auth.uid());
  a public.appointments;
  v_out jsonb;
BEGIN
  IF v_side IS NULL THEN RAISE EXCEPTION 'This chat belongs to another booking' USING ERRCODE = 'P0001'; END IF;
  SELECT * INTO a FROM public.appointments WHERE id = p_appointment;
  v_out := public.chat_post(a.id, v_side, auth.uid(),
    CASE WHEN v_side = 'client' THEN a.client_name
         ELSE coalesce((SELECT x.display_name FROM public.business_members x
                         WHERE x.business_id = a.business_id AND x.user_id = auth.uid() AND x.status = 'active'
                         ORDER BY (x.role = 'owner') DESC LIMIT 1), 'The business') END,
    p_body);
  INSERT INTO public.chat_reads (appointment_id, user_id, read_at) VALUES (a.id, auth.uid(), (v_out ->> 'created_at')::timestamptz)
  ON CONFLICT (appointment_id, user_id) DO UPDATE SET read_at = excluded.read_at;
  RETURN v_out;
END;
$function$;

CREATE OR REPLACE FUNCTION public.chat_send_link(p_token text, p_body text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  l public.booking_links;
  a public.appointments;
  v_out jsonb;
BEGIN
  SELECT * INTO l FROM public.booking_links WHERE token = p_token AND length(p_token) >= 32;
  IF l.appointment_id IS NULL THEN RAISE EXCEPTION 'This link has expired' USING ERRCODE = 'P0001'; END IF;
  SELECT * INTO a FROM public.appointments WHERE id = l.appointment_id;
  v_out := public.chat_post(a.id, 'client', NULL, a.client_name, p_body);
  UPDATE public.booking_links SET chat_read_at = (v_out ->> 'created_at')::timestamptz WHERE appointment_id = a.id;
  RETURN v_out;
END;
$function$;

-- 5. A guest's messages and reading.
CREATE OR REPLACE FUNCTION public.chat_messages_link(p_token text, p_after timestamptz DEFAULT NULL)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.created_at), '[]'::jsonb)
  FROM (
    SELECT m.id, m.appointment_id, m.side, m.sender_name, m.kind, m.body, m.payload, m.created_at
      FROM public.booking_links l JOIN public.booking_messages m ON m.appointment_id = l.appointment_id
     WHERE l.token = p_token AND length(p_token) >= 32 AND m.created_at > coalesce(p_after, '-infinity'::timestamptz)
     ORDER BY m.created_at DESC
     LIMIT 200
  ) x;
$function$;

CREATE OR REPLACE FUNCTION public.chat_read_link(p_token text)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  UPDATE public.booking_links SET chat_read_at = now() WHERE token = p_token AND length(p_token) >= 32;
$function$;

-- 6. Moves and cancellations, told in guest chats too. A guest's change through their link is theirs.
CREATE OR REPLACE FUNCTION public.chat_note_change()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_body text;
  v_side text;
  v_kind text;
BEGIN
  -- chat2b: guests chat too, so any booking with a client account or an email can have a chat.
  IF (NEW.client_id IS NULL AND NEW.client_email IS NULL) OR OLD.status NOT IN ('confirmed', 'completed', 'no_show') THEN RETURN NEW; END IF;
  IF NEW.status = 'cancelled' AND OLD.status <> 'cancelled' THEN
    v_side := coalesce(NEW.cancelled_by, 'business');
    v_kind := 'cancelled';
    v_body := CASE WHEN v_side = 'client' THEN coalesce(NEW.client_name, 'The client') || ' cancelled the booking.'
                   ELSE 'The business cancelled the booking.' END;
  ELSIF NEW.status = OLD.status AND (NEW.appointment_date, NEW.appointment_time) IS DISTINCT FROM (OLD.appointment_date, OLD.appointment_time) THEN
    -- Whoever made the change: the client's own account, or else the business side.
    -- With nobody signed in the change came through the guest's link or the client's WhatsApp agent;
    -- the business always acts signed in.
    v_side := CASE WHEN auth.uid() IS NULL OR auth.uid() = NEW.client_id THEN 'client' ELSE 'business' END;
    v_kind := 'moved';
    v_body := 'Moved to ' || to_char(NEW.appointment_date, 'Dy FMDD Mon') || ', ' || to_char(NEW.appointment_time, 'HH24:MI') || '.';
  ELSE
    RETURN NEW;
  END IF;
  INSERT INTO public.booking_messages (appointment_id, side, kind, body, payload)
  VALUES (NEW.id, v_side, 'event', v_body, jsonb_build_object('event', v_kind,
          'date', NEW.appointment_date, 'time', to_char(NEW.appointment_time, 'HH24:MI'),
          'from_date', OLD.appointment_date, 'from_time', to_char(OLD.appointment_time, 'HH24:MI')));
  RETURN NEW;
END;
$function$;

-- 7. Who is reached: as chat2a, with a guest who signed up counted as the client.
CREATE OR REPLACE FUNCTION public.chat_recipients(p_appointment uuid, p_from_side text)
 RETURNS TABLE(user_id uuid, side text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT coalesce(a.client_id, (SELECT u.id FROM auth.users u
                                  WHERE a.client_email IS NOT NULL AND u.email_confirmed_at IS NOT NULL
                                    AND lower(u.email) = lower(a.client_email) LIMIT 1)), 'client'
    FROM public.appointments a
   WHERE a.id = p_appointment AND p_from_side = 'business'
     AND (a.client_id IS NOT NULL OR EXISTS (SELECT 1 FROM auth.users u WHERE a.client_email IS NOT NULL
                                               AND u.email_confirmed_at IS NOT NULL AND lower(u.email) = lower(a.client_email)))
  UNION
  SELECT x.user_id, 'business'
    FROM public.appointments a
    JOIN public.business_members x ON x.business_id = a.business_id
   WHERE a.id = p_appointment AND p_from_side = 'client' AND x.user_id IS NOT NULL AND x.status = 'active'
     AND (x.role = 'owner' OR x.id = a.staff_id);
$function$;

CREATE OR REPLACE FUNCTION public.chat_reach()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  c record;
  r record;
  a public.appointments;
  b public.businesses;
  v_read timestamptz;
  v_first public.booking_messages;
  v_last public.booking_messages;
  v_count integer;
  v_apps boolean;
  v_phone text;
  v_payload jsonb;
  v_queued integer := 0;
  v_wa boolean := coalesce((SELECT w.live AND w.chat_nudge FROM public.wa_config w WHERE w.id = 1), false);
  l public.booking_links;
BEGIN
  -- Chats with a message from the last 30 minutes. Older silence is not chased.
  FOR c IN
    SELECT DISTINCT m.appointment_id, m.side
      FROM public.booking_messages m
     WHERE m.kind IN ('text', 'offer') AND m.created_at > now() - interval '30 minutes' AND m.created_at <= now() - interval '1 minute'
  LOOP
    SELECT * INTO a FROM public.appointments WHERE id = c.appointment_id;
    CONTINUE WHEN a.id IS NULL OR a.status NOT IN ('confirmed', 'completed', 'no_show') OR now() >= public.chat_closes_at(a.id);
    SELECT * INTO b FROM public.businesses WHERE id = a.business_id;

    FOR r IN SELECT * FROM public.chat_recipients(a.id, c.side) LOOP
      SELECT x.read_at INTO v_read FROM public.chat_reads x WHERE x.appointment_id = a.id AND x.user_id = r.user_id;
      SELECT * INTO v_first FROM public.booking_messages m
       WHERE m.appointment_id = a.id AND m.side = c.side AND m.kind IN ('text', 'offer') AND m.created_at > coalesce(v_read, '-infinity'::timestamptz)
       ORDER BY m.created_at LIMIT 1;
      CONTINUE WHEN v_first.id IS NULL OR v_first.created_at > now() - interval '1 minute';
      SELECT * INTO v_last FROM public.booking_messages m
       WHERE m.appointment_id = a.id AND m.side = c.side AND m.kind IN ('text', 'offer') AND m.created_at > coalesce(v_read, '-infinity'::timestamptz)
       ORDER BY m.created_at DESC LIMIT 1;
      SELECT count(*) INTO v_count FROM public.booking_messages m
       WHERE m.appointment_id = a.id AND m.side = c.side AND m.kind IN ('text', 'offer') AND m.created_at > coalesce(v_read, '-infinity'::timestamptz);

      v_payload := jsonb_build_object(
        'audience', r.side,
        'from_name', coalesce(nullif(btrim(v_last.sender_name), ''), CASE WHEN c.side = 'client' THEN a.client_name ELSE b.business_name END, 'Someone'),
        'preview', left(regexp_replace(v_last.body, '\s+', ' ', 'g'), 120),
        'unread', v_count,
        'business_name', b.business_name,
        'client_name', a.client_name,
        'service_name', coalesce((SELECT s.service_name FROM public.services s WHERE s.id = a.service_id), 'your booking'),
        'date', a.appointment_date,
        'time', to_char(a.appointment_time, 'HH24:MI'),
        'timezone', b.timezone,
        'chat', a.id);

      v_apps := EXISTS (SELECT 1 FROM public.push_tokens t JOIN public.users u ON u.id = t.user_id
                         WHERE t.user_id = r.user_id AND u.push_enabled);

      -- The push: one per burst, keyed on where they last read.
      IF v_apps THEN
        INSERT INTO public.notification_queue (kind, channel, recipient_user, business_id, appointment_id, payload, dedupe_key)
        VALUES ('chat_message', 'push', r.user_id, a.business_id, a.id, v_payload,
                'chat:push:' || a.id || ':' || r.user_id || ':' || floor(extract(epoch FROM coalesce(v_read, 'epoch'::timestamptz)))::bigint)
        ON CONFLICT (dedupe_key) DO NOTHING;
        IF FOUND THEN v_queued := v_queued + 1; END IF;
      END IF;

      -- The WhatsApp nudge: no app, ten minutes unread, once in six hours, a phone that talks to us.
      IF v_wa AND NOT v_apps AND v_first.created_at <= now() - interval '10 minutes' THEN
        IF r.side = 'client' THEN
          -- The number they booked with, if they booked on WhatsApp or have written to us there, and never wrote STOP.
          v_phone := regexp_replace(coalesce(a.client_phone, ''), '\D', '', 'g');
          IF (a.source <> 'whatsapp' AND NOT EXISTS (SELECT 1 FROM public.wa_contacts w WHERE w.phone = v_phone))
             OR EXISTS (SELECT 1 FROM public.wa_contacts w WHERE w.phone = v_phone AND w.stopped_at IS NOT NULL) THEN
            v_phone := NULL;
          END IF;
        ELSE
          v_phone := public.wa_phone_of(r.user_id);
          IF NOT EXISTS (SELECT 1 FROM public.business_members x
                          WHERE x.business_id = a.business_id AND x.user_id = r.user_id AND x.status = 'active' AND x.wa_alerts) THEN
            v_phone := NULL;
          END IF;
        END IF;
        IF v_phone ~ '^[0-9]{8,15}$' THEN
          INSERT INTO public.notification_queue (kind, channel, recipient_user, business_id, appointment_id, payload, dedupe_key)
          VALUES (CASE WHEN r.side = 'client' THEN 'wa_client_chat_message' ELSE 'wa_chat_message' END, 'whatsapp',
                  r.user_id, a.business_id, a.id,
                  (v_payload - 'preview') || jsonb_build_object('phone', v_phone, 'event', 'chat_message', 'appointment_id', a.id,
                    'lang', coalesce((SELECT t.lang FROM public.wa_threads t WHERE t.phone = v_phone), 'en')),
                  'chat:wa:' || a.id || ':' || r.user_id || ':' || floor(extract(epoch FROM now()) / 21600)::bigint)
          ON CONFLICT (dedupe_key) DO NOTHING;
          IF FOUND THEN v_queued := v_queued + 1; END IF;
        END IF;
      END IF;
    END LOOP;

    -- chat2b: a guest with no account. Ten minutes unread, at most once in six hours: WhatsApp when
    -- their number talks to us and the template is on, otherwise an email to the address they booked with.
    IF c.side = 'business' AND NOT EXISTS (SELECT 1 FROM public.chat_recipients(a.id, 'business')) THEN
      SELECT * INTO l FROM public.booking_links x WHERE x.appointment_id = a.id;
      SELECT * INTO v_first FROM public.booking_messages m
       WHERE m.appointment_id = a.id AND m.side = 'business' AND m.kind IN ('text', 'offer') AND m.created_at > coalesce(l.chat_read_at, '-infinity'::timestamptz)
       ORDER BY m.created_at LIMIT 1;
      IF l.token IS NOT NULL AND v_first.id IS NOT NULL AND v_first.created_at <= now() - interval '10 minutes' THEN
        SELECT * INTO v_last FROM public.booking_messages m
         WHERE m.appointment_id = a.id AND m.side = 'business' AND m.kind IN ('text', 'offer')
         ORDER BY m.created_at DESC LIMIT 1;
        v_payload := jsonb_build_object(
          'audience', 'client',
          'from_name', coalesce(nullif(btrim(v_last.sender_name), ''), b.business_name, 'The business'),
          'business_name', b.business_name,
          'client_name', a.client_name,
          'service_name', coalesce((SELECT s.service_name FROM public.services s WHERE s.id = a.service_id), 'your booking'),
          'date', a.appointment_date,
          'time', to_char(a.appointment_time, 'HH24:MI'),
          'timezone', b.timezone,
          'chat', a.id,
          'link_token', l.token);
        v_phone := regexp_replace(coalesce(a.client_phone, ''), '\D', '', 'g');
        IF NOT v_wa OR (a.source <> 'whatsapp' AND NOT EXISTS (SELECT 1 FROM public.wa_contacts w WHERE w.phone = v_phone))
           OR EXISTS (SELECT 1 FROM public.wa_contacts w WHERE w.phone = v_phone AND w.stopped_at IS NOT NULL) THEN
          v_phone := NULL;
        END IF;
        IF v_phone ~ '^[0-9]{8,15}$' THEN
          INSERT INTO public.notification_queue (kind, channel, business_id, appointment_id, payload, dedupe_key)
          VALUES ('wa_client_chat_message', 'whatsapp', a.business_id, a.id,
                  v_payload || jsonb_build_object('phone', v_phone, 'event', 'chat_message', 'appointment_id', a.id,
                    'lang', coalesce((SELECT t.lang FROM public.wa_threads t WHERE t.phone = v_phone), 'en')),
                  'chat:guest:' || a.id || ':' || floor(extract(epoch FROM now()) / 21600)::bigint)
          ON CONFLICT (dedupe_key) DO NOTHING;
          IF FOUND THEN v_queued := v_queued + 1; END IF;
        ELSIF a.client_email IS NOT NULL THEN
          INSERT INTO public.notification_queue (kind, channel, recipient_email, business_id, appointment_id, payload, dedupe_key)
          VALUES ('chat_message', 'email', a.client_email, a.business_id, a.id, v_payload,
                  'chat:guest:' || a.id || ':' || floor(extract(epoch FROM now()) / 21600)::bigint)
          ON CONFLICT (dedupe_key) DO NOTHING;
          IF FOUND THEN v_queued := v_queued + 1; END IF;
        END IF;
      END IF;
    END IF;
  END LOOP;
  RETURN v_queued;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.chat_view(uuid, text, timestamptz) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.chat_post(uuid, text, uuid, text, text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.chat_info(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.chat_send(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.chat_info(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.chat_send(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.chat_info_link(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.chat_send_link(text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.chat_messages_link(text, timestamptz) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.chat_read_link(text) TO anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.chat_side(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.chat_side(uuid, uuid) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.chat_recipients(uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.chat_reach() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.chat_note_change() FROM PUBLIC, anon, authenticated;

NOTIFY pgrst, 'reload schema';

COMMIT;
