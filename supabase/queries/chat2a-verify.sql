-- chat2a verify: every row should say ok.

SELECT 'The chat is checked every minute for unread messages' AS "check",
       CASE WHEN EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'chat-reach-every-minute' AND schedule = '* * * * *') THEN 'ok' ELSE 'FAIL' END AS result
UNION ALL
SELECT 'Only the database runs it',
       CASE WHEN NOT has_function_privilege('authenticated', 'public.chat_reach()', 'EXECUTE')
             AND NOT has_function_privilege('anon', 'public.chat_reach()', 'EXECUTE')
             AND NOT has_function_privilege('authenticated', 'public.chat_recipients(uuid, text)', 'EXECUTE') THEN 'ok' ELSE 'FAIL' END
UNION ALL
SELECT 'Unread counts are for signed-in people only',
       CASE WHEN has_function_privilege('authenticated', 'public.chat_unread(uuid[])', 'EXECUTE')
             AND NOT has_function_privilege('anon', 'public.chat_unread(uuid[])', 'EXECUTE') THEN 'ok' ELSE 'FAIL' END
UNION ALL
SELECT 'The WhatsApp nudge waits for the approved template',
       CASE WHEN (SELECT chat_nudge FROM public.wa_config WHERE id = 1) IS NOT NULL
            THEN 'ok (' || CASE WHEN (SELECT chat_nudge FROM public.wa_config WHERE id = 1) THEN 'on' ELSE 'off until lc_chat_message is approved' END || ')' ELSE 'FAIL' END
UNION ALL
SELECT 'A run queues without errors',
       CASE WHEN public.chat_reach() >= 0 THEN 'ok' ELSE 'FAIL' END;
 