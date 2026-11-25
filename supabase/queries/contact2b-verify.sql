-- contact2b verify: a client's phone and email reach a business only when it brought the client in or
-- the client shared. Every row should say ok.
SELECT check_name, CASE WHEN passed THEN 'ok' ELSE 'FAILED' END AS result FROM (
  SELECT 'Nobody reads a client phone or email straight from bookings' AS check_name,
         NOT (has_column_privilege('authenticated', 'public.appointments', 'client_phone', 'SELECT')
           OR has_column_privilege('authenticated', 'public.appointments', 'client_email', 'SELECT')
           OR has_column_privilege('anon', 'public.appointments', 'client_phone', 'SELECT')
           OR has_column_privilege('anon', 'public.appointments', 'client_email', 'SELECT')) AS passed
  UNION ALL
  SELECT 'Every other booking column is still readable',
         NOT EXISTS (SELECT 1 FROM information_schema.columns c
                      WHERE c.table_schema = 'public' AND c.table_name = 'appointments'
                        AND c.column_name NOT IN ('client_phone', 'client_email')
                        AND NOT has_column_privilege('authenticated', 'public.appointments', c.column_name, 'SELECT'))
  UNION ALL
  SELECT 'Bookings can still be made and changed with a phone and email',
         has_column_privilege('authenticated', 'public.appointments', 'client_phone', 'UPDATE')
     AND has_column_privilege('authenticated', 'public.appointments', 'client_email', 'INSERT')
  UNION ALL
  SELECT 'Contacts come only through booking_contacts, for signed-in people',
         has_function_privilege('authenticated', 'public.booking_contacts(uuid[])', 'EXECUTE')
     AND NOT has_function_privilege('anon', 'public.booking_contacts(uuid[])', 'EXECUTE')
     AND pg_get_functiondef('public.booking_contacts(uuid[])'::regprocedure) LIKE '%contact_open(a)%'
  UNION ALL
  SELECT 'Open means a booking the business made, or a client who shared',
         pg_get_functiondef('public.contact_open(public.appointments)'::regprocedure) LIKE '%a.source = ''manual''%'
     AND pg_get_functiondef('public.contact_open(public.appointments)'::regprocedure) LIKE '%cs.side = ''client''%'
  UNION ALL
  SELECT 'The Clients list hides private contacts and uses opaque references',
         pg_get_functiondef('public.business_clients(uuid)'::regprocedure) LIKE '%CASE WHEN a.open THEN a.phone END%'
     AND pg_get_functiondef('public.business_clients(uuid)'::regprocedure) LIKE '%client_ref(p_business_id, a.client_key)%'
  UNION ALL
  SELECT 'The secret behind references cannot be read or used from the browser',
         NOT has_table_privilege('authenticated', 'public.private_salt', 'SELECT')
     AND NOT has_function_privilege('authenticated', 'public.client_ref(uuid, text)', 'EXECUTE')
     AND (SELECT count(*) FROM public.private_salt) = 1
  UNION ALL
  SELECT 'History and notes only accept references',
         pg_get_functiondef('public.client_history(uuid, text)'::regprocedure) LIKE '%client_key_of(p_business_id, p_key)%'
     AND pg_get_functiondef('public.save_client_note(uuid, text, text)'::regprocedure) LIKE '%client_key_of(p_business_id, p_key)%'
  UNION ALL
  SELECT 'Clients and guests can share their own number',
         has_function_privilege('authenticated', 'public.chat_share_number(uuid)', 'EXECUTE')
     AND has_function_privilege('anon', 'public.chat_share_number_link(text)', 'EXECUTE')
     AND NOT has_function_privilege('authenticated', 'public.number_share(uuid, text, uuid)', 'EXECUTE')
) x;
