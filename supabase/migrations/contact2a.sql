-- contact2a: the booking chat keeps contact details out, and a business can choose to share its number
-- with one client, for one booking (doc 41, section 0). Every statement can be run again.

-- 1. What counts as contact details: phone numbers (also spelled out, in English or Portuguese, or split
--    by spaces and dashes), emails, @handles and links to WhatsApp, Telegram, Instagram, Facebook,
--    TikTok, Snapchat and X. Dates, clock times and prices are not. src/services/chatWords.js has the
--    same rules to warn while typing; this one decides.
CREATE OR REPLACE FUNCTION public.chat_has_contact(p_body text)
 RETURNS text
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO ''
AS $function$
DECLARE
  v text := lower(coalesce(p_body, ''));
BEGIN
  IF v ~ '[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}' THEN RETURN 'email'; END IF;
  IF v ~ '(wa\.me|whatsapp\.com|chat\.whatsapp|t\.me/|telegram\.(me|org)|instagram\.com|instagr\.am|facebook\.com|fb\.com|fb\.me|m\.me/|tiktok\.com|snapchat\.com|twitter\.com|x\.com/)' THEN RETURN 'link'; END IF;
  IF v ~ '(^|[^a-z0-9._])@[a-z_][a-z0-9_.]{2,}' THEN RETURN 'handle'; END IF;
  IF v ~ '\m(ig|insta|instagram|snap|snapchat|telegram|tiktok|twitter)\M\s*:\s*@?[a-z0-9_.]{3,}' THEN RETURN 'handle'; END IF;
  -- Seven or more numbers written as words is a number spelled out to get past this check.
  IF (SELECT count(*) FROM regexp_matches(v, '\m(zero|oh|nought|one|two|three|four|five|six|seven|eight|nine|um|uma|dois|duas|tres|três|quatro|cinco|seis|sete|oito|nove|double|triple)\M', 'g')) >= 7 THEN
    RETURN 'phone';
  END IF;
  -- Dates and clock times are not numbers to call: taken out before digits are joined up.
  v := regexp_replace(v, '\m\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}\M', ' ', 'g');
  v := regexp_replace(v, '\m\d{1,2}[:h.]\d{2}\M', ' ', 'g');
  -- Numbers written in words, in English and Portuguese, and "double eight".
  v := regexp_replace(v, '\m(zero|oh|nought)\M', '0', 'g');
  v := regexp_replace(v, '\m(one|um|uma)\M', '1', 'g');
  v := regexp_replace(v, '\m(two|dois|duas)\M', '2', 'g');
  v := regexp_replace(v, '\m(three|tres|três)\M', '3', 'g');
  v := regexp_replace(v, '\m(four|quatro)\M', '4', 'g');
  v := regexp_replace(v, '\m(five|cinco)\M', '5', 'g');
  v := regexp_replace(v, '\m(six|seis)\M', '6', 'g');
  v := regexp_replace(v, '\m(seven|sete)\M', '7', 'g');
  v := regexp_replace(v, '\m(eight|oito)\M', '8', 'g');
  v := regexp_replace(v, '\m(nine|nove)\M', '9', 'g');
  v := regexp_replace(v, '\mtriple\s*(\d)', '\1\1\1', 'g');
  v := regexp_replace(v, '\mdouble\s*(\d)', '\1\1', 'g');
  -- Digits split by spaces, dots, dashes or brackets are joined: 0803 123 4567 is one number.
  v := regexp_replace(v, '(\d)[\s.()_-]+(?=[\d+])', '\1', 'g');
  IF v ~ '\d{9,}' OR v ~ '\+\d{7,}' THEN RETURN 'phone'; END IF;
  RETURN NULL;
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.chat_has_contact(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.chat_has_contact(text) TO authenticated, service_role;

-- 2. Who shared their number in which booking, and when. One row per side per booking; never undone.
CREATE TABLE IF NOT EXISTS public.contact_shares (
  appointment_id uuid NOT NULL REFERENCES public.appointments(id) ON DELETE CASCADE,
  side text NOT NULL CHECK (side IN ('business', 'client')),
  shared_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  phone text NOT NULL,
  shared_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (appointment_id, side)
);
ALTER TABLE public.contact_shares ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.contact_shares FROM anon, authenticated;

-- 3. Posting a message: as chat2c, now refusing contact details.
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
  -- chat2c: a client the business has blocked can no longer write here. Neutral words, as the rest
  -- of blocking says it: never the word "blocked".
  IF p_side = 'client' AND public.client_is_blocked(a.business_id, a.client_id, a.client_email, a.client_phone) THEN
    RAISE EXCEPTION 'This chat is closed. Write to us from the booking if you need help.' USING ERRCODE = 'P0001';
  END IF;
  IF length(v_body) = 0 THEN RAISE EXCEPTION 'Write a message first' USING ERRCODE = 'P0001'; END IF;
  IF length(v_body) > 2000 THEN RAISE EXCEPTION 'Keep it under 2000 characters' USING ERRCODE = 'P0001'; END IF;
  -- contact2a: no phone numbers, emails, handles or links to other apps. Nothing is sent or edited.
  IF public.chat_has_contact(v_body) IS NOT NULL THEN
    RAISE EXCEPTION 'Phone numbers, emails and links to other apps can''t be sent here. It keeps both of you safe, and nothing leaves LocAppoint.' USING ERRCODE = 'P0001';
  END IF;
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

-- 4. The owner shares the business number with this client: a confirmed booking whose chat is open.
--    It arrives in the chat as a note with the number, which the client can call or message.
CREATE OR REPLACE FUNCTION public.chat_share_number(p_appointment uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  a public.appointments;
  b public.businesses;
  m public.booking_messages;
BEGIN
  SELECT * INTO a FROM public.appointments WHERE id = p_appointment;
  SELECT * INTO b FROM public.businesses WHERE id = a.business_id;
  IF a.id IS NULL OR b.user_id IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'Only the owner can share the business number' USING ERRCODE = 'P0001';
  END IF;
  IF a.status <> 'confirmed' OR now() >= public.chat_closes_at(a.id) THEN
    RAISE EXCEPTION 'You can share your number once the booking is confirmed, while its chat is open' USING ERRCODE = 'P0001';
  END IF;
  IF length(regexp_replace(coalesce(b.phone, ''), '\D', '', 'g')) < 7 THEN
    RAISE EXCEPTION 'Add your phone on Your business first' USING ERRCODE = 'P0001';
  END IF;
  IF EXISTS (SELECT 1 FROM public.contact_shares WHERE appointment_id = a.id AND side = 'business') THEN
    RAISE EXCEPTION 'Your number is already shared in this booking' USING ERRCODE = 'P0001';
  END IF;
  INSERT INTO public.contact_shares (appointment_id, side, shared_by, phone) VALUES (a.id, 'business', auth.uid(), b.phone);
  INSERT INTO public.booking_messages (appointment_id, side, sender_user, sender_name, kind, body, payload)
  VALUES (a.id, 'business', auth.uid(), b.business_name, 'event', b.business_name || ' shared their number: ' || b.phone,
          jsonb_build_object('event', 'number', 'side', 'business', 'phone', b.phone))
  RETURNING * INTO m;
  RETURN to_jsonb(m);
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.chat_share_number(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.chat_share_number(uuid) TO authenticated;

-- 5. The chat's header: as chat2c, with whether the number is shared, and the number for the owner.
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
    -- contact2a: whether the business has shared its number in this booking, and the number it would
    -- share (only ever to the business side itself).
    'number_shared', EXISTS (SELECT 1 FROM public.contact_shares cs WHERE cs.appointment_id = a.id AND cs.side = 'business'),
    'my_number', CASE WHEN v_side = 'business' THEN b.phone END,
    'unread', (SELECT count(*) FROM public.booking_messages m
                WHERE m.appointment_id = a.id AND m.side <> v_side AND m.kind <> 'event' AND m.created_at > coalesce(p_read, '-infinity'::timestamptz))
  );
END;
$function$;
