-- chat1b verify: every row should say ok.

SELECT 'The chat carries events and offers' AS "check",
       CASE WHEN pg_get_constraintdef((SELECT oid FROM pg_constraint WHERE conname = 'booking_messages_kind_check')) LIKE '%offer%'
             AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'booking_messages' AND column_name = 'payload') THEN 'ok' ELSE 'FAIL' END AS result
UNION ALL
SELECT 'Moves and cancellations are told in the chat',
       CASE WHEN EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'appointments_chat_note' AND NOT tgisinternal) THEN 'ok' ELSE 'FAIL' END
UNION ALL
SELECT 'Only the business can suggest a service, never a visitor',
       CASE WHEN has_function_privilege('authenticated', 'public.chat_offer(uuid, uuid)', 'EXECUTE')
             AND NOT has_function_privilege('anon', 'public.chat_offer(uuid, uuid)', 'EXECUTE')
             AND position('''business''' IN pg_get_functiondef('public.chat_offer(uuid, uuid)'::regprocedure)) > 0 THEN 'ok' ELSE 'FAIL' END
UNION ALL
SELECT 'Nobody writes a message directly, still',
       CASE WHEN NOT has_table_privilege('authenticated', 'public.booking_messages', 'INSERT') THEN 'ok' ELSE 'FAIL' END;
