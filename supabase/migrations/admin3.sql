-- admin3: Bookings and Businesses rebuilt (where-we-are 25 November), and search from the command menu.
-- New staff-only functions beside the old ones (admin_bookings and admin_businesses stay as they are).
-- Everything is read-only. Staff see client phone and email (decision of 25 November); nothing here is
-- shown to a business or a client. Every statement can be run again. No column is added anywhere.

-- 1. Bookings, filtered, sorted and paged in the database.
--    p_status: pending, confirmed, completed, no_show, cancelled or null. p_source: a source or null.
--    p_country: NG, PT or null. p_days: made in the last N days, or null for all time.
--    p_sort: made (newest made), when (soonest visit first), waiting (longest wait first).
CREATE OR REPLACE FUNCTION public.admin_bookings_list(
  p_search text DEFAULT NULL, p_status text DEFAULT NULL, p_source text DEFAULT NULL, p_country text DEFAULT NULL,
  p_days integer DEFAULT NULL, p_sort text DEFAULT 'made', p_limit integer DEFAULT 50, p_offset integer DEFAULT 0)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_q text := nullif(trim(coalesce(p_search, '')), '');
  -- A number typed as 0803... or +234 803... finds the same booking: the last nine digits decide.
  v_digits text := regexp_replace(coalesce(p_search, ''), '\D', '', 'g');
  v_limit integer := greatest(1, least(coalesce(p_limit, 50), 200));
  v_offset integer := greatest(coalesce(p_offset, 0), 0);
  v_today date := (now() AT TIME ZONE 'Europe/Lisbon')::date;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admins only' USING ERRCODE = '42501';
  END IF;

  RETURN (
    WITH base AS (
      SELECT a.id, a.business_id, a.client_id, a.client_name, a.client_email, a.client_phone, a.status, a.source, a.price,
             a.appointment_date, a.appointment_time, a.created_at, a.requested_at, a.answered_at, a.cancelled_by,
             b.business_name, b.slug, b.country, b.is_demo, coalesce(m.name, nullif(trim(b.city), '')) AS city, s.service_name
        FROM public.appointments a
        JOIN public.businesses b ON b.id = a.business_id
        LEFT JOIN public.markets m ON m.code = b.market
        LEFT JOIN public.services s ON s.id = a.service_id
       WHERE (p_country IS NULL OR b.country = p_country)
         AND (p_source IS NULL OR coalesce(a.source, 'unknown') = p_source)
         AND (p_days IS NULL OR a.created_at > now() - make_interval(days => greatest(p_days, 1)))
         AND (v_q IS NULL
              OR a.client_name ILIKE '%' || v_q || '%'
              OR a.client_email ILIKE '%' || v_q || '%'
              OR b.business_name ILIKE '%' || v_q || '%'
              OR coalesce(s.service_name, '') ILIKE '%' || v_q || '%'
              OR upper(replace(a.id::text, '-', '')) LIKE upper(replace(v_q, '-', '')) || '%'
              OR (length(v_digits) >= 6 AND regexp_replace(coalesce(a.client_phone, ''), '\D', '', 'g') LIKE '%' || right(v_digits, 9) || '%'))
    ),
    matched AS (
      SELECT * FROM base WHERE p_status IS NULL OR p_status = '' OR status = p_status
    )
    SELECT jsonb_build_object(
      'total', (SELECT count(*) FROM matched),
      'counts', (SELECT jsonb_build_object(
                   'all', count(*),
                   'pending', count(*) FILTER (WHERE status = 'pending'),
                   'confirmed', count(*) FILTER (WHERE status = 'confirmed'),
                   'completed', count(*) FILTER (WHERE status = 'completed'),
                   'no_show', count(*) FILTER (WHERE status = 'no_show'),
                   'cancelled', count(*) FILTER (WHERE status = 'cancelled'),
                   'coming', count(*) FILTER (WHERE status IN ('pending', 'confirmed') AND appointment_date >= v_today))
                   FROM base),
      'rows', coalesce((
        SELECT jsonb_agg(jsonb_build_object(
                 'id', x.id,
                 'ref', upper(left(replace(x.id::text, '-', ''), 8)),
                 'business_id', x.business_id,
                 'business', x.business_name,
                 'slug', x.slug,
                 'city', x.city,
                 'country', x.country,
                 'is_demo', x.is_demo,
                 'service', x.service_name,
                 'client_name', x.client_name,
                 'client_phone', x.client_phone,
                 'client_email', x.client_email,
                 'has_account', x.client_id IS NOT NULL,
                 'date', x.appointment_date,
                 'time', to_char(x.appointment_time, 'HH24:MI'),
                 'status', x.status,
                 'source', x.source,
                 'price', x.price,
                 'currency', CASE WHEN x.country = 'NG' THEN 'NGN' ELSE 'EUR' END,
                 'cancelled_by', x.cancelled_by,
                 'requested_at', x.requested_at,
                 'answered_at', x.answered_at,
                 'created_at', x.created_at
               ) ORDER BY x.ord)
          FROM (
            SELECT matched.*, row_number() OVER (ORDER BY
                     CASE WHEN p_sort = 'waiting' THEN (status = 'pending') END DESC NULLS LAST,
                     CASE WHEN p_sort = 'waiting' THEN requested_at END ASC NULLS LAST,
                     CASE WHEN p_sort = 'when' THEN appointment_date END ASC,
                     CASE WHEN p_sort = 'when' THEN appointment_time END ASC,
                     created_at DESC) AS ord
              FROM matched
             ORDER BY ord
             LIMIT v_limit OFFSET v_offset
          ) x
      ), '[]'::jsonb)
    )
  );
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.admin_bookings_list(text, text, text, text, integer, text, integer, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_bookings_list(text, text, text, text, integer, text, integer, integer) TO authenticated;

-- 2. One booking in full: the booking, the client's contacts, what happened and when (the alerts that
--    went out, the answer, a cancel), the chat as counts only, payment, and reports on it.
CREATE OR REPLACE FUNCTION public.admin_booking(p_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  a public.appointments;
  b public.businesses;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admins only' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO a FROM public.appointments WHERE id = p_id;
  IF a.id IS NULL THEN
    RAISE EXCEPTION 'That booking is not there any more' USING ERRCODE = 'P0002';
  END IF;
  SELECT * INTO b FROM public.businesses WHERE id = a.business_id;

  RETURN jsonb_build_object(
    'id', a.id,
    'ref', upper(left(replace(a.id::text, '-', ''), 8)),
    'status', a.status,
    'source', a.source,
    'date', a.appointment_date,
    'time', to_char(a.appointment_time, 'HH24:MI'),
    'minutes', a.duration_minutes,
    'mode', a.mode,
    'people', a.people,
    'price', a.price,
    'currency', CASE WHEN b.country = 'NG' THEN 'NGN' ELSE 'EUR' END,
    'timezone', CASE WHEN b.country = 'NG' THEN 'Africa/Lagos' ELSE 'Europe/Lisbon' END,
    'created_at', a.created_at,
    'requested_at', a.requested_at,
    'answered_at', a.answered_at,
    'cancelled_at', a.cancelled_at,
    'cancelled_by', a.cancelled_by,
    'service', (SELECT s.service_name FROM public.services s WHERE s.id = a.service_id),
    'staff', (SELECT coalesce(u.full_name, u.email) FROM public.business_members bm LEFT JOIN public.users u ON u.id = bm.user_id WHERE bm.id = a.staff_id),
    'business', jsonb_build_object('id', b.id, 'name', b.business_name, 'slug', b.slug, 'country', b.country,
                                   'city', coalesce((SELECT m.name FROM public.markets m WHERE m.code = b.market), nullif(trim(b.city), ''))),
    'client', jsonb_build_object(
      'name', a.client_name,
      'phone', a.client_phone,
      'email', a.client_email,
      'has_account', a.client_id IS NOT NULL,
      'since', (SELECT u.created_at FROM public.users u WHERE u.id = a.client_id),
      'bookings_here', (SELECT count(*) FROM public.appointments x WHERE x.business_id = a.business_id
                          AND ((a.client_id IS NOT NULL AND x.client_id = a.client_id)
                               OR (a.client_id IS NULL AND a.client_email IS NOT NULL AND lower(x.client_email) = lower(a.client_email)))),
      'bookings_all', (SELECT count(*) FROM public.appointments x
                        WHERE (a.client_id IS NOT NULL AND x.client_id = a.client_id)
                           OR (a.client_id IS NULL AND a.client_email IS NOT NULL AND lower(x.client_email) = lower(a.client_email)))),
    'alerts', coalesce((
      SELECT jsonb_agg(jsonb_build_object('kind', q.kind, 'channel', q.channel, 'status', q.status, 'at', coalesce(q.sent_at, q.created_at)) ORDER BY coalesce(q.sent_at, q.created_at))
        FROM public.notification_queue q WHERE q.appointment_id = a.id
    ), '[]'::jsonb),
    'chat', jsonb_build_object(
      'messages', (SELECT count(*) FROM public.booking_messages m WHERE m.appointment_id = a.id AND m.kind <> 'event'),
      'last_at', (SELECT max(m.created_at) FROM public.booking_messages m WHERE m.appointment_id = a.id AND m.kind <> 'event'),
      'stops', (SELECT count(*) FROM public.chat_contact_stops s WHERE s.appointment_id = a.id),
      'stops_by_kind', coalesce((SELECT jsonb_object_agg(k.kind, k.n) FROM (SELECT s.kind, count(*) AS n FROM public.chat_contact_stops s WHERE s.appointment_id = a.id GROUP BY s.kind) k), '{}'::jsonb)),
    'payment', (SELECT jsonb_build_object('provider', p.provider, 'amount', p.amount, 'currency', p.currency, 'method', p.method, 'status', p.status, 'refunded', p.refunded, 'paid_at', p.paid_at)
                  FROM public.payments p WHERE p.appointment_id = a.id ORDER BY p.created_at DESC LIMIT 1),
    'tickets', coalesce((
      SELECT jsonb_agg(jsonb_build_object('id', t.id, 'number', t.number, 'subject', t.subject, 'status', t.status, 'side', t.side) ORDER BY t.created_at)
        FROM public.support_tickets t WHERE t.appointment_id = a.id
    ), '[]'::jsonb)
  );
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.admin_booking(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_booking(uuid) TO authenticated;

-- 3. Businesses, with what matters for each, filtered, sorted and paged in the database.
--    p_stage: live, setup, paused, demo or null (everything but demo). p_sort: waiting (default),
--    bookings, slowest, newest, name.
CREATE OR REPLACE FUNCTION public.admin_businesses_list(
  p_search text DEFAULT NULL, p_stage text DEFAULT NULL, p_country text DEFAULT NULL, p_sort text DEFAULT 'waiting',
  p_limit integer DEFAULT 50, p_offset integer DEFAULT 0)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_q text := nullif(trim(coalesce(p_search, '')), '');
  v_limit integer := greatest(1, least(coalesce(p_limit, 50), 200));
  v_offset integer := greatest(coalesce(p_offset, 0), 0);
  v_today date := (now() AT TIME ZONE 'Europe/Lisbon')::date;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admins only' USING ERRCODE = '42501';
  END IF;

  RETURN (
    WITH base AS (
      SELECT b.*, u.full_name AS owner_name, u.email AS owner_email,
             coalesce(m.name, nullif(trim(b.city), '')) AS place,
             CASE WHEN coalesce(b.is_demo, false) THEN 'demo'
                  WHEN b.launched_at IS NULL THEN 'setup'
                  WHEN NOT b.is_active OR b.suspended_at IS NOT NULL THEN 'paused'
                  ELSE 'live' END AS stage
        FROM public.businesses b
        LEFT JOIN public.users u ON u.id = b.user_id
        LEFT JOIN public.markets m ON m.code = b.market
       WHERE (p_country IS NULL OR b.country = p_country)
         AND (v_q IS NULL
              OR b.business_name ILIKE '%' || v_q || '%'
              OR coalesce(b.city, '') ILIKE '%' || v_q || '%'
              OR coalesce(m.name, '') ILIKE '%' || v_q || '%'
              OR coalesce(b.slug, '') ILIKE '%' || v_q || '%'
              OR coalesce(u.full_name, '') ILIKE '%' || v_q || '%'
              OR coalesce(u.email, '') ILIKE '%' || v_q || '%')
    ),
    matched AS (
      SELECT x.*,
             (SELECT count(*) FROM public.appointments a WHERE a.business_id = x.id AND a.created_at > now() - interval '30 days') AS b30,
             (SELECT count(*) FROM public.appointments a WHERE a.business_id = x.id AND a.created_at > now() - interval '60 days' AND a.created_at <= now() - interval '30 days') AS b30_prev,
             (SELECT count(*) FROM public.appointments a WHERE a.business_id = x.id AND a.status = 'pending' AND a.appointment_date >= v_today) AS waiting,
             (SELECT min(a.requested_at) FROM public.appointments a WHERE a.business_id = x.id AND a.status = 'pending' AND a.appointment_date >= v_today) AS oldest,
             (SELECT round((percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM a.answered_at - a.requested_at)) / 60)::numeric)
                FROM public.appointments a WHERE a.business_id = x.id AND a.answered_at IS NOT NULL AND a.requested_at > now() - interval '30 days') AS median_min
        FROM base x
       WHERE (p_stage IS NULL AND x.stage <> 'demo') OR x.stage = p_stage
    )
    SELECT jsonb_build_object(
      'total', (SELECT count(*) FROM matched),
      'counts', (SELECT jsonb_build_object('all', count(*) FILTER (WHERE stage <> 'demo'), 'live', count(*) FILTER (WHERE stage = 'live'),
                                           'setup', count(*) FILTER (WHERE stage = 'setup'), 'paused', count(*) FILTER (WHERE stage = 'paused'),
                                           'demo', count(*) FILTER (WHERE stage = 'demo'))
                   FROM base),
      'rows', coalesce((
        SELECT jsonb_agg(jsonb_build_object(
                 'id', y.id, 'name', y.business_name, 'slug', y.slug, 'city', y.place, 'country', y.country,
                 'stage', y.stage, 'suspended', y.suspended_at IS NOT NULL,
                 'created_at', y.created_at, 'launched_at', y.launched_at,
                 'owner_name', y.owner_name, 'owner_email', y.owner_email,
                 'owner_last_in', (SELECT au.last_sign_in_at FROM auth.users au WHERE au.id = y.user_id),
                 'steps', public.admin_business_steps(y.id),
                 'bookings_30d', y.b30, 'bookings_prev', y.b30_prev,
                 'waiting', y.waiting, 'oldest', y.oldest, 'median_min', y.median_min,
                 'photos_live', (SELECT count(*) FROM public.business_photos p WHERE p.business_id = y.id AND p.state = 'live'),
                 'photos_review', (SELECT count(*) FROM public.business_photos p WHERE p.business_id = y.id AND p.state = 'review')
               ) ORDER BY y.ord)
          FROM (
            SELECT matched.*, row_number() OVER (ORDER BY
                     CASE WHEN coalesce(p_sort, 'waiting') = 'waiting' THEN waiting END DESC,
                     CASE WHEN coalesce(p_sort, 'waiting') = 'waiting' THEN oldest END ASC NULLS LAST,
                     CASE WHEN p_sort = 'bookings' THEN b30 END DESC,
                     CASE WHEN p_sort = 'slowest' THEN median_min END DESC NULLS LAST,
                     CASE WHEN p_sort = 'name' THEN lower(business_name) END ASC,
                     created_at DESC) AS ord
              FROM matched
             ORDER BY ord
             LIMIT v_limit OFFSET v_offset
          ) y
      ), '[]'::jsonb)
    )
  );
