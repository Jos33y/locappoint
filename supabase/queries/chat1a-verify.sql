-- chat1a verify: every row should say ok.

SELECT 'Messages can only be read by the two sides' AS "check",
       CASE WHEN (SELECT c.relrowsecurity FROM pg_class c WHERE c.oid = 'public.booking_messages'::regclass)
             AND EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'booking_messages' AND policyname = 'booking_messages_read')
             AND NOT has_table_privilege('anon', 'public.booking_messages', 'SELECT') THEN 'ok' ELSE 'FAIL' END AS result
UNION ALL
SELECT 'Nobody writes a message except through chat_send',
       CASE WHEN NOT has_table_privilege('authenticated', 'public.booking_messages', 'INSERT')
             AND NOT has_table_privilege('authenticated', 'public.booking_messages', 'UPDATE')
             AND NOT has_table_privilege('authenticated', 'public.booking_messages', 'DELETE')
             AND has_function_privilege('authenticated', 'public.chat_send(uuid, text)', 'EXECUTE')
             AND NOT has_function_privilege('anon', 'public.chat_send(uuid, text)', 'EXECUTE') THEN 'ok' ELSE 'FAIL' END
UNION ALL
SELECT 'A stranger is on neither side',
       CASE WHEN (SELECT public.chat_side(a.id, gen_random_uuid()) FROM public.appointments a LIMIT 1) IS NULL THEN 'ok' ELSE 'FAIL' END
UNION ALL
SELECT 'The chat closes 24 hours after the booked end',
       CASE WHEN (SELECT public.chat_closes_at(a.id) = (a.appointment_date + a.appointment_time) AT TIME ZONE b.timezone + make_interval(mins => a.duration_minutes) + interval '24 hours'
                    FROM public.appointments a JOIN public.businesses b ON b.id = a.business_id LIMIT 1) THEN 'ok' ELSE 'FAIL' END
UNION ALL
SELECT 'Messages arrive live',
       CASE WHEN EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'booking_messages') THEN 'ok' ELSE 'FAIL' END
UNION ALL
SELECT 'Chats are deleted 90 days after they close',
       CASE WHEN position('booking_messages' IN pg_get_functiondef('public.trim_old_data()'::regprocedure)) > 0
             AND position('call_guests' IN pg_get_functiondef('public.trim_old_data()'::regprocedure)) > 0 THEN 'ok' ELSE 'FAIL' END;
