-- admin1 verify: run after admin1.sql. Every line should read ok.
SELECT 'stop log exists, private' AS check,
       CASE WHEN to_regclass('public.chat_contact_stops') IS NOT NULL
             AND (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.chat_contact_stops'::regclass)
             AND NOT has_table_privilege('authenticated', 'public.chat_contact_stops', 'SELECT')
             AND NOT has_table_privilege('anon', 'public.chat_contact_stops', 'SELECT') THEN 'ok' ELSE 'WRONG' END AS result
UNION ALL SELECT 'the log holds no text',
       CASE WHEN NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'chat_contact_stops'
                              AND column_name NOT IN ('id', 'appointment_id', 'side', 'kind', 'created_at')) THEN 'ok' ELSE 'WRONG' END
UNION ALL SELECT 'signed-in stop for people in the booking',
       CASE WHEN has_function_privilege('authenticated', 'public.chat_contact_stop(uuid,text)', 'EXECUTE')
             AND NOT has_function_privilege('anon', 'public.chat_contact_stop(uuid,text)', 'EXECUTE') THEN 'ok' ELSE 'WRONG' END
UNION ALL SELECT 'guest stop by link',
       CASE WHEN has_function_privilege('anon', 'public.chat_contact_stop_link(text,text)', 'EXECUTE') THEN 'ok' ELSE 'WRONG' END
UNION ALL SELECT 'the writer underneath is closed',
       CASE WHEN NOT has_function_privilege('authenticated', 'public.chat_contact_stop_add(uuid,text,text)', 'EXECUTE')
             AND NOT has_function_privilege('anon', 'public.chat_contact_stop_add(uuid,text,text)', 'EXECUTE') THEN 'ok' ELSE 'WRONG' END
UNION ALL SELECT 'once a minute per booking and side',
       CASE WHEN pg_get_functiondef('public.chat_contact_stop_add(uuid,text,text)'::regprocedure) LIKE '%interval ''1 minute''%' THEN 'ok' ELSE 'WRONG' END
UNION ALL SELECT 'kept 12 months, tidied nightly',
       CASE WHEN pg_get_functiondef('public.chat_contact_stops_tidy()'::regprocedure) LIKE '%12 months%'
             AND EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'chat-contact-stops-tidy') THEN 'ok' ELSE 'MISSING' END
UNION ALL SELECT 'overview for staff only',
       CASE WHEN has_function_privilege('authenticated', 'public.admin_pulse(integer,text)', 'EXECUTE')
             AND NOT has_function_privilege('anon', 'public.admin_pulse(integer,text)', 'EXECUTE')
             AND pg_get_functiondef('public.admin_pulse(integer,text)'::regprocedure) LIKE '%is_admin()%' THEN 'ok' ELSE 'WRONG' END
UNION ALL SELECT 'overview leaves the demo business out',
       CASE WHEN pg_get_functiondef('public.admin_pulse(integer,text)'::regprocedure) LIKE '%is_demo%' THEN 'ok' ELSE 'WRONG' END
UNION ALL SELECT 'no stray stops so far',
       CASE WHEN (SELECT count(*) FROM public.chat_contact_stops WHERE kind NOT IN ('phone', 'email', 'handle', 'link')) = 0 THEN 'ok' ELSE 'WRONG' END;
