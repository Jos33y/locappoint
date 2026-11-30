-- ring1: a call through LocAppoint rings in every LocAppoint tab the person called has open, on any
-- page: "Ana is calling" with Answer and Not now and a soft ring. It stops on every tab and device
-- when they or someone on their side answers, when they press Not now, when the caller hangs up, or
-- after 45 seconds. Unanswered (hung up or 45 seconds), it leaves "Missed call" in the bell.
-- Needs contact2d.sql. Safe to run again.

BEGIN;

-- 1. One row per person rung. Each person reads only their own; the browser listens for them.
CREATE TABLE IF NOT EXISTS public.call_rings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  appointment_id uuid NOT NULL REFERENCES public.appointments(id) ON DELETE CASCADE,
  recipient_user uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  side text NOT NULL CHECK (side IN ('client', 'business')),
  from_side text NOT NULL CHECK (from_side IN ('client', 'business')),
  from_name text NOT NULL,
  service_name text,
  at_time text,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT now() + interval '45 seconds',
  ended_at timestamptz,
  end_reason text CHECK (end_reason IN ('answered', 'declined', 'cancelled', 'expired'))
);
CREATE UNIQUE INDEX IF NOT EXISTS call_rings_one_live ON public.call_rings (appointment_id, recipient_user) WHERE ended_at IS NULL;
CREATE INDEX IF NOT EXISTS call_rings_live ON public.call_rings (expires_at) WHERE ended_at IS NULL;
CREATE INDEX IF NOT EXISTS call_rings_mine ON public.call_rings (recipient_user, created_at DESC);

ALTER TABLE public.call_rings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.call_rings FROM anon, authenticated;
GRANT SELECT ON public.call_rings TO authenticated;
DROP POLICY IF EXISTS call_rings_read_own ON public.call_rings;
CREATE POLICY call_rings_read_own ON public.call_rings
  FOR SELECT TO authenticated
  USING (recipient_user = auth.uid());

-- Live: realtime only sends a person the rows the policy above lets them read.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime')
     AND NOT EXISTS (SELECT 1 FROM pg_publication_tables
                      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'call_rings') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.call_rings;
  END IF;
END;
$$;

-- 2. A ring: as contact2d, and now a row per person rung.
CREATE OR REPLACE FUNCTION public.call_ring(p_appointment uuid, p_from text)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  a public.appointments;
  b public.businesses;
  r record;
  v_name text;
  v_slot bigint := floor(extract(epoch FROM now()) / 120)::bigint;
  v_queued integer := 0;
  v_service text;
  v_time text;
