-- chat2c verify: every row should say ok.

SELECT 'Support cannot read a chat nobody shared' AS "check",
       CASE WHEN position('chat_shared_at IS NOT NULL' IN pg_get_functiondef('public.admin_ticket_chat(uuid)'::regprocedure)) > 0
             AND position('is_admin' IN pg_get_functiondef('public.admin_ticket_chat(uuid)'::regprocedure)) > 0 THEN 'ok' ELSE 'FAIL' END AS result
UNION ALL
SELECT 'Every read is written down',
       CASE WHEN position('INSERT INTO public.chat_access_log' IN pg_get_functiondef('public.admin_ticket_chat(uuid)'::regprocedure)) > 0
             AND (SELECT c.relrowsecurity FROM pg_class c WHERE c.oid = 'public.chat_access_log'::regclass)
             AND NOT has_table_privilege('authenticated', 'public.chat_access_log', 'SELECT') THEN 'ok' ELSE 'FAIL' END
UNION ALL
SELECT 'Only the reporter can share, only their own booking''s chat',
       CASE WHEN position('t.user_id IS DISTINCT FROM auth.uid()' IN pg_get_functiondef('public.chat_share(uuid)'::regprocedure)) > 0
             AND NOT has_function_privilege('anon', 'public.chat_share(uuid)', 'EXECUTE') THEN 'ok' ELSE 'FAIL' END
UNION ALL
SELECT 'A blocked client can no longer write',
       CASE WHEN position('client_is_blocked' IN pg_get_functiondef('public.chat_post(uuid, text, uuid, text, text)'::regprocedure)) > 0
             AND position('client_is_blocked' IN pg_get_functiondef('public.chat_view(uuid, text, timestamptz)'::regprocedure)) > 0 THEN 'ok' ELSE 'FAIL' END
UNION ALL
SELECT 'A made-up link shares nothing',
       CASE WHEN NOT public.chat_share_link(repeat('ab', 32), gen_random_uuid()) THEN 'ok' ELSE 'FAIL' END
UNION ALL
SELECT 'The read log is tidied',
       CASE WHEN EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'chat-access-tidy') THEN 'ok' ELSE 'FAIL' END;
