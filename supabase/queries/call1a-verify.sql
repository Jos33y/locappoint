-- call1a verify: every row should say ok.

WITH f AS (
  SELECT p.proname AS n, pg_get_functiondef(p.oid) AS d, p.proacl::text AS acl
    FROM pg_proc p JOIN pg_namespace s ON s.oid = p.pronamespace
   WHERE s.nspname = 'public' AND p.prokind = 'f'
)
SELECT 'Services say how online sessions happen' AS "check",
       CASE WHEN EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'services' AND column_name = 'call_via')
            THEN 'ok (' || (SELECT count(*) FILTER (WHERE call_via = 'room') || ' room, ' || count(*) FILTER (WHERE call_via = 'link') || ' own link' FROM public.services WHERE 'online' = ANY (modes)) || ', online services)'
            ELSE 'FAIL' END AS result
UNION ALL
SELECT 'Rooms and people tables are closed to the app',
       CASE WHEN (SELECT bool_and(c.relrowsecurity) FROM pg_class c WHERE c.oid IN ('public.call_rooms'::regclass, 'public.call_people'::regclass))
             AND NOT has_table_privilege('anon', 'public.call_rooms', 'SELECT')
             AND NOT has_table_privilege('authenticated', 'public.call_people', 'SELECT') THEN 'ok' ELSE 'FAIL' END
UNION ALL
SELECT 'Only the call function can enter a room',
       CASE WHEN NOT has_function_privilege('anon', 'public.call_entry(uuid, text, uuid)', 'EXECUTE')
             AND NOT has_function_privilege('authenticated', 'public.call_entry(uuid, text, uuid)', 'EXECUTE')
             AND has_function_privilege('service_role', 'public.call_entry(uuid, text, uuid)', 'EXECUTE') THEN 'ok' ELSE 'FAIL' END
UNION ALL
SELECT 'A stranger is turned away',
       CASE WHEN (SELECT public.call_entry(a.id, NULL, gen_random_uuid()) ->> 'error' FROM public.appointments a LIMIT 1) = 'not_yours'
            THEN 'ok' ELSE 'FAIL' END
UNION ALL
SELECT 'Emails and the manage page know about the room',
       CASE WHEN (SELECT d FROM f WHERE n = 'booking_notice_payload') LIKE '%''call_room''%'
             AND (SELECT d FROM f WHERE n = 'booking_by_link') LIKE '%''call_room''%'
             AND (SELECT d FROM f WHERE n = 'wa_client_view') LIKE '%''call_room''%' THEN 'ok' ELSE 'FAIL' END
UNION ALL
SELECT 'fix0 still in place',
       CASE WHEN (SELECT d FROM f WHERE n = 'booking_by_link') LIKE '%''max_people''%'
             AND (SELECT d FROM f WHERE n = 'booking_notice_payload') LIKE '%''client_address''%' THEN 'ok' ELSE 'FAIL' END
UNION ALL
SELECT 'Old rooms are tidied',
       CASE WHEN (SELECT d FROM f WHERE n = 'trim_old_data') LIKE '%call_rooms%' THEN 'ok' ELSE 'FAIL' END;
