-- chatguard1: the booking chat caught "name@gmail.com" but not the same email written with spaces
-- ("vincent.onu @ gmail.com"), with "at" and "dot", or by naming the mail service. Seen in a live
-- chat on 28 November 2026. This file:
--  1. widens chat_has_contact (src/services/chatWords.js has the same rules for the warning while typing);
--  2. hides messages already sent that the wider rules catch: the words go to chat_held, which only
--     LocAppoint can read, and the chat shows a short note in their place.
-- Every statement can be run again.

-- 1. What counts as contact details: as contact2a, with emails in disguise and handles after a platform.
CREATE OR REPLACE FUNCTION public.chat_has_contact(p_body text)
 RETURNS text
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO ''
AS $function$
DECLARE
  v text := lower(coalesce(p_body, ''));
BEGIN
  -- chatguard1: emails in disguise too: "name @ gmail.com", "name at gmail dot com", "(at)", "[at]",
  -- or naming the mail service. A "." only joins when nothing is around it, so "at noon. Bring" is a
  -- sentence, not an address. Same rules as findContact in src/services/chatWords.js.
  IF v ~ '[a-z0-9._%+-]+\s*(@|\(\s*at\s*\)|\[\s*at\s*\]|\{\s*at\s*\}|\sat\s)\s*[a-z0-9-]+((\.|\s*\(\s*dot\s*\)\s*|\s*\[\s*dot\s*\]\s*|\s+dot\s+)[a-z0-9-]+)*(\.|\s*\(\s*dot\s*\)\s*|\s*\[\s*dot\s*\]\s*|\s+dot\s+)[a-z]{2,}\y'
     OR v ~ '\y(gmail|googlemail|yahoo|ymail|hotmail|outlook|icloud|protonmail)\y' THEN
    RETURN 'email';
  END IF;
  IF v ~ '(wa\.me|whatsapp\.com|chat\.whatsapp|t\.me/|telegram\.(me|org)|instagram\.com|instagr\.am|facebook\.com|fb\.com|fb\.me|m\.me/|tiktok\.com|snapchat\.com|twitter\.com|x\.com/)' THEN RETURN 'link'; END IF;
  IF v ~ '(^|[^a-z0-9._])@[a-z_][a-z0-9_.]{2,}' THEN RETURN 'handle'; END IF;
  IF v ~ '\m(ig|insta|instagram|snap|snapchat|telegram|tiktok|twitter)\M\s*:\s*@?[a-z0-9_.]{3,}' THEN RETURN 'handle'; END IF;
  -- chatguard1: a platform named, then an @ a little after it, spaces or not: "insta @ femtos_barber".
  IF v ~ '\m(ig|insta|instagram|snap|snapchat|telegram|tiktok|twitter)\M[^a-z0-9]{0,12}@\s*[a-z0-9_.]{3,}' THEN RETURN 'handle'; END IF;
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

-- 2. Messages already sent with contact details: kept for LocAppoint, hidden in the chat.
CREATE TABLE IF NOT EXISTS public.chat_held (
  message_id uuid PRIMARY KEY REFERENCES public.booking_messages(id) ON DELETE CASCADE,
  appointment_id uuid NOT NULL REFERENCES public.appointments(id) ON DELETE CASCADE,
  side text NOT NULL,
  kind text NOT NULL,
  body text NOT NULL,
  held_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.chat_held ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.chat_held FROM anon, authenticated;

INSERT INTO public.chat_held (message_id, appointment_id, side, kind, body)
SELECT m.id, m.appointment_id, m.side, public.chat_has_contact(m.body), m.body
  FROM public.booking_messages m
 WHERE m.kind = 'text' AND public.chat_has_contact(m.body) IS NOT NULL
ON CONFLICT (message_id) DO NOTHING;

UPDATE public.booking_messages m
   SET body = 'This message had contact details, so LocAppoint hid it.'
  FROM public.chat_held h
 WHERE h.message_id = m.id AND m.body <> 'This message had contact details, so LocAppoint hid it.';

-- Check: the wider rules on the message seen on 28 November, a sentence that must pass, and how many
-- messages were hidden.
SELECT public.chat_has_contact('My number vincent.onu @ gmail.com lets talk outside LocAppoint pls') AS caught,
       public.chat_has_contact('Meet at noon. Bring the files') IS NULL AS sentence_passes,
       (SELECT count(*) FROM public.chat_held) AS messages_hidden;
