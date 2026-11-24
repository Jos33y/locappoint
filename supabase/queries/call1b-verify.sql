-- call1b verify: every row should say ok.

SELECT 'Services say which ways into a call they allow' AS "check",
       CASE WHEN EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'services' AND column_name = 'call_ways')
            THEN 'ok (' || (SELECT count(*) FILTER (WHERE call_ways = ARRAY['video', 'audio']) || ' both, '
                                 || count(*) FILTER (WHERE call_ways = ARRAY['video']) || ' video, '
                                 || count(*) FILTER (WHERE call_ways = ARRAY['audio']) || ' audio, online services'
                              FROM public.services WHERE 'online' = ANY (modes)) || ')'
            ELSE 'FAIL' END AS result
UNION ALL
SELECT 'An empty or unknown way is refused',
       CASE WHEN EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'services_call_ways' AND conrelid = 'public.services'::regclass)
            THEN 'ok' ELSE 'FAIL' END
UNION ALL
SELECT 'The way in says which ways are allowed',
       CASE WHEN position('''ways''' IN pg_get_functiondef('public.call_entry(uuid, text, uuid)'::regprocedure)) > 0 THEN 'ok' ELSE 'FAIL' END
UNION ALL
SELECT 'Still only the call function can enter a room',
       CASE WHEN NOT has_function_privilege('anon', 'public.call_entry(uuid, text, uuid)', 'EXECUTE')
             AND NOT has_function_privilege('authenticated', 'public.call_entry(uuid, text, uuid)', 'EXECUTE')
             AND has_function_privilege('service_role', 'public.call_entry(uuid, text, uuid)', 'EXECUTE') THEN 'ok' ELSE 'FAIL' END
UNION ALL
SELECT 'A stranger is still turned away',
       CASE WHEN (SELECT public.call_entry(a.id, NULL, gen_random_uuid()) ->> 'error' FROM public.appointments a LIMIT 1) = 'not_yours'
            THEN 'ok' ELSE 'FAIL' END;
