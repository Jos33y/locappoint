-- waweb1 (doc 43, decided 26 November 2026): a client who books on the website can ask for the
-- confirmation, any change and the reminders on WhatsApp too, at the number on the booking. Off until
-- Meta approves the lc_web_* templates (they carry the change or cancel link, because the WhatsApp
-- assistant cannot see website bookings): then UPDATE public.wa_config SET web_optin = true.
-- The two live functions are patched in place, not retyped: the change is one condition each, and the
-- patch stops with an error if the line it expects is not there. Safe to run twice.

BEGIN;

-- 1. The consent, on the booking it was given for.
ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS wa_opt_in boolean NOT NULL DEFAULT false;
ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS wa_opt_in_at timestamptz;
ALTER TABLE public.wa_config ADD COLUMN IF NOT EXISTS web_optin boolean NOT NULL DEFAULT false;

-- 2. send_booking_notice: WhatsApp news for WhatsApp bookings, and now for website bookings that asked.
DO $patch$
DECLARE
  v_def text := pg_get_functiondef('public.send_booking_notice(public.appointments, text, text, text)'::regprocedure);
BEGIN
  IF position('a.source = ''whatsapp'' OR a.wa_opt_in' IN v_def) = 0 THEN
    IF position('IF a.source = ''whatsapp'' THEN' IN v_def) = 0 THEN
      RAISE EXCEPTION 'waweb1: send_booking_notice has changed; the WhatsApp line was not found. Nothing was changed.';
    END IF;
    EXECUTE replace(v_def, 'IF a.source = ''whatsapp'' THEN', 'IF a.source = ''whatsapp'' OR a.wa_opt_in THEN');
  END IF;
END
$patch$;

-- 3. wa_client_notice: lets an opted-in website booking through, and marks it, so the message uses the
-- website templates with the link instead of "reply here".
DO $patch$
DECLARE
  v_def text := pg_get_functiondef('public.wa_client_notice(public.appointments, text, jsonb, text)'::regprocedure);
BEGIN
  IF position('NOT a.wa_opt_in' IN v_def) = 0 THEN
    IF position('IF a.source <> ''whatsapp'' OR v_phone' IN v_def) = 0 OR position('jsonb_build_object(''phone'', v_phone,' IN v_def) = 0 THEN
      RAISE EXCEPTION 'waweb1: wa_client_notice has changed; the lines it patches were not found. Nothing was changed.';
    END IF;
    v_def := replace(v_def, 'IF a.source <> ''whatsapp'' OR v_phone', 'IF (a.source <> ''whatsapp'' AND NOT a.wa_opt_in) OR v_phone');
    v_def := replace(v_def, 'jsonb_build_object(''phone'', v_phone,', 'jsonb_build_object(''web'', a.source <> ''whatsapp'', ''phone'', v_phone,');
    EXECUTE v_def;
  END IF;
END
$patch$;
REVOKE EXECUTE ON FUNCTION public.wa_client_notice(public.appointments, text, jsonb, text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.send_booking_notice(public.appointments, text, text, text) FROM PUBLIC, anon, authenticated;

-- 4. Whether the booking sheet offers it: WhatsApp live and the website templates approved.
CREATE OR REPLACE FUNCTION public.wa_web_optin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT coalesce((SELECT c.live AND c.web_optin FROM public.wa_config c WHERE c.id = 1), false)
$$;
REVOKE EXECUTE ON FUNCTION public.wa_web_optin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.wa_web_optin() TO anon, authenticated;

-- 5. The client says yes, right after booking on the website. Only for a website booking made in the
-- last 30 minutes, once, to the number already on it (never a new one). The news so far goes out now;
-- a booking still waiting for its payment gets it when the payment lands.
CREATE OR REPLACE FUNCTION public.booking_wa_opt_in(p_appointment uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  a public.appointments;
BEGIN
  IF NOT public.wa_web_optin() THEN
    RETURN false;
  END IF;
  UPDATE public.appointments x
     SET wa_opt_in = true, wa_opt_in_at = now()
   WHERE x.id = p_appointment AND x.source = 'web' AND NOT x.wa_opt_in
     AND x.created_at > now() - interval '30 minutes'
     AND regexp_replace(coalesce(x.client_phone, ''), '\D', '', 'g') ~ '^[0-9]{8,15}$'
  RETURNING x.* INTO a;
  IF a.id IS NULL THEN
    RETURN false;
  END IF;
  IF coalesce(a.payment_status, '') NOT IN ('awaiting', 'failed') AND a.status IN ('pending', 'confirmed') THEN
    PERFORM public.wa_client_notice(a, CASE a.status WHEN 'confirmed' THEN 'booking_confirmed' ELSE 'booking_requested' END,
                                    public.booking_notice_payload(a), 'optin:' || a.id);
  END IF;
  RETURN true;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.booking_wa_opt_in(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.booking_wa_opt_in(uuid) TO anon, authenticated;

NOTIFY pgrst, 'reload schema';

COMMIT;

-- Check (expect: true, true, false until the templates are approved):
-- SELECT position('a.wa_opt_in' IN pg_get_functiondef('public.send_booking_notice(public.appointments, text, text, text)'::regprocedure)) > 0,
--        position('NOT a.wa_opt_in' IN pg_get_functiondef('public.wa_client_notice(public.appointments, text, jsonb, text)'::regprocedure)) > 0,
--        public.wa_web_optin();
