-- contact1: a business's phone, WhatsApp and email are never shown to clients (doc 41, section 0).
-- Clients reach a business through LocAppoint: booking, the WhatsApp assistant, and the booking's chat.
-- Owners still see and change their own details; LocAppoint's own server functions still use them
-- for alerts and Support. Every statement can be run again.

-- 1. Closed at the database, not only in the page: anyone can read a business's public columns, nobody
--    but the owner (through business_contact) and our server can read these three. Postgres needs the
--    table-wide read taken away to close single columns, so the readable columns are granted one by one.
--    A column added to businesses later is closed until businesses_open_reads() runs again: every
--    migration that adds a column to businesses must end with  SELECT public.businesses_open_reads();
CREATE OR REPLACE FUNCTION public.businesses_open_reads()
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE
  c text;
BEGIN
  REVOKE SELECT ON public.businesses FROM anon, authenticated;
  FOR c IN SELECT column_name FROM information_schema.columns
            WHERE table_schema = 'public' AND table_name = 'businesses'
              AND column_name NOT IN ('phone', 'whatsapp', 'email') LOOP
    EXECUTE format('GRANT SELECT (%I) ON public.businesses TO anon, authenticated', c);
  END LOOP;
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.businesses_open_reads() FROM PUBLIC, anon, authenticated;
SELECT public.businesses_open_reads();

-- 2. The owner reads their own (and admins any): the business page settings and setup.
CREATE OR REPLACE FUNCTION public.business_contact(p_business uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT jsonb_build_object('phone', b.phone, 'whatsapp', b.whatsapp, 'email', b.email)
    FROM public.businesses b
   WHERE b.id = p_business AND (b.user_id = auth.uid() OR public.is_admin());
$function$;
REVOKE EXECUTE ON FUNCTION public.business_contact(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.business_contact(uuid) TO authenticated;

-- 3. A booking opened from its link: as call1a, without the business's phone and WhatsApp.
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
    'call_room', public.call_room_of(a),
    'meeting_url', CASE WHEN a.mode = 'online' AND a.status = 'confirmed' AND NOT public.call_room_of(a) THEN coalesce(a.meeting_url, b.meeting_url) END,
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
      'country', b.country, 'timezone', b.timezone,
      'banner_url', b.banner_url, 'logo_url', b.logo_url, 'category', b.category, 'category_detail', b.category_detail,
      'auto_confirm', b.auto_confirm, 'cancel_cutoff_minutes', b.cancel_cutoff_minutes)
  )
    FROM public.booking_links l
    JOIN public.appointments a ON a.id = l.appointment_id
    JOIN public.businesses b ON b.id = a.business_id
    LEFT JOIN public.services s ON s.id = a.service_id
   WHERE l.token = p_token AND length(p_token) >= 32;
$function$;

-- 4. What the WhatsApp assistant knows about a business: as agent-7, without its phone and WhatsApp,
--    so it cannot pass them on. Special requests and questions go to the booking's chat once booked.
CREATE OR REPLACE FUNCTION public.wa_business(p_business uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT jsonb_build_object(
    'business_id', b.id, 'name', b.business_name, 'slug', b.slug, 'category', b.category,
    'address', b.address, 'area', b.neighbourhood, 'city', b.city, 'market', b.market, 'timezone', b.timezone,
    'description', left(b.description, 400),
    'confirms_automatically', b.auto_confirm, 'cancel_cutoff_minutes', b.cancel_cutoff_minutes, 'currency', b.currency,
    'visit_areas', CASE WHEN cardinality(coalesce(b.service_zones, '{}')) > 0 THEN to_jsonb(b.service_zones) END,
    'today', (now() AT TIME ZONE b.timezone)::date, 'now', to_char(now() AT TIME ZONE b.timezone, 'HH24:MI'),
    'hours', coalesce((
      SELECT jsonb_agg(jsonb_build_object('day', d.dname, 'open', d.ranges) ORDER BY d.dow)
        FROM (SELECT h.day_of_week AS dow,
                     (ARRAY['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'])[h.day_of_week + 1] AS dname,
                     string_agg(DISTINCT to_char(h.start_time, 'HH24:MI') || '-' || to_char(h.end_time, 'HH24:MI'), ', ') AS ranges
                FROM public.availability h
               WHERE h.business_id = b.id AND h.is_active
               GROUP BY h.day_of_week) d), '[]'::jsonb),
    'services', coalesce((
      SELECT jsonb_agg(jsonb_build_object('service_id', s.id, 'name', s.service_name, 'minutes', s.duration_minutes,
               'price', s.price, 'price_per', s.price_per, 'max_people', s.max_people,
               'extra_person_minutes', CASE WHEN s.max_people > 1 THEN coalesce(s.extra_person_minutes, s.duration_minutes) END, 'ways', s.modes,
               'travel_fee', CASE WHEN 'at_client' = ANY (s.modes) THEN coalesce(s.travel_fee, 0) END,
               'about', left(s.description, 200)) ORDER BY s.sort_order, s.service_name)
        FROM public.services s WHERE s.business_id = b.id AND s.is_active AND NOT s.is_addon), '[]'::jsonb))
    FROM public.businesses b
   WHERE b.id = p_business AND b.is_active AND b.suspended_at IS NULL
$function$;
