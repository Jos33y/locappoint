-- adminfix5: App errors without the noise, and People as a list with a panel.
--
-- 1. Errors that are not ours are no longer kept: Microsoft's link scanners open our links in a bot
--    browser and fail in their own script ("Object Not Found Matching Id"). Rows already kept for them
--    are removed. The old-files-after-a-deploy rows ("Unable to preload CSS", "Failed to fetch
--    dynamically imported module") and the "reading 'default'" crash that follows them are resolved:
--    the app now reloads quietly, and any of them opens itself again if it still happens.
-- 2. admin_people_list: People sorted and counted in the database, searched by name, email or phone.
-- 3. admin_person: one person for the panel: account, sign-in, app, bookings, businesses, trust.
--
-- Safe to run again.

BEGIN;

-- 1. Noise ------------------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.client_error_noise(p_message text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
SET search_path TO ''
AS $$
  SELECT coalesce(p_message, '') ~* '^Object Not Found Matching Id:';
$$;
REVOKE EXECUTE ON FUNCTION public.client_error_noise(text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.report_client_error(p_message text, p_stack text, p_app text, p_path text, p_release text, p_user_agent text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_ip text := public.request_origin();
  v_message text := left(COALESCE(NULLIF(trim(p_message), ''), 'Unknown error'), 500);
  v_stack text := left(p_stack, 4000);
  v_release text := left(p_release, 40);
  -- Same error in the same release is one row: message plus the first frame of the stack.
  v_fp text := md5(v_message || '|' || COALESCE(split_part(v_stack, E'\n', 2), '') || '|' || COALESCE(v_release, ''));
  v_group text := md5(v_message || '|' || COALESCE(split_part(v_stack, E'\n', 2), ''));
  -- A person: their account, or a hash of where and what they browse with. Nothing readable is kept.
  v_who text := COALESCE(auth.uid()::text, md5(COALESCE(v_ip, '') || '|' || COALESCE(left(p_user_agent, 300), '')));
  v_new integer;
BEGIN
  -- adminfix5: not our code.
  IF public.client_error_noise(v_message) THEN
    RETURN;
  END IF;
  IF NOT public.rate_ok(CASE WHEN v_ip IS NOT NULL THEN 'errors:' || v_ip END, 20, 3600) THEN
    RETURN;
  END IF;
  UPDATE public.client_errors
     SET count = count + 1, last_seen_at = now(), path = left(p_path, 300), group_key = v_group,
         came_back_at = CASE WHEN resolved_at IS NOT NULL THEN now() ELSE came_back_at END,
         resolved_at = NULL, resolved_by = NULL
   WHERE fingerprint = v_fp;
  IF NOT FOUND THEN
    -- A runaway bug should not fill the database.
    IF (SELECT count(*) FROM public.client_errors) >= 2000 THEN
      RETURN;
    END IF;
    INSERT INTO public.client_errors (fingerprint, group_key, message, stack, app, path, release, user_agent, user_id, people)
    VALUES (v_fp, v_group, v_message, v_stack, left(p_app, 20), left(p_path, 300), v_release, left(p_user_agent, 300), auth.uid(), 0)
    ON CONFLICT (fingerprint) DO UPDATE SET count = public.client_errors.count + 1, last_seen_at = now();
  END IF;
  INSERT INTO public.client_error_people (fingerprint, who) VALUES (v_fp, v_who) ON CONFLICT DO NOTHING;
  GET DIAGNOSTICS v_new = ROW_COUNT;
  IF v_new > 0 THEN
    UPDATE public.client_errors SET people = people + 1 WHERE fingerprint = v_fp;
  END IF;
  INSERT INTO public.client_error_days (fingerprint, day, n) VALUES (v_fp, (now() AT TIME ZONE 'UTC')::date, 1)
  ON CONFLICT (fingerprint, day) DO UPDATE SET n = public.client_error_days.n + 1;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.report_client_error(text, text, text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.report_client_error(text, text, text, text, text, text) TO anon, authenticated;

-- People and days go with their error.
DELETE FROM public.client_errors WHERE public.client_error_noise(message);

UPDATE public.client_errors
   SET resolved_at = now()
 WHERE resolved_at IS NULL
   AND (message = 'Cannot read properties of undefined (reading ''default'')'
        OR message ~* 'Unable to preload CSS|Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module');

-- 2. People, as a list --------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.admin_people_list(
  p_search text DEFAULT NULL, p_type text DEFAULT NULL, p_sort text DEFAULT 'newest',
  p_offset integer DEFAULT 0, p_limit integer DEFAULT 50)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_q text := nullif(trim(coalesce(p_search, '')), '');
  v_digits text := regexp_replace(coalesce(p_search, ''), '\D', '', 'g');
  v_limit integer := greatest(1, least(coalesce(p_limit, 50), 200));
  v_type text := CASE WHEN p_type IN ('business', 'client', 'app', 'admin') THEN p_type END;
  v_sort text := CASE WHEN p_sort IN ('newest', 'last_in', 'bookings', 'name') THEN p_sort ELSE 'newest' END;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admins only' USING ERRCODE = '42501';
  END IF;

  RETURN (
    WITH base AS (
      SELECT u.id, u.full_name, u.email, u.phone, u.is_admin, u.created_at,
             au.last_sign_in_at,
             coalesce(au.raw_app_meta_data->'providers', '[]'::jsonb) AS providers,
             (u.user_type = 'business' OR EXISTS (SELECT 1 FROM public.businesses ob WHERE ob.user_id = u.id)) AS owner,
             EXISTS (SELECT 1 FROM auth.sessions s WHERE s.user_id = u.id AND s.user_agent LIKE '%LocappointApp/%') AS has_app
        FROM public.users u
        LEFT JOIN auth.users au ON au.id = u.id
       WHERE u.deleted_at IS NULL),
    searched AS (
      SELECT * FROM base
       WHERE v_q IS NULL
          OR coalesce(full_name, '') ILIKE '%' || v_q || '%'
          OR coalesce(email, '') ILIKE '%' || v_q || '%'
          OR (length(v_digits) >= 6 AND regexp_replace(coalesce(phone, ''), '\D', '', 'g') LIKE '%' || right(v_digits, 9) || '%')),
    matched AS (
      SELECT s.*, (SELECT count(*) FROM public.appointments a WHERE a.client_id = s.id) AS bookings
        FROM searched s
       WHERE v_type IS NULL
          OR (v_type = 'business' AND s.owner)
          OR (v_type = 'client' AND NOT s.owner)
          OR (v_type = 'app' AND s.has_app)
          OR (v_type = 'admin' AND s.is_admin))
    SELECT jsonb_build_object(
      'total', (SELECT count(*) FROM matched),
      'counts', (SELECT jsonb_build_object(
                   'all', count(*),
                   'business', count(*) FILTER (WHERE owner),
                   'client', count(*) FILTER (WHERE NOT owner),
                   'app', count(*) FILTER (WHERE has_app),
                   'admin', count(*) FILTER (WHERE is_admin),
                   'new_30d', count(*) FILTER (WHERE created_at > now() - interval '30 days'),
                   'new_prev', count(*) FILTER (WHERE created_at > now() - interval '60 days' AND created_at <= now() - interval '30 days'))
                   FROM searched),
      'rows', coalesce((
        SELECT jsonb_agg(jsonb_build_object(
                 'id', m.id, 'name', m.full_name, 'email', m.email, 'phone', m.phone,
                 'type', CASE WHEN m.owner THEN 'business' ELSE 'client' END,
                 'is_admin', m.is_admin, 'joined_at', m.created_at, 'last_in', m.last_sign_in_at,
                 'providers', m.providers, 'bookings', m.bookings,
                 'business', (SELECT jsonb_build_object('id', b.id, 'name', b.business_name)
                                FROM public.businesses b WHERE b.user_id = m.id ORDER BY b.created_at LIMIT 1),
                 'app', (SELECT jsonb_build_object(
                                  'platform', CASE WHEN s.user_agent ~* 'android' THEN 'android' WHEN s.user_agent ~* 'iphone|ipad' THEN 'ios' ELSE 'other' END,
                                  'version', substring(s.user_agent FROM 'LocappointApp/([0-9A-Za-z.]+)'))
                           FROM auth.sessions s
                          WHERE s.user_id = m.id AND s.user_agent LIKE '%LocappointApp/%'
                          ORDER BY coalesce(s.updated_at, s.created_at) DESC LIMIT 1),
                 'push_phones', (SELECT count(*) FROM public.push_tokens t WHERE t.user_id = m.id)
               ) ORDER BY m.ord)
          FROM (
            SELECT matched.*,
                   row_number() OVER (ORDER BY
                     CASE WHEN v_sort = 'name' THEN lower(coalesce(nullif(trim(full_name), ''), email)) END ASC NULLS LAST,
                     CASE WHEN v_sort = 'bookings' THEN bookings END DESC NULLS LAST,
                     CASE WHEN v_sort = 'last_in' THEN last_sign_in_at END DESC NULLS LAST,
                     created_at DESC) AS ord
              FROM matched
             ORDER BY ord
             LIMIT v_limit OFFSET greatest(coalesce(p_offset, 0), 0)) m
      ), '[]'::jsonb)
    )
  );
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.admin_people_list(text, text, text, integer, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_people_list(text, text, text, integer, integer) TO authenticated;

-- 3. One person -----------------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.admin_person(p_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  u public.users;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admins only' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO u FROM public.users WHERE id = p_id AND deleted_at IS NULL;
  IF u.id IS NULL THEN
    RAISE EXCEPTION 'That account is not there any more' USING ERRCODE = 'P0002';
  END IF;

  RETURN jsonb_build_object(
    'id', u.id, 'name', u.full_name, 'email', u.email, 'phone', u.phone, 'is_admin', u.is_admin,
    'joined_at', u.created_at, 'push_enabled', u.push_enabled,
    'type', CASE WHEN u.user_type = 'business' OR EXISTS (SELECT 1 FROM public.businesses ob WHERE ob.user_id = u.id) THEN 'business' ELSE 'client' END,
    'sign_in', (SELECT jsonb_build_object('last_in', au.last_sign_in_at, 'confirmed', au.email_confirmed_at IS NOT NULL,
                                          'providers', coalesce(au.raw_app_meta_data->'providers', '[]'::jsonb))
                  FROM auth.users au WHERE au.id = u.id),
    'app', (SELECT jsonb_build_object(
                     'platform', CASE WHEN s.user_agent ~* 'android' THEN 'android' WHEN s.user_agent ~* 'iphone|ipad' THEN 'ios' ELSE 'other' END,
                     'version', substring(s.user_agent FROM 'LocappointApp/([0-9A-Za-z.]+)'),
                     'seen_at', coalesce(s.updated_at, s.created_at))
              FROM auth.sessions s
             WHERE s.user_id = u.id AND s.user_agent LIKE '%LocappointApp/%'
             ORDER BY coalesce(s.updated_at, s.created_at) DESC LIMIT 1),
    'push_phones', (SELECT count(*) FROM public.push_tokens t WHERE t.user_id = u.id),
    'businesses', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
               'id', b.id, 'name', b.business_name, 'slug', b.slug,
               'stage', CASE WHEN coalesce(b.is_demo, false) THEN 'demo' WHEN b.launched_at IS NULL THEN 'setup'
                             WHEN NOT b.is_active OR b.suspended_at IS NOT NULL THEN 'paused' ELSE 'live' END) ORDER BY b.created_at)
        FROM public.businesses b WHERE b.user_id = u.id), '[]'::jsonb),
    'bookings', (
      SELECT jsonb_build_object(
               'all', count(*),
               'coming', count(*) FILTER (WHERE a.status IN ('pending', 'confirmed') AND a.appointment_date >= (now() AT TIME ZONE 'Europe/Lisbon')::date),
               'completed', count(*) FILTER (WHERE a.status = 'completed'),
               'no_shows', count(*) FILTER (WHERE a.status = 'no_show'),
               'cancelled', count(*) FILTER (WHERE a.status = 'cancelled'),
               'places', count(DISTINCT a.business_id))
        FROM public.appointments a WHERE a.client_id = u.id),
    'recent', coalesce((
      SELECT jsonb_agg(x ORDER BY (x->>'date') DESC, (x->>'time') DESC) FROM (
        SELECT jsonb_build_object('id', a.id, 'business', b.business_name, 'service', s.service_name,
                 'date', a.appointment_date, 'time', to_char(a.appointment_time, 'HH24:MI'), 'status', a.status) AS x
          FROM public.appointments a
          JOIN public.businesses b ON b.id = a.business_id
          LEFT JOIN public.services s ON s.id = a.service_id
         WHERE a.client_id = u.id
         ORDER BY a.appointment_date DESC, a.appointment_time DESC
         LIMIT 5) r), '[]'::jsonb),
    'trust', jsonb_build_object(
      'blocked_by', (SELECT count(*) FROM public.client_blocks k WHERE k.client_id = u.id AND k.status = 'active'),
      'tickets', (SELECT count(*) FROM public.support_tickets t WHERE t.user_id = u.id),
      'reviews', (SELECT count(*) FROM public.reviews r JOIN public.appointments a ON a.id = r.appointment_id WHERE a.client_id = u.id))
  );
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.admin_person(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_person(uuid) TO authenticated;

COMMIT;
