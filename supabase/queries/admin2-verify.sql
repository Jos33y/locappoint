-- admin2 verify: run after admin2.sql. Every line should read ok.
SELECT 'chat reader still logs every read' AS check,
       CASE WHEN pg_get_functiondef('public.admin_ticket_chat(uuid)'::regprocedure) LIKE '%INSERT INTO public.chat_access_log%' THEN 'ok' ELSE 'WRONG' END AS result
UNION ALL SELECT 'chat reader still needs a share',
       CASE WHEN pg_get_functiondef('public.admin_ticket_chat(uuid)'::regprocedure) LIKE '%chat_shared_at IS NOT NULL%' THEN 'ok' ELSE 'WRONG' END
UNION ALL SELECT 'chat reader shows held-back sends, no words',
       CASE WHEN pg_get_functiondef('public.admin_ticket_chat(uuid)'::regprocedure) LIKE '%''stops''%chat_contact_stops%' THEN 'ok' ELSE 'MISSING' END
UNION ALL SELECT 'state of a chat logs nothing',
       CASE WHEN pg_get_functiondef('public.admin_ticket_chat_state(uuid)'::regprocedure) NOT LIKE '%INSERT%'
             AND pg_get_functiondef('public.admin_ticket_chat_state(uuid)'::regprocedure) NOT LIKE '%m.body%' THEN 'ok' ELSE 'WRONG' END
UNION ALL SELECT 'both for staff only',
       CASE WHEN pg_get_functiondef('public.admin_ticket_chat_state(uuid)'::regprocedure) LIKE '%is_admin()%'
             AND NOT has_function_privilege('anon', 'public.admin_ticket_chat_state(uuid)', 'EXECUTE')
             AND NOT has_function_privilege('anon', 'public.admin_ticket_chat(uuid)', 'EXECUTE') THEN 'ok' ELSE 'WRONG' END;
