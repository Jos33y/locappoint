-- fix0: puts back what running pay-at-booking.sql a second time undid (doc 40, 24 November 2026).
--   1. send_booking_notice as agent.sql left it, with the agent-4.sql rule: WhatsApp bookings get their
--      booking news on WhatsApp, and emails when they gave an email.
--   2. booking_notice_payload and booking_by_link as formats-groups.sql left them: join link, where it
--      happens, the client's address for the business, the group size.
--   3. payment_terms: the Lagos client fee bands (lagos-fee.sql) and the VAT on the business fee
--      (fees-model-b.sql) together. The VAT rate itself is data, market_rules.business_fee_vat_pct.
--   4. The every-minute payments job also retries saved-card clean-ups again (card-cleanup.sql).
--   5. The two old overloads pay-at-booking.sql brought back are dropped; nothing calls them.
-- Safe to run again.

BEGIN;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'market_rules' AND column_name = 'client_fee_bands')
     OR NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'market_rules' AND column_name = 'business_fee_vat_pct')
     OR to_regprocedure('public.client_fee_of(jsonb, numeric, numeric, numeric, numeric, text)') IS NULL
     OR to_regprocedure('public.wa_client_notice(public.appointments, text, jsonb, text)') IS NULL
     OR to_regclass('public.payment_cleanup') IS NULL THEN
    RAISE EXCEPTION 'fix0 expects lagos-fee.sql, fees-model-b.sql, agent.sql and card-cleanup.sql to have run; nothing changed';
  END IF;
END
$$;

