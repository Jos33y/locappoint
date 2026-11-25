-- contact2a verify: the chat keeps contact details out, and sharing a number is the owner's choice.
SELECT check_name, CASE WHEN passed THEN 'ok' ELSE 'FAILED' END AS result FROM (
  SELECT 'Phone numbers are caught, also spelled out or spaced' AS check_name,
         public.chat_has_contact('Call me on 0803 123 4567') = 'phone'
     AND public.chat_has_contact('+351 912 345 678') = 'phone'
     AND public.chat_has_contact('zero eight zero three one two three four five six seven') = 'phone'
     AND public.chat_has_contact('o meu numero e nove um dois tres quatro cinco seis sete oito') = 'phone' AS passed
  UNION ALL
  SELECT 'Emails, handles and links to other apps are caught',
         public.chat_has_contact('ana.silva@gmail.com') = 'email'
     AND public.chat_has_contact('wa.me/2348031234567') = 'link'
     AND public.chat_has_contact('dm me @femtos.cuts') = 'handle'
     AND public.chat_has_contact('my IG: femtos_barber') = 'handle'
  UNION ALL
  SELECT 'Times, dates, prices and addresses are not',
         public.chat_has_contact('Can we do 25/11/2026 at 10:30?') IS NULL
     AND public.chat_has_contact('It costs N25,000 or 15000') IS NULL
     AND public.chat_has_contact('Rua Morais Soares 12, 1900-123 Lisboa') IS NULL
     AND public.chat_has_contact('Can I come at 9, 10 or 11?') IS NULL
  UNION ALL
  SELECT 'Posting checks for contact details',
         pg_get_functiondef('public.chat_post(uuid, text, uuid, text, text)'::regprocedure) LIKE '%chat_has_contact%'
  UNION ALL
  SELECT 'Shared numbers are kept away from the browser',
         NOT has_table_privilege('authenticated', 'public.contact_shares', 'SELECT')
     AND NOT has_table_privilege('anon', 'public.contact_shares', 'SELECT')
  UNION ALL
  SELECT 'Only signed-in people can ask to share, and the function checks it is the owner',
         has_function_privilege('authenticated', 'public.chat_share_number(uuid)', 'EXECUTE')
     AND NOT has_function_privilege('anon', 'public.chat_share_number(uuid)', 'EXECUTE')
     AND pg_get_functiondef('public.chat_share_number(uuid)'::regprocedure) LIKE '%b.user_id IS DISTINCT FROM auth.uid()%'
  UNION ALL
  SELECT 'The chat header never gives the business number to the client side',
         pg_get_functiondef('public.chat_view(uuid, text, timestamptz)'::regprocedure) LIKE '%''my_number'', CASE WHEN v_side = ''business'' THEN b.phone END%'
) x;
