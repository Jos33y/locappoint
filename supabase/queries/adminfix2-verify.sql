-- adminfix2 verify: run after adminfix2.sql. Every line should read ok.
SELECT 'errors are grouped across releases' AS check,
       CASE WHEN NOT EXISTS (SELECT 1 FROM public.client_errors WHERE group_key IS NULL) THEN 'ok' ELSE 'WRONG' END AS result
UNION ALL SELECT 'errors can be resolved and come back',
       CASE WHEN (SELECT count(*) FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'client_errors' AND column_name IN ('resolved_at', 'resolved_by', 'came_back_at', 'people')) = 4 THEN 'ok' ELSE 'MISSING' END
UNION ALL SELECT 'each error counts people and days',
       CASE WHEN to_regclass('public.client_error_people') IS NOT NULL AND to_regclass('public.client_error_days') IS NOT NULL THEN 'ok' ELSE 'MISSING' END
UNION ALL SELECT 'nobody reads who an error reached',
       CASE WHEN NOT has_table_privilege('authenticated', 'public.client_error_people', 'SELECT') AND NOT has_table_privilege('anon', 'public.client_error_people', 'SELECT') THEN 'ok' ELSE 'WRONG' END
UNION ALL SELECT 'a report opens a resolved error again',
       CASE WHEN pg_get_functiondef('public.report_client_error(text,text,text,text,text,text)'::regprocedure) LIKE '%came_back_at = CASE WHEN resolved_at IS NOT NULL%' THEN 'ok' ELSE 'WRONG' END
UNION ALL SELECT 'staff list and resolve errors',
       CASE WHEN has_function_privilege('authenticated', 'public.admin_errors(text)', 'EXECUTE') AND has_function_privilege('authenticated', 'public.admin_error_resolve(text,boolean)', 'EXECUTE')
             AND NOT has_function_privilege('anon', 'public.admin_errors(text)', 'EXECUTE') THEN 'ok' ELSE 'WRONG' END
UNION ALL SELECT 'the WhatsApp inbox is for staff',
       CASE WHEN has_function_privilege('authenticated', 'public.admin_wa_inbox(text,text,integer,integer)', 'EXECUTE')
             AND NOT has_function_privilege('anon', 'public.admin_wa_inbox(text,text,integer,integer)', 'EXECUTE') THEN 'ok' ELSE 'WRONG' END
UNION ALL SELECT 'the Overview counts open errors only',
       CASE WHEN pg_get_functiondef('public.admin_pulse(integer,text)'::regprocedure) LIKE '%e.resolved_at IS NULL%' THEN 'ok' ELSE 'WRONG' END;
 