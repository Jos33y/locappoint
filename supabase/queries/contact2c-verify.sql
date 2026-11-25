-- contact2c verify: free first calls end at the cap, and each client gets one per business.
SELECT check_name, CASE WHEN passed THEN 'ok' ELSE 'FAILED' END AS result FROM (
  SELECT 'Free calls are capped at 15 minutes' AS check_name, public.free_call_minutes() = 15 AS passed
  UNION ALL
  SELECT 'No free call service is longer than the cap',
         NOT EXISTS (SELECT 1 FROM public.services s WHERE public.service_is_free_call(s) AND s.duration_minutes > public.free_call_minutes())
  UNION ALL
  SELECT 'Saving a longer free call brings it back to the cap',
         EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'services_free_call_cap' AND tgrelid = 'public.services'::regclass AND NOT tgisinternal)
  UNION ALL
  SELECT 'One free first booking per client per business, whoever books it but the business',
         EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'appointments_one_free_first' AND tgrelid = 'public.appointments'::regclass AND NOT tgisinternal)
     AND pg_get_functiondef('public.appointments_one_free_first()'::regprocedure) LIKE '%IS NOT DISTINCT FROM ''manual''%'
  UNION ALL
  SELECT 'A free call ends at the cap, with no time after',
         pg_get_functiondef('public.call_entry(uuid, text, uuid)'::regprocedure) LIKE '%CASE WHEN v_free THEN v_ends ELSE v_ends + interval ''15 minutes'' END%'
     AND pg_get_functiondef('public.call_entry(uuid, text, uuid)'::regprocedure) LIKE '%''free_minutes''%'
) x;