-- 1.
CREATE OR REPLACE FUNCTION public.send_booking_notice(a appointments, p_audience text, p_kind text, p_key text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_payload jsonb := public.booking_notice_payload(a);
  r record;
BEGIN
  -- A held time is not a booking yet: no email, bell or reminder until the payment arrives.
  IF a.payment_status IN ('awaiting', 'failed') THEN
    RETURN;
  END IF;
  -- Extras ride along in the service name, so every email and bell item shows the whole booking.
  IF jsonb_array_length(coalesce(a.addons, '[]')) > 0 THEN
    v_payload := v_payload || jsonb_build_object(
      'service_name', concat_ws(' + ', v_payload->>'service_name', (SELECT string_agg(x->>'name', ' + ') FROM jsonb_array_elements(a.addons) x)));
  END IF;
  IF p_audience = 'client' THEN
    IF a.client_id IS NOT NULL AND EXISTS (SELECT 1 FROM public.users u WHERE u.id = a.client_id) THEN
      INSERT INTO public.inbox (user_id, audience, kind, business_id, appointment_id, payload, dedupe_key)
      VALUES (a.client_id, 'client', p_kind, a.business_id, a.id, v_payload, p_kind || ':client:' || a.client_id || ':' || p_key)
      ON CONFLICT (dedupe_key) DO NOTHING;
    END IF;
    IF a.client_email IS NOT NULL AND (a.client_id IS NOT NULL OR a.source IN ('web', 'whatsapp')) THEN
      INSERT INTO public.notification_queue (kind, recipient_user, recipient_email, business_id, appointment_id, payload, dedupe_key)
      VALUES (
        p_kind,
        CASE WHEN EXISTS (SELECT 1 FROM public.users u WHERE u.id = a.client_id) THEN a.client_id END,
        a.client_email, a.business_id, a.id,
        v_payload || jsonb_build_object('audience', 'client'),
        p_kind || ':client:email:' || lower(a.client_email) || ':' || p_key
      )
      ON CONFLICT (dedupe_key) DO NOTHING;
    END IF;
    -- Booked on WhatsApp: the same news on WhatsApp too.
    IF a.source = 'whatsapp' THEN
      PERFORM public.wa_client_notice(a, p_kind, v_payload, p_key);
    END IF;
    RETURN;
  END IF;

  FOR r IN
    SELECT DISTINCT ON (x.user_id) x.user_id, au.email, (pu.id IS NOT NULL) AS has_profile
      FROM (
        SELECT b.user_id FROM public.businesses b WHERE b.id = a.business_id
        UNION ALL
        SELECT m.user_id FROM public.business_members m
         WHERE m.id = a.staff_id AND m.status = 'active' AND m.user_id IS NOT NULL
      ) x
      LEFT JOIN auth.users au ON au.id = x.user_id
      LEFT JOIN public.users pu ON pu.id = x.user_id
     WHERE x.user_id IS NOT NULL
  LOOP
    IF r.has_profile THEN
      INSERT INTO public.inbox (user_id, audience, kind, business_id, appointment_id, payload, dedupe_key)
      VALUES (r.user_id, 'business', p_kind, a.business_id, a.id, v_payload, p_kind || ':business:' || r.user_id || ':' || p_key)
      ON CONFLICT (dedupe_key) DO NOTHING;
    END IF;
    IF r.email IS NOT NULL THEN
      INSERT INTO public.notification_queue (kind, recipient_user, recipient_email, business_id, appointment_id, payload, dedupe_key)
      VALUES (
        p_kind,
        CASE WHEN r.has_profile THEN r.user_id END,
        r.email, a.business_id, a.id,
        v_payload || jsonb_build_object('audience', 'business'),
        p_kind || ':business:email:' || r.user_id || ':' || p_key
      )
      ON CONFLICT (dedupe_key) DO NOTHING;
    END IF;
  END LOOP;
END;
$function$;

-- 2.
CREATE OR REPLACE FUNCTION public.booking_notice_payload(a appointments)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT jsonb_build_object(
    'business_name', b.business_name,
    'slug', b.slug,
    'address', b.address,
    'city', b.city,
    'country', b.country,
    'timezone', b.timezone,
    'business_phone', b.phone,
    'business_whatsapp', b.whatsapp,
    'auto_confirm', b.auto_confirm,
    'cancel_cutoff_minutes', b.cancel_cutoff_minutes,
    'service_name', s.service_name || CASE WHEN a.people > 1 THEN ' for ' || a.people || ' people' ELSE '' END,
    'people', a.people,
    'staff_name', m.display_name,
    'date', a.appointment_date,
    'time', to_char(a.appointment_time, 'HH24:MI'),
    'duration_minutes', a.duration_minutes,
    'price', a.price,
    'status', a.status,
    'client_name', a.client_name,
    'client_phone', a.client_phone,
    'notes', a.notes,
    'cancelled_by', a.cancelled_by,
    'moved_from', to_char(a.rescheduled_from, 'YYYY-MM-DD"T"HH24:MI'),
    'has_account', a.client_id IS NOT NULL,
    'manage_token', (SELECT l.token FROM public.booking_links l WHERE l.appointment_id = a.id),
    'payment_status', a.payment_status,
    'total', a.total,
    'client_fee', a.client_fee,
    'currency', a.currency,
    'refund', (SELECT sum(f.amount) FROM public.payment_refunds f WHERE f.appointment_id = a.id AND f.status <> 'failed'),
    'mode', a.mode,
    'meeting_url', CASE WHEN a.mode = 'online' THEN coalesce(a.meeting_url, b.meeting_url) END,
    'client_zone', a.client_zone,
    'travel_fee', a.travel_fee,
    -- The address goes to the business only once it has confirmed the visit.
    'client_address', CASE WHEN a.mode = 'at_client' AND a.status IN ('confirmed', 'completed') THEN a.client_address END,
    'client_landmark', CASE WHEN a.mode = 'at_client' AND a.status IN ('confirmed', 'completed') THEN a.client_landmark END
  )
    FROM public.businesses b
    LEFT JOIN public.services s ON s.id = a.service_id
    LEFT JOIN public.business_members m ON m.id = a.staff_id
   WHERE b.id = a.business_id;
$function$;

CREATE OR REPLACE FUNCTION public.booking_by_link(p_token text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT jsonb_build_object(
    'id', a.id,
    'status', a.status,
    'appointment_date', a.appointment_date,
    'appointment_time', a.appointment_time,
    'duration_minutes', a.duration_minutes,
    'price', a.price,
    'notes', a.notes,
    'client_name', a.client_name,
    'client_email', a.client_email,
    'cancelled_by', a.cancelled_by,
    'rescheduled_from', a.rescheduled_from,
    'service_id', a.service_id,
    'has_account', a.client_id IS NOT NULL,
    'mode', a.mode,
    'people', a.people,
    'meeting_url', CASE WHEN a.mode = 'online' AND a.status = 'confirmed' THEN coalesce(a.meeting_url, b.meeting_url) END,
    'client_address', a.client_address,
    'client_landmark', a.client_landmark,
    'client_zone', a.client_zone,
    'travel_fee', a.travel_fee,
    'payment_status', a.payment_status,
    'total', a.total,
    'client_fee', a.client_fee,
    'currency', a.currency,
    'refund', (SELECT sum(f.amount) FROM public.payment_refunds f WHERE f.appointment_id = a.id AND f.status <> 'failed'),
    'policy', (SELECT jsonb_build_object('free_hours', r.free_cancel_hours, 'keep_pct', r.late_cancel_fee_max_pct)
                 FROM public.market_rules r WHERE r.market = b.market),
    'services', jsonb_build_object('id', s.id, 'service_name', s.service_name, 'duration_minutes', s.duration_minutes, 'price', s.price,
                                   'max_people', s.max_people, 'price_per', s.price_per, 'extra_person_minutes', s.extra_person_minutes),
    'businesses', jsonb_build_object(
      'id', b.id, 'business_name', b.business_name, 'slug', b.slug, 'address', b.address, 'city', b.city,
      'country', b.country, 'phone', b.phone, 'whatsapp', b.whatsapp, 'timezone', b.timezone,
      'banner_url', b.banner_url, 'logo_url', b.logo_url, 'category', b.category, 'category_detail', b.category_detail,
      'auto_confirm', b.auto_confirm, 'cancel_cutoff_minutes', b.cancel_cutoff_minutes)
  )
    FROM public.booking_links l
    JOIN public.appointments a ON a.id = l.appointment_id
    JOIN public.businesses b ON b.id = a.business_id
    LEFT JOIN public.services s ON s.id = a.service_id
   WHERE l.token = p_token AND length(p_token) >= 32;
$function$;

-- 3.
CREATE OR REPLACE FUNCTION public.payment_terms(p_business_id uuid, p_price numeric)
RETURNS TABLE (online boolean, provider text, currency text, client_fee numeric, business_fee numeric,
               hold_minutes integer, methods text[], free_hours integer, keep_pct numeric, no_show_keep_pct numeric)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    coalesce(p.status = 'active' AND p.account_last4 IS NOT NULL AND p.provider = m.payment_provider AND coalesce(p_price, 0) > 0, false),
    m.payment_provider,
    m.currency,
    public.client_fee_of(r.client_fee_bands, r.client_fee_pct, r.client_fee_min, r.client_fee_max, p_price, m.currency),
    CASE WHEN r.first_month_free AND p.ready_at > now() - interval '30 days' THEN 0
         ELSE round((coalesce(p_price, 0) * r.business_fee_pct / 100 + r.business_fee_fixed) * (1 + r.business_fee_vat_pct / 100),
                    CASE WHEN m.currency = 'NGN' THEN 0 ELSE 2 END)
    END,
    -- Stripe's checkout page lives 31 minutes and a transfer account 30, so the hold outlasts both.
    greatest(r.hold_minutes_transfer, 35),
    ARRAY(SELECT x FROM unnest(r.methods) x WHERE x <> 'cash'),
    r.free_cancel_hours,
    r.late_cancel_fee_max_pct,
    r.no_show_fee_pct
  FROM public.businesses b
  JOIN public.markets m ON m.code = b.market
  JOIN public.market_rules r ON r.market = m.code
  LEFT JOIN public.business_payouts p ON p.business_id = b.id
  WHERE b.id = p_business_id;
$$;

-- 4.
SELECT cron.unschedule(jobid) FROM cron.job WHERE jobname = 'payments-every-minute';

SELECT cron.schedule(
  'payments-every-minute',
  '* * * * *',
  $job$
  SELECT public.release_payment_holds();
  SELECT net.http_post(
    url := public.payments_url(),
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-notify-secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'notify_secret')
    ),
    body := '{"reason":"cron"}'::jsonb
  )
  WHERE EXISTS (SELECT 1 FROM public.payment_refunds WHERE status IN ('queued', 'sending'))
     OR EXISTS (SELECT 1 FROM public.payment_cleanup WHERE status IN ('queued', 'sending'));
  $job$
);

-- 5.
DROP FUNCTION IF EXISTS public.book_appointment(uuid, uuid, date, time without time zone, text, text, text, text, uuid, uuid[]);
DROP FUNCTION IF EXISTS public.payment_quote(uuid, uuid, uuid[]);

NOTIFY pgrst, 'reload schema';

COMMIT;