BEGIN
  IF p_from NOT IN ('client', 'business') THEN RETURN 0; END IF;
  SELECT * INTO a FROM public.appointments WHERE id = p_appointment;
  IF a.id IS NULL OR a.status <> 'confirmed' THEN RETURN 0; END IF;
  SELECT * INTO b FROM public.businesses WHERE id = a.business_id;
  v_name := CASE WHEN p_from = 'client' THEN coalesce(nullif(trim(a.client_name), ''), 'Your client')
                 ELSE coalesce((SELECT s.display_name FROM public.business_members s WHERE s.id = a.staff_id), b.business_name) END;

  IF NOT EXISTS (SELECT 1 FROM public.booking_messages m
                  WHERE m.appointment_id = a.id AND m.kind = 'event' AND m.side = p_from
                    AND m.payload->>'event' = 'call' AND m.created_at > now() - interval '2 minutes') THEN
    INSERT INTO public.booking_messages (appointment_id, side, sender_name, kind, body, payload)
    VALUES (a.id, p_from, v_name, 'event', v_name || ' called through LocAppoint',
            jsonb_build_object('event', 'call', 'side', p_from));
  END IF;

  v_service := coalesce((SELECT s.service_name FROM public.services s WHERE s.id = a.service_id), 'your booking');
  v_time := to_char(a.appointment_time, 'HH24:MI');

  FOR r IN SELECT * FROM public.chat_recipients(a.id, p_from) LOOP
    -- ring1: the call rings in every LocAppoint tab the person has open, for 45 seconds. Calling
    -- again while it rings keeps it ringing; it never rings twice at once.
    CONTINUE WHEN r.user_id IS NULL;
    UPDATE public.call_rings c SET expires_at = now() + interval '45 seconds'
     WHERE c.appointment_id = a.id AND c.recipient_user = r.user_id AND c.ended_at IS NULL;
    IF NOT FOUND THEN
      INSERT INTO public.call_rings (appointment_id, recipient_user, side, from_side, from_name, service_name, at_time)
      VALUES (a.id, r.user_id, r.side, p_from, v_name, v_service, v_time);
    END IF;

    CONTINUE WHEN NOT EXISTS (SELECT 1 FROM public.push_tokens t JOIN public.users u ON u.id = t.user_id
                               WHERE t.user_id = r.user_id AND u.push_enabled);
    INSERT INTO public.notification_queue (kind, channel, recipient_user, business_id, appointment_id, payload, dedupe_key)
    VALUES ('visit_call', 'push', r.user_id, a.business_id, a.id,
            jsonb_build_object('audience', r.side, 'from_name', v_name, 'business_name', b.business_name,
                               'service_name', v_service,
                               'time', v_time, 'call', a.id),
            'ring:' || a.id || ':' || r.user_id || ':' || v_slot)
    ON CONFLICT (dedupe_key) DO NOTHING;
    IF FOUND THEN v_queued := v_queued + 1; END IF;
  END LOOP;
  RETURN v_queued;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.call_ring(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.call_ring(uuid, text) TO service_role;

-- 3. A missed call in the bell, once per ring, for a person with a LocAppoint account.
CREATE OR REPLACE FUNCTION public.call_ring_missed(p_ring uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  c public.call_rings;
  a public.appointments;
  b public.businesses;
BEGIN
  SELECT * INTO c FROM public.call_rings WHERE id = p_ring;
  IF c.id IS NULL OR c.end_reason NOT IN ('cancelled', 'expired') THEN RETURN false; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.users u WHERE u.id = c.recipient_user) THEN RETURN false; END IF;
  SELECT * INTO a FROM public.appointments WHERE id = c.appointment_id;
  SELECT * INTO b FROM public.businesses WHERE id = a.business_id;
  INSERT INTO public.inbox (user_id, audience, kind, business_id, appointment_id, payload, dedupe_key)
  VALUES (c.recipient_user, c.side, 'call_missed', a.business_id, a.id,
          jsonb_build_object('from_name', c.from_name, 'client_name', a.client_name, 'business_name', b.business_name,
                             'service_name', c.service_name, 'date', a.appointment_date, 'time', c.at_time,
                             'called_at', c.created_at),
          'missed:' || c.id)
  ON CONFLICT (dedupe_key) DO NOTHING;
  RETURN FOUND;
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.call_ring_missed(uuid) FROM PUBLIC, anon, authenticated;

-- 4. The server ends the rings on one side of a booking: 'answered' when someone on that side joins
--    the call, 'cancelled' when the caller hangs up before anyone did.
CREATE OR REPLACE FUNCTION public.call_ring_stop(p_appointment uuid, p_side text, p_reason text)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_id uuid;
  v_count integer := 0;
BEGIN
  IF p_side NOT IN ('client', 'business') OR p_reason NOT IN ('answered', 'cancelled') THEN RETURN 0; END IF;
  FOR v_id IN
    UPDATE public.call_rings c SET ended_at = now(), end_reason = p_reason
     WHERE c.appointment_id = p_appointment AND c.side = p_side AND c.ended_at IS NULL
    RETURNING c.id
  LOOP
    v_count := v_count + 1;
    PERFORM public.call_ring_missed(v_id);
  END LOOP;
  RETURN v_count;
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.call_ring_stop(uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.call_ring_stop(uuid, text, text) TO service_role;

-- 5. The person rung, from their own tab: Not now ends their ring; Answer ends the ring for everyone
--    on their side, as the call opens.
CREATE OR REPLACE FUNCTION public.call_ring_end(p_ring uuid, p_reason text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  c public.call_rings;
BEGIN
  IF p_reason NOT IN ('answered', 'declined') THEN RETURN false; END IF;
  SELECT * INTO c FROM public.call_rings WHERE id = p_ring AND recipient_user = auth.uid();
  IF c.id IS NULL OR c.ended_at IS NOT NULL THEN RETURN false; END IF;
  IF p_reason = 'declined' THEN
    UPDATE public.call_rings SET ended_at = now(), end_reason = 'declined' WHERE id = c.id;
  ELSE
    UPDATE public.call_rings x SET ended_at = now(), end_reason = 'answered'
     WHERE x.appointment_id = c.appointment_id AND x.side = c.side AND x.ended_at IS NULL;
  END IF;
  RETURN true;
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.call_ring_end(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.call_ring_end(uuid, text) TO authenticated;

-- 6. Every minute, while anything rings: rings past their 45 seconds end as missed calls. The tab
--    stops ringing by itself at 45 seconds; this is what puts it in the bell.
CREATE OR REPLACE FUNCTION public.call_rings_sweep()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_id uuid;
  v_count integer := 0;
BEGIN
  FOR v_id IN
    UPDATE public.call_rings c SET ended_at = c.expires_at, end_reason = 'expired'
     WHERE c.ended_at IS NULL AND c.expires_at < now()
    RETURNING c.id
  LOOP
    v_count := v_count + 1;
    PERFORM public.call_ring_missed(v_id);
  END LOOP;
  RETURN v_count;
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.call_rings_sweep() FROM PUBLIC, anon, authenticated;

SELECT cron.unschedule(jobid) FROM cron.job WHERE jobname = 'call-rings-sweep';
SELECT cron.schedule('call-rings-sweep', '* * * * *',
  $job$SELECT public.call_rings_sweep() WHERE EXISTS (SELECT 1 FROM public.call_rings WHERE ended_at IS NULL);$job$);

NOTIFY pgrst, 'reload schema';

COMMIT;
