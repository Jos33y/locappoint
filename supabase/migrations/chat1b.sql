-- chat1b: cards in the booking chat (doc 37). Two kinds join plain text:
-- - event: a line both sides see when the booking moves or is cancelled, written by the database
--   itself whichever screen it came from (the chat's card, the booking page, the sheet, WhatsApp).
-- - offer: "Book the real service", sent by the business: a service, its price and length; the
--   client sees its real free times and books in a tap.
-- The move and cancel cards themselves are drawn by the page from the existing rules; nothing new
-- decides a move or a refund here.
-- Needs chat1a.sql. Safe to run again.

BEGIN;

DO $$
BEGIN
  IF to_regclass('public.booking_messages') IS NULL THEN
    RAISE EXCEPTION 'Run chat1a.sql first';
  END IF;
END
$$;

-- 1. The kinds, and what a card carries.
ALTER TABLE public.booking_messages ADD COLUMN IF NOT EXISTS payload jsonb;
ALTER TABLE public.booking_messages DROP CONSTRAINT IF EXISTS booking_messages_kind_check;
ALTER TABLE public.booking_messages ADD CONSTRAINT booking_messages_kind_check CHECK (kind IN ('text', 'event', 'offer'));

-- 2. Moves and cancellations, told in the chat. Only for bookings that can have one (a client with an
--    account) and only once it was confirmed; a pending request that is declined has no chat.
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
  IF NEW.client_id IS NULL OR OLD.status NOT IN ('confirmed', 'completed', 'no_show') THEN RETURN NEW; END IF;
  IF NEW.status = 'cancelled' AND OLD.status <> 'cancelled' THEN
    v_side := coalesce(NEW.cancelled_by, 'business');
    v_kind := 'cancelled';
    v_body := CASE WHEN v_side = 'client' THEN coalesce(NEW.client_name, 'The client') || ' cancelled the booking.'
                   ELSE 'The business cancelled the booking.' END;
  ELSIF NEW.status = OLD.status AND (NEW.appointment_date, NEW.appointment_time) IS DISTINCT FROM (OLD.appointment_date, OLD.appointment_time) THEN
    -- Whoever made the change: the client's own account, or else the business side.
    v_side := CASE WHEN auth.uid() IS NOT NULL AND auth.uid() = NEW.client_id THEN 'client' ELSE 'business' END;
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

DROP TRIGGER IF EXISTS appointments_chat_note ON public.appointments;
CREATE TRIGGER appointments_chat_note
  AFTER UPDATE OF status, appointment_date, appointment_time ON public.appointments
  FOR EACH ROW EXECUTE FUNCTION public.chat_note_change();

-- 3. The business suggests the real service. Its own active service, not an extra, while the chat is open.
CREATE OR REPLACE FUNCTION public.chat_offer(p_appointment uuid, p_service uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  a public.appointments;
  b public.businesses;
  s public.services;
  v_name text;
  m public.booking_messages;
BEGIN
  IF public.chat_side(p_appointment, auth.uid()) IS DISTINCT FROM 'business' THEN
    RAISE EXCEPTION 'Only the business can suggest a service' USING ERRCODE = 'P0001';
  END IF;
  SELECT * INTO a FROM public.appointments WHERE id = p_appointment;
  IF a.status NOT IN ('confirmed', 'completed', 'no_show') OR now() >= public.chat_closes_at(a.id) THEN
    RAISE EXCEPTION 'This chat is closed.' USING ERRCODE = 'P0001';
  END IF;
  SELECT * INTO s FROM public.services WHERE id = p_service AND business_id = a.business_id AND is_active AND NOT coalesce(is_addon, false);
  IF s.id IS NULL THEN RAISE EXCEPTION 'That service is not on your page' USING ERRCODE = 'P0001'; END IF;
  SELECT * INTO b FROM public.businesses WHERE id = a.business_id;
  v_name := coalesce((SELECT x.display_name FROM public.business_members x
                       WHERE x.business_id = a.business_id AND x.user_id = auth.uid() AND x.status = 'active'
                       ORDER BY (x.role = 'owner') DESC LIMIT 1), b.business_name);
  INSERT INTO public.booking_messages (appointment_id, side, sender_user, sender_name, kind, body, payload)
  VALUES (a.id, 'business', auth.uid(), v_name, 'offer', 'Suggested: ' || s.service_name, jsonb_build_object(
    'service_id', s.id, 'service_name', s.service_name, 'price', s.price, 'duration_minutes', s.duration_minutes,
    'modes', to_jsonb(s.modes), 'business_id', b.id, 'slug', b.slug, 'currency', coalesce(b.currency, 'EUR'), 'timezone', b.timezone))
  RETURNING * INTO m;
  RETURN to_jsonb(m);
END;
$function$;

-- 4. The chat's header, as chat1a, now with the ids the cards need to find free times.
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
                WHERE m.appointment_id = a.id AND m.side <> v_side AND m.created_at > coalesce(v_read, '-infinity'::timestamptz))
  );
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.chat_offer(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.chat_offer(uuid, uuid) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.chat_note_change() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.chat_info(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.chat_info(uuid) TO authenticated;

NOTIFY pgrst, 'reload schema';

COMMIT;
