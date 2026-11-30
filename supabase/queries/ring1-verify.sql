-- ring1 verify: calls ring in open LocAppoint tabs, stop everywhere, and leave a missed call in the bell.
SELECT check_name, CASE WHEN passed THEN 'ok' ELSE 'FAILED' END AS result FROM (
  SELECT 'Rings are kept, one live ring per person' AS check_name,
         to_regclass('public.call_rings') IS NOT NULL AND to_regclass('public.call_rings_one_live') IS NOT NULL AS passed
  UNION ALL
  SELECT 'Each person reads only their own rings, and cannot change them',
         EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'call_rings' AND policyname = 'call_rings_read_own')
     AND has_table_privilege('authenticated', 'public.call_rings', 'SELECT')
     AND NOT has_table_privilege('authenticated', 'public.call_rings', 'UPDATE')
     AND NOT has_table_privilege('anon', 'public.call_rings', 'SELECT')
  UNION ALL
  SELECT 'Rings reach open tabs live',
         EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'call_rings')
  UNION ALL
  SELECT 'A call rings every person on the other side',
         pg_get_functiondef('public.call_ring(uuid, text)'::regprocedure) LIKE '%INSERT INTO public.call_rings%'
  UNION ALL
  SELECT 'Answer and Not now from the tab; the server stops and sweeps',
         has_function_privilege('authenticated', 'public.call_ring_end(uuid, text)', 'EXECUTE')
     AND NOT has_function_privilege('anon', 'public.call_ring_end(uuid, text)', 'EXECUTE')
     AND has_function_privilege('service_role', 'public.call_ring_stop(uuid, text, text)', 'EXECUTE')
     AND NOT has_function_privilege('authenticated', 'public.call_ring_stop(uuid, text, text)', 'EXECUTE')
     AND NOT has_function_privilege('authenticated', 'public.call_rings_sweep()', 'EXECUTE')
  UNION ALL
  SELECT 'Unanswered rings end every minute as missed calls',
         EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'call-rings-sweep' AND schedule = '* * * * *')
) x;
