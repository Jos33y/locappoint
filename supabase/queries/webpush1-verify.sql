-- webpush1 verify: browsers are saved for notifications like phones.
SELECT check_name, CASE WHEN passed THEN 'ok' ELSE 'FAILED' END AS result FROM (
  SELECT 'Browsers can be saved as devices' AS check_name,
         pg_get_constraintdef((SELECT oid FROM pg_constraint WHERE conname = 'push_tokens_platform_check')) LIKE '%web%' AS passed
  UNION ALL
  SELECT 'Signing up a browser is allowed',
         pg_get_functiondef('public.register_push_token(text, text, text)'::regprocedure) LIKE '%''android'', ''ios'', ''web''%'
  UNION ALL
  SELECT 'Only signed-in people save a device',
         has_function_privilege('authenticated', 'public.register_push_token(text, text, text)', 'EXECUTE')
     AND NOT has_function_privilege('anon', 'public.register_push_token(text, text, text)', 'EXECUTE')
) x;
