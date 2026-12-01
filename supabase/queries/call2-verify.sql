-- call2 verify: every row should say ok.
SELECT 'private bucket for chat files, 10 MB' AS check_name,
       CASE WHEN EXISTS (SELECT 1 FROM storage.buckets WHERE id = 'chat-files' AND public = false AND file_size_limit = 10485760) THEN 'ok' ELSE 'missing' END AS result
UNION ALL
SELECT 'files table closed to the app',
       CASE WHEN (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.chat_files'::regclass)
             AND NOT has_table_privilege('authenticated', 'public.chat_files', 'SELECT') THEN 'ok' ELSE 'open' END
UNION ALL
SELECT 'messages can be files',
       CASE WHEN pg_get_constraintdef((SELECT oid FROM pg_constraint WHERE conname = 'booking_messages_kind_check')) LIKE '%file%' THEN 'ok' ELSE 'not yet' END
UNION ALL
SELECT 'file functions for the chatfile function only',
       CASE WHEN NOT has_function_privilege('authenticated', 'public.chat_file_decide(uuid, text, text, boolean, text)', 'EXECUTE')
             AND has_function_privilege('service_role', 'public.chat_file_decide(uuid, text, text, boolean, text)', 'EXECUTE') THEN 'ok' ELSE 'check grants' END
UNION ALL
SELECT 'contact rules catch a number in a file',
       CASE WHEN public.chat_has_contact('Call me on 912 345 678') IS NOT NULL THEN 'ok' ELSE 'not caught' END
UNION ALL
SELECT 'daily tidy scheduled',
       CASE WHEN EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'chat-files-tidy') AND public.chatfile_url() LIKE '%/chatfile' THEN 'ok' ELSE 'missing' END;
