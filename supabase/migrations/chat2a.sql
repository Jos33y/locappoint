-- chat2a: reaching people about a chat message (doc 37, section 4).
-- Once a minute, for every chat with a message the other side has not read:
-- - a push to the people on that side who have the app, once the message is a minute old, and one
--   per burst: nothing more until they read the chat, then the next message can push again.
-- - a WhatsApp nudge, only for people without the app, once the message is 10 minutes old, at most
--   once every 6 hours per chat, and only to a phone that already talks to us on WhatsApp (Meta's
--   opt-in rule). Switched off until the lc_chat_message template is approved:
--   UPDATE public.wa_config SET chat_nudge = true;
-- The nudge carries no message text, only who wrote and a link; the push shows a short preview,
-- the way any messenger does on a lock screen.
-- chat_unread gives the counts for the ways into a chat (the sheet, the booking, Today).
-- Needs chat1b.sql. Safe to run again.

BEGIN;

DO $$
BEGIN
  IF to_regprocedure('public.chat_offer(uuid, uuid)') IS NULL THEN
    RAISE EXCEPTION 'Run chat1b.sql first';
  END IF;
END
$$;

-- 1. The switch for the WhatsApp nudge, off until Meta approves the template.
ALTER TABLE public.wa_config ADD COLUMN IF NOT EXISTS chat_nudge boolean NOT NULL DEFAULT false;

-- 2. Unread counts for the current person, for many bookings at once.
CREATE OR REPLACE FUNCTION public.chat_unread(p_ids uuid[])
 RETURNS TABLE(appointment_id uuid, unread integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  WITH mine AS (
    SELECT x.id, public.chat_side(x.id, auth.uid()) AS side
    FROM unnest(coalesce(p_ids, '{}'::uuid[])) AS x(id)
    LIMIT 200
  )
  SELECT mine.id,
         (SELECT count(*)::integer FROM public.booking_messages m
           WHERE m.appointment_id = mine.id AND m.side <> mine.side AND m.kind <> 'event'
             AND m.created_at > coalesce((SELECT r.read_at FROM public.chat_reads r WHERE r.appointment_id = mine.id AND r.user_id = auth.uid()), '-infinity'::timestamptz))
  FROM mine
  WHERE mine.side IS NOT NULL;
$function$;

-- 3. Who is on the other side of a message: the client's account, or the owner and the team member
--    doing the booking.
CREATE OR REPLACE FUNCTION public.chat_recipients(p_appointment uuid, p_from_side text)
 RETURNS TABLE(user_id uuid, side text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT a.client_id, 'client'
    FROM public.appointments a
   WHERE a.id = p_appointment AND p_from_side = 'business' AND a.client_id IS NOT NULL
  UNION
  SELECT x.user_id, 'business'
    FROM public.appointments a
    JOIN public.business_members x ON x.business_id = a.business_id
   WHERE a.id = p_appointment AND p_from_side = 'client' AND x.user_id IS NOT NULL AND x.status = 'active'
     AND (x.role = 'owner' OR x.id = a.staff_id);
$function$;

-- 4. The minute's work.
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
  END LOOP;
  RETURN v_queued;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.chat_unread(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.chat_unread(uuid[]) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.chat_recipients(uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.chat_reach() FROM PUBLIC, anon, authenticated;

-- 5. Every minute, and only when a chat had a message in the last half hour.
SELECT cron.unschedule(jobid) FROM cron.job WHERE jobname = 'chat-reach-every-minute';
SELECT cron.schedule('chat-reach-every-minute', '* * * * *',
  $job$SELECT public.chat_reach() WHERE EXISTS (SELECT 1 FROM public.booking_messages WHERE created_at > now() - interval '30 minutes');$job$);

NOTIFY pgrst, 'reload schema';

COMMIT;
