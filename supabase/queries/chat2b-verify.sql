-- chat2b verify: every row should say ok.

SELECT 'A guest reads and writes only through their own link' AS "check",
       CASE WHEN has_function_privilege('anon', 'public.chat_info_link(text)', 'EXECUTE')
             AND has_function_privilege('anon', 'public.chat_send_link(text, text)', 'EXECUTE')
             AND has_function_privilege('anon', 'public.chat_messages_link(text, timestamptz)', 'EXECUTE')
             AND NOT has_table_privilege('anon', 'public.booking_messages', 'SELECT') THEN 'ok' ELSE 'FAIL' END AS result
UNION ALL
SELECT 'A made-up link opens no chat and shows no messages',
       CASE WHEN public.chat_info_link(repeat('ab', 32)) ->> 'error' = 'not_found'
             AND public.chat_messages_link(repeat('ab', 32)) = '[]'::jsonb
             AND public.chat_info_link('short') ->> 'error' = 'not_found' THEN 'ok' ELSE 'FAIL' END
UNION ALL
SELECT 'The shared parts are closed to the app',
       CASE WHEN NOT has_function_privilege('anon', 'public.chat_post(uuid, text, uuid, text, text)', 'EXECUTE')
             AND NOT has_function_privilege('authenticated', 'public.chat_post(uuid, text, uuid, text, text)', 'EXECUTE')
             AND NOT has_function_privilege('authenticated', 'public.chat_view(uuid, text, timestamptz)', 'EXECUTE') THEN 'ok' ELSE 'FAIL' END
UNION ALL
SELECT 'Signed in and link both post through the same rules',
       CASE WHEN position('chat_post' IN pg_get_functiondef('public.chat_send(uuid, text)'::regprocedure)) > 0
             AND position('chat_post' IN pg_get_functiondef('public.chat_send_link(text, text)'::regprocedure)) > 0
             AND position('chat_view' IN pg_get_functiondef('public.chat_info(uuid)'::regprocedure)) > 0 THEN 'ok' ELSE 'FAIL' END
UNION ALL
SELECT 'A guest who signs up with the same confirmed email keeps the chat',
       CASE WHEN position('email_confirmed_at' IN pg_get_functiondef('public.chat_side(uuid, uuid)'::regprocedure)) > 0 THEN 'ok' ELSE 'FAIL' END
UNION ALL
SELECT 'Guests are told about unread messages, and their moves show in the chat',
       CASE WHEN position('chat:guest:' IN pg_get_functiondef('public.chat_reach()'::regprocedure)) > 0
             AND position('client_email IS NULL' IN pg_get_functiondef('public.chat_note_change()'::regprocedure)) > 0 THEN 'ok' ELSE 'FAIL' END
UNION ALL
SELECT 'A run queues without errors',
       CASE WHEN public.chat_reach() >= 0 THEN 'ok' ELSE 'FAIL' END;
