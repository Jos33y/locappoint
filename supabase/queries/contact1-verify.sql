-- contact1 verify: a business's phone, WhatsApp and email are closed to clients. Every row should say ok.
SELECT check_name, CASE WHEN passed THEN 'ok' ELSE 'FAILED' END AS result FROM (
  SELECT 'Visitors cannot read a business phone, WhatsApp or email' AS check_name,
         NOT (has_column_privilege('anon', 'public.businesses', 'phone', 'SELECT')
           OR has_column_privilege('anon', 'public.businesses', 'whatsapp', 'SELECT')
           OR has_column_privilege('anon', 'public.businesses', 'email', 'SELECT')) AS passed
  UNION ALL
  SELECT 'Signed-in people cannot either',
         NOT (has_column_privilege('authenticated', 'public.businesses', 'phone', 'SELECT')
           OR has_column_privilege('authenticated', 'public.businesses', 'whatsapp', 'SELECT')
           OR has_column_privilege('authenticated', 'public.businesses', 'email', 'SELECT'))
  UNION ALL
  SELECT 'Every other business column is still readable',
         NOT EXISTS (SELECT 1 FROM information_schema.columns c
                      WHERE c.table_schema = 'public' AND c.table_name = 'businesses'
                        AND c.column_name NOT IN ('phone', 'whatsapp', 'email')
                        AND NOT (has_column_privilege('anon', 'public.businesses', c.column_name, 'SELECT')
                             AND has_column_privilege('authenticated', 'public.businesses', c.column_name, 'SELECT')))
  UNION ALL
  SELECT 'Owners can still change their details',
         has_column_privilege('authenticated', 'public.businesses', 'phone', 'UPDATE')
  UNION ALL
  SELECT 'Only owners and admins read them, through business_contact',
         has_function_privilege('authenticated', 'public.business_contact(uuid)', 'EXECUTE')
     AND NOT has_function_privilege('anon', 'public.business_contact(uuid)', 'EXECUTE')
  UNION ALL
  SELECT 'A booking link no longer carries the business number',
         pg_get_functiondef('public.booking_by_link(text)'::regprocedure) NOT LIKE '%b.phone%'
     AND pg_get_functiondef('public.booking_by_link(text)'::regprocedure) NOT LIKE '%b.whatsapp%'
  UNION ALL
  SELECT 'The WhatsApp assistant is not given the business number',
         pg_get_functiondef('public.wa_business(uuid)'::regprocedure) NOT LIKE '%b.phone%'
     AND pg_get_functiondef('public.wa_business(uuid)'::regprocedure) NOT LIKE '%b.whatsapp%'
) x;
