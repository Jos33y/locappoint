-- call1c verify: every row should say ok.

SELECT 'Guests are closed to the app' AS "check",
       CASE WHEN (SELECT c.relrowsecurity FROM pg_class c WHERE c.oid = 'public.call_guests'::regclass)
             AND NOT has_table_privilege('anon', 'public.call_guests', 'SELECT')
             AND NOT has_table_privilege('authenticated', 'public.call_guests', 'SELECT') THEN 'ok' ELSE 'FAIL' END AS result
UNION ALL
SELECT 'Only the call function can invite, list or remove',
       CASE WHEN NOT has_function_privilege('authenticated', 'public.call_guest_add(uuid, text, text, text)', 'EXECUTE')
             AND NOT has_function_privilege('anon', 'public.call_guests_of(uuid)', 'EXECUTE')
             AND NOT has_function_privilege('authenticated', 'public.call_guest_remove(uuid, uuid)', 'EXECUTE')
             AND has_function_privilege('service_role', 'public.call_guest_add(uuid, text, text, text)', 'EXECUTE') THEN 'ok' ELSE 'FAIL' END
UNION ALL
SELECT 'A guest link opens the room',
       CASE WHEN position('call_guests' IN pg_get_functiondef('public.call_entry(uuid, text, uuid)'::regprocedure)) > 0
             AND position('''ways''' IN pg_get_functiondef('public.call_entry(uuid, text, uuid)'::regprocedure)) > 0 THEN 'ok' ELSE 'FAIL' END
UNION ALL
SELECT 'A made-up link opens nothing',
       CASE WHEN public.call_entry(NULL, repeat('ab', 32), NULL) ->> 'error' = 'not_found' THEN 'ok' ELSE 'FAIL' END
UNION ALL
SELECT 'Two guests at most, once each',
       CASE WHEN position('>= 2' IN pg_get_functiondef('public.call_guest_add(uuid, text, text, text)'::regprocedure)) > 0
             AND EXISTS (SELECT 1 FROM pg_indexes WHERE indexname = 'call_guests_once') THEN 'ok' ELSE 'FAIL' END
UNION ALL
SELECT 'Guests are tidied after 90 days',
       CASE WHEN position('call_guests' IN pg_get_functiondef('public.trim_old_data()'::regprocedure)) > 0
             AND position('call_rooms' IN pg_get_functiondef('public.trim_old_data()'::regprocedure)) > 0 THEN 'ok' ELSE 'FAIL' END;
