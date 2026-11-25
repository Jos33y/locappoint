-- chat2c: trust in the booking chat (doc 37, sections 4 and 5).
-- - Either side can report a problem from the chat, and choose to let Support read that chat. Without
--   that choice Support cannot read it; with it, every read is logged (who, when, which ticket).
-- - The owner can block the client from the chat, through the existing block (reason required,
--   reviewed by Locappoint). A blocked client can no longer write in that business's chats; they
--   see a neutral "closed", never the word "blocked".
-- Needs chat2b.sql. Safe to run again.

BEGIN;

DO $$
BEGIN
  IF to_regprocedure('public.chat_info_link(text)') IS NULL THEN
    RAISE EXCEPTION 'Run chat2b.sql first';
  END IF;
END
$$;

-- 1. The reporter's choice, and the log of every read.
ALTER TABLE public.support_tickets ADD COLUMN IF NOT EXISTS chat_shared_at timestamptz;

CREATE TABLE IF NOT EXISTS public.chat_access_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id uuid NOT NULL REFERENCES public.support_tickets(id) ON DELETE CASCADE,
  appointment_id uuid NOT NULL REFERENCES public.appointments(id) ON DELETE CASCADE,
  admin_user uuid REFERENCES public.users(id) ON DELETE SET NULL,
  read_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS chat_access_log_ticket ON public.chat_access_log (ticket_id, read_at DESC);
ALTER TABLE public.chat_access_log ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.chat_access_log FROM anon, authenticated;

-- 2. Sharing a chat with a report: only the person who made the report, only for that booking's chat.
CREATE OR REPLACE FUNCTION public.chat_share(p_ticket uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  t public.support_tickets;
BEGIN
  SELECT * INTO t FROM public.support_tickets WHERE id = p_ticket;
  IF t.id IS NULL OR t.appointment_id IS NULL OR t.user_id IS DISTINCT FROM auth.uid()
     OR public.chat_side(t.appointment_id, auth.uid()) IS NULL THEN
    RETURN false;
  END IF;
  UPDATE public.support_tickets SET chat_shared_at = coalesce(chat_shared_at, now()) WHERE id = t.id;
  RETURN true;
END;
$function$;

CREATE OR REPLACE FUNCTION public.chat_share_link(p_token text, p_ticket uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  l public.booking_links;
BEGIN
  SELECT * INTO l FROM public.booking_links WHERE token = p_token AND length(p_token) >= 32;
  IF l.appointment_id IS NULL THEN RETURN false; END IF;
  UPDATE public.support_tickets SET chat_shared_at = coalesce(chat_shared_at, now())
   WHERE id = p_ticket AND appointment_id = l.appointment_id AND side = 'client';
  RETURN FOUND;
END;
$function$;

-- 3. Support reads a shared chat. Admins only, only when shared, and every read is written down.
CREATE OR REPLACE FUNCTION public.admin_ticket_chat(p_ticket uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  t public.support_tickets;
  v_root public.support_tickets;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admins only' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO t FROM public.support_tickets WHERE id = p_ticket;
  -- A report joined to an earlier one shares through either.
  SELECT * INTO v_root FROM public.support_tickets WHERE id = coalesce(t.parent_id, t.id);
  IF t.id IS NULL OR t.appointment_id IS NULL
     OR NOT EXISTS (SELECT 1 FROM public.support_tickets x
                     WHERE x.appointment_id = t.appointment_id AND x.chat_shared_at IS NOT NULL
                       AND (x.id = t.id OR x.id = v_root.id OR x.parent_id = v_root.id)) THEN
    RETURN jsonb_build_object('shared', false);
  END IF;
  INSERT INTO public.chat_access_log (ticket_id, appointment_id, admin_user) VALUES (t.id, t.appointment_id, auth.uid());
  RETURN jsonb_build_object(
    'shared', true,
    'messages', (SELECT coalesce(jsonb_agg(jsonb_build_object('side', m.side, 'name', m.sender_name, 'kind', m.kind, 'body', m.body, 'at', m.created_at)
                                ORDER BY m.created_at), '[]'::jsonb)
                   FROM public.booking_messages m WHERE m.appointment_id = t.appointment_id),
    'reads', (SELECT coalesce(jsonb_agg(jsonb_build_object('at', r.read_at, 'by', coalesce(u.full_name, u.email)) ORDER BY r.read_at DESC), '[]'::jsonb)
                FROM public.chat_access_log r LEFT JOIN public.users u ON u.id = r.admin_user
               WHERE r.appointment_id = t.appointment_id));
END;
$function$;

-- 4. Blocking reaches the chat: as chat2b, with a blocked client unable to write.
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
    'unread', (SELECT count(*) FROM public.booking_messages m
                WHERE m.appointment_id = a.id AND m.side <> v_side AND m.kind <> 'event' AND m.created_at > coalesce(p_read, '-infinity'::timestamptz))
  );
END;
$function$;

-- The header, as chat2b, saying whether the reader owns the business.
CREATE OR REPLACE FUNCTION public.chat_info(p_appointment uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT CASE WHEN s.side IS NULL THEN jsonb_build_object('error', 'not_yours')
              ELSE public.chat_view(p_appointment, s.side,
                     (SELECT r.read_at FROM public.chat_reads r WHERE r.appointment_id = p_appointment AND r.user_id = auth.uid()))
                   -- chat2c: only an owner can block a client.
                   || jsonb_build_object('is_owner', EXISTS (SELECT 1 FROM public.appointments a JOIN public.business_members x ON x.business_id = a.business_id
                                                             WHERE a.id = p_appointment AND x.user_id = auth.uid() AND x.status = 'active' AND x.role = 'owner')) END
  FROM (SELECT public.chat_side(p_appointment, auth.uid()) AS side) s;
$function$;

REVOKE EXECUTE ON FUNCTION public.chat_share(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.chat_info(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.chat_info(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.chat_share(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.chat_share_link(text, uuid) TO anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.admin_ticket_chat(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_ticket_chat(uuid) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.chat_post(uuid, text, uuid, text, text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.chat_view(uuid, text, timestamptz) FROM PUBLIC, anon, authenticated;

-- 5. The log follows the chat: gone with it, 90 days after the chat closed.
CREATE OR REPLACE FUNCTION public.chat_access_tidy()
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  DELETE FROM public.chat_access_log r
   WHERE NOT EXISTS (SELECT 1 FROM public.booking_messages m WHERE m.appointment_id = r.appointment_id)
     AND r.read_at < now() - interval '30 days';
$function$;
REVOKE EXECUTE ON FUNCTION public.chat_access_tidy() FROM PUBLIC, anon, authenticated;
SELECT cron.unschedule(jobid) FROM cron.job WHERE jobname = 'chat-access-tidy';
SELECT cron.schedule('chat-access-tidy', '41 3 * * *', 'SELECT public.chat_access_tidy()');

NOTIFY pgrst, 'reload schema';

COMMIT;
