-- admin4 verify: run after admin4.sql. Every line should read ok.
SELECT 'staff can read calls and chat' AS check,
       CASE WHEN has_function_privilege('authenticated', 'public.admin_calls_chat(integer,text)', 'EXECUTE') THEN 'ok' ELSE 'WRONG' END AS result
UNION ALL SELECT 'nobody signed out can',
       CASE WHEN NOT has_function_privilege('anon', 'public.admin_calls_chat(integer,text)', 'EXECUTE') THEN 'ok' ELSE 'WRONG' END
UNION ALL SELECT 'it checks for staff itself',
       CASE WHEN pg_get_functiondef('public.admin_calls_chat(integer,text)'::regprocedure) LIKE '%public.is_admin()%' THEN 'ok' ELSE 'WRONG' END
UNION ALL SELECT 'it never reads what was said',
       CASE WHEN pg_get_functiondef('public.admin_calls_chat(integer,text)'::regprocedure) NOT LIKE '%.body%' THEN 'ok' ELSE 'WRONG' END
UNION ALL SELECT 'messages are found by time quickly',
       CASE WHEN to_regclass('public.booking_messages_when') IS NOT NULL AND to_regclass('public.call_people_room') IS NOT NULL THEN 'ok' ELSE 'MISSING' END;