END;
$function$;

-- The six things a business page needs, the same for the list and the panel.
CREATE OR REPLACE FUNCTION public.admin_business_steps(p_business uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT jsonb_build_object(
    'services', EXISTS (SELECT 1 FROM public.services s WHERE s.business_id = b.id AND s.is_active),
    'hours', EXISTS (SELECT 1 FROM public.availability h WHERE h.business_id = b.id AND h.is_active),
    'description', length(coalesce(b.description, '')) > 0,
    'photo', b.logo_url IS NOT NULL,
    'payouts', EXISTS (SELECT 1 FROM public.business_payouts p WHERE p.business_id = b.id AND p.status = 'active'),
    'shared', EXISTS (SELECT 1 FROM public.page_stats ps WHERE ps.business_id = b.id AND ps.event = 'view'))
  FROM public.businesses b WHERE b.id = p_business;
$function$;
REVOKE EXECUTE ON FUNCTION public.admin_business_steps(uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.admin_businesses_list(text, text, text, text, integer, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_businesses_list(text, text, text, text, integer, integer) TO authenticated;

-- 4. One business in full: the numbers that say how it is doing, what is waiting, the owner and how to
--    reach them, how they last came in, the six page steps, and trust.
CREATE OR REPLACE FUNCTION public.admin_business(p_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  b public.businesses;
  v_today date := (now() AT TIME ZONE 'Europe/Lisbon')::date;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admins only' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO b FROM public.businesses WHERE id = p_id;
  IF b.id IS NULL THEN
    RAISE EXCEPTION 'That business is not there any more' USING ERRCODE = 'P0002';
  END IF;

  RETURN jsonb_build_object(
    'id', b.id, 'name', b.business_name, 'slug', b.slug, 'country', b.country, 'logo_url', b.logo_url,
    'city', coalesce((SELECT m.name FROM public.markets m WHERE m.code = b.market), nullif(trim(b.city), '')),
    'stage', CASE WHEN coalesce(b.is_demo, false) THEN 'demo' WHEN b.launched_at IS NULL THEN 'setup'
                  WHEN NOT b.is_active OR b.suspended_at IS NOT NULL THEN 'paused' ELSE 'live' END,
    'created_at', b.created_at, 'launched_at', b.launched_at,
    'suspended_at', b.suspended_at, 'suspended_reason', b.suspended_reason,
    'steps', public.admin_business_steps(b.id),
    'numbers', (
      SELECT jsonb_build_object(
        'bookings_30d', count(*) FILTER (WHERE a.created_at > now() - interval '30 days'),
        'bookings_prev', count(*) FILTER (WHERE a.created_at > now() - interval '60 days' AND a.created_at <= now() - interval '30 days'),
        'all', count(*),
        'coming', count(*) FILTER (WHERE a.status IN ('pending', 'confirmed') AND a.appointment_date >= v_today),
        'median_min', round((percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM a.answered_at - a.requested_at))
                              FILTER (WHERE a.answered_at IS NOT NULL AND a.requested_at > now() - interval '30 days') / 60)::numeric),
        'no_shows_90d', count(*) FILTER (WHERE a.status = 'no_show' AND a.appointment_date > v_today - 90),
        'done_90d', count(*) FILTER (WHERE a.status IN ('completed', 'no_show') AND a.appointment_date > v_today - 90),
        'cancelled_by_them_90d', count(*) FILTER (WHERE a.status = 'cancelled' AND a.cancelled_by = 'business' AND a.created_at > now() - interval '90 days'))
        FROM public.appointments a WHERE a.business_id = b.id),
    'waiting', (
      SELECT jsonb_build_object('count', count(*), 'oldest', min(a.requested_at),
               'alerts', (SELECT count(*) FROM public.notification_queue q JOIN public.appointments z ON z.id = q.appointment_id
                           WHERE z.business_id = b.id AND z.status = 'pending' AND z.appointment_date >= v_today AND q.status = 'sent'))
        FROM public.appointments a WHERE a.business_id = b.id AND a.status = 'pending' AND a.appointment_date >= v_today),
    'owner', (
      SELECT jsonb_build_object('name', u.full_name, 'email', u.email, 'phone', coalesce(b.whatsapp, b.phone, u.phone),
               'last_in', au.last_sign_in_at,
               'app', (SELECT CASE WHEN s.user_agent ~* 'LocappointApp/' THEN
                                     CASE WHEN s.user_agent ~* 'android' THEN 'Android app ' WHEN s.user_agent ~* 'iphone|ipad' THEN 'iPhone app ' ELSE 'App ' END
                                     || coalesce(substring(s.user_agent FROM 'LocappointApp/([0-9A-Za-z.]+)'), '')
                                   ELSE 'Browser' END
                         FROM auth.sessions s WHERE s.user_id = b.user_id ORDER BY coalesce(s.updated_at, s.created_at) DESC LIMIT 1))
        FROM public.users u LEFT JOIN auth.users au ON au.id = u.id WHERE u.id = b.user_id),
    'team', (SELECT count(*) FROM public.business_members m WHERE m.business_id = b.id AND m.status = 'active'),
    'services', (SELECT count(*) FROM public.services s WHERE s.business_id = b.id AND s.is_active),
    'trust', jsonb_build_object(
      'reports_90d', (SELECT count(*) FROM public.support_tickets t WHERE t.business_id = b.id AND t.side = 'client' AND t.created_at > now() - interval '90 days'),
      'upheld', (SELECT count(*) FROM public.support_tickets t WHERE t.business_id = b.id AND t.side = 'client' AND t.outcome = 'upheld'),
      'warnings', (SELECT count(*) FROM public.support_actions x WHERE x.target_business = b.id AND x.action = 'warn'),
      'rating', (SELECT round(avg(r.rating)::numeric, 1) FROM public.reviews r WHERE r.business_id = b.id AND r.status = 'published'),
      'reviews', (SELECT count(*) FROM public.reviews r WHERE r.business_id = b.id AND r.status = 'published'),
      'verified', EXISTS (SELECT 1 FROM public.business_verifications v WHERE v.business_id = b.id AND v.status = 'approved'),
      'photos_live', (SELECT count(*) FROM public.business_photos p WHERE p.business_id = b.id AND p.state = 'live'),
      'photos_review', (SELECT count(*) FROM public.business_photos p WHERE p.business_id = b.id AND p.state = 'review'),
      'stops_30d', (SELECT count(*) FROM public.chat_contact_stops s JOIN public.appointments a ON a.id = s.appointment_id
                     WHERE a.business_id = b.id AND s.side = 'business' AND s.created_at > now() - interval '30 days'))
  );
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.admin_business(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_business(uuid) TO authenticated;

-- 5. Search from the command menu: a few bookings, businesses and people at once.
CREATE OR REPLACE FUNCTION public.admin_find(p_q text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_q text := nullif(trim(coalesce(p_q, '')), '');
  v_digits text := regexp_replace(coalesce(p_q, ''), '\D', '', 'g');
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admins only' USING ERRCODE = '42501';
  END IF;
  IF v_q IS NULL OR length(v_q) < 2 THEN
    RETURN jsonb_build_object('bookings', '[]'::jsonb, 'businesses', '[]'::jsonb, 'people', '[]'::jsonb);
  END IF;
  RETURN jsonb_build_object(
    'businesses', coalesce((
      SELECT jsonb_agg(x) FROM (
        SELECT jsonb_build_object('id', b.id, 'name', b.business_name, 'city', coalesce(m.name, nullif(trim(b.city), '')),
                 'stage', CASE WHEN b.launched_at IS NULL THEN 'setup' WHEN NOT b.is_active OR b.suspended_at IS NOT NULL THEN 'paused' ELSE 'live' END) AS x
          FROM public.businesses b LEFT JOIN public.markets m ON m.code = b.market
         WHERE NOT coalesce(b.is_demo, false)
           AND (b.business_name ILIKE '%' || v_q || '%' OR coalesce(b.slug, '') ILIKE v_q || '%')
         ORDER BY (b.business_name ILIKE v_q || '%') DESC, b.business_name
         LIMIT 5) s), '[]'::jsonb),
    'bookings', coalesce((
      SELECT jsonb_agg(x) FROM (
        SELECT jsonb_build_object('id', a.id, 'ref', upper(left(replace(a.id::text, '-', ''), 8)), 'client', a.client_name,
                 'business', b.business_name, 'date', a.appointment_date, 'time', to_char(a.appointment_time, 'HH24:MI'), 'status', a.status) AS x
          FROM public.appointments a JOIN public.businesses b ON b.id = a.business_id
         WHERE a.client_name ILIKE '%' || v_q || '%'
            OR a.client_email ILIKE '%' || v_q || '%'
            OR upper(replace(a.id::text, '-', '')) LIKE upper(replace(v_q, '-', '')) || '%'
            OR (length(v_digits) >= 6 AND regexp_replace(coalesce(a.client_phone, ''), '\D', '', 'g') LIKE '%' || right(v_digits, 9) || '%')
         ORDER BY a.created_at DESC
         LIMIT 5) s), '[]'::jsonb),
    'people', coalesce((
      SELECT jsonb_agg(x) FROM (
        SELECT jsonb_build_object('id', u.id, 'name', u.full_name, 'email', u.email) AS x
          FROM public.users u
         WHERE u.deleted_at IS NULL AND (coalesce(u.full_name, '') ILIKE '%' || v_q || '%' OR coalesce(u.email, '') ILIKE '%' || v_q || '%')
         ORDER BY u.created_at DESC
         LIMIT 5) s), '[]'::jsonb)
  );
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.admin_find(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_find(text) TO authenticated;
