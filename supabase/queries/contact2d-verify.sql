-- contact2d verify: visits get an audio call through LocAppoint, and a call rings the other side.
SELECT check_name, CASE WHEN passed THEN 'ok' ELSE 'FAILED' END AS result FROM (
  SELECT 'Visits have a call, audio only' AS check_name,
         pg_get_functiondef('public.call_entry(uuid, text, uuid)'::regprocedure) LIKE '%v_visit := NOT public.call_room_of(a) AND a.mode IN (''at_business'', ''at_client'')%'
     AND pg_get_functiondef('public.call_entry(uuid, text, uuid)'::regprocedure) LIKE '%WHEN v_visit THEN ''["audio"]''::jsonb%' AS passed
  UNION ALL
  SELECT 'From 2 hours before the visit until 1 hour after',
         pg_get_functiondef('public.call_entry(uuid, text, uuid)'::regprocedure) LIKE '%WHEN v_visit THEN v_starts - interval ''2 hours''%'
     AND pg_get_functiondef('public.call_entry(uuid, text, uuid)'::regprocedure) LIKE '%WHEN v_visit THEN v_ends + interval ''1 hour''%'
  UNION ALL
  SELECT 'Free first calls still end at the cap',
         pg_get_functiondef('public.call_entry(uuid, text, uuid)'::regprocedure) LIKE '%CASE WHEN v_free THEN v_ends%'
  UNION ALL
  SELECT 'Guests invited to an online call cannot use a visit call',
         pg_get_functiondef('public.call_entry(uuid, text, uuid)'::regprocedure) LIKE '%IF v_visit AND g.id IS NOT NULL THEN RETURN jsonb_build_object(''error'', ''not_yours'')%'
  UNION ALL
  SELECT 'Ringing is for the server only',
         has_function_privilege('service_role', 'public.call_ring(uuid, text)', 'EXECUTE')
     AND NOT has_function_privilege('authenticated', 'public.call_ring(uuid, text)', 'EXECUTE')
     AND NOT has_function_privilege('anon', 'public.call_ring(uuid, text)', 'EXECUTE')
) x;
