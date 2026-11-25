-- admin3 verify: run after admin3.sql. Every line should read ok.
SELECT 'new lists and panels exist' AS check,
       CASE WHEN to_regprocedure('public.admin_bookings_list(text,text,text,text,integer,text,integer,integer)') IS NOT NULL
             AND to_regprocedure('public.admin_booking(uuid)') IS NOT NULL
             AND to_regprocedure('public.admin_businesses_list(text,text,text,text,integer,integer)') IS NOT NULL
             AND to_regprocedure('public.admin_business(uuid)') IS NOT NULL
             AND to_regprocedure('public.admin_find(text)') IS NOT NULL THEN 'ok' ELSE 'MISSING' END AS result
UNION ALL SELECT 'all of them for staff only',
       CASE WHEN (SELECT bool_and(pg_get_functiondef(p::regprocedure) LIKE '%is_admin()%')
                    FROM unnest(ARRAY['public.admin_bookings_list(text,text,text,text,integer,text,integer,integer)', 'public.admin_booking(uuid)',
                                      'public.admin_businesses_list(text,text,text,text,integer,integer)', 'public.admin_business(uuid)', 'public.admin_find(text)']) p)
             THEN 'ok' ELSE 'WRONG' END
UNION ALL SELECT 'nobody signed out can call them',
       CASE WHEN NOT has_function_privilege('anon', 'public.admin_bookings_list(text,text,text,text,integer,text,integer,integer)', 'EXECUTE')
             AND NOT has_function_privilege('anon', 'public.admin_booking(uuid)', 'EXECUTE')
             AND NOT has_function_privilege('anon', 'public.admin_businesses_list(text,text,text,text,integer,integer)', 'EXECUTE')
             AND NOT has_function_privilege('anon', 'public.admin_business(uuid)', 'EXECUTE')
             AND NOT has_function_privilege('anon', 'public.admin_find(text)', 'EXECUTE') THEN 'ok' ELSE 'WRONG' END
UNION ALL SELECT 'page steps helper is closed',
       CASE WHEN NOT has_function_privilege('authenticated', 'public.admin_business_steps(uuid)', 'EXECUTE') THEN 'ok' ELSE 'WRONG' END
UNION ALL SELECT 'a booking shows chat counts, never words',
       CASE WHEN pg_get_functiondef('public.admin_booking(uuid)'::regprocedure) NOT LIKE '%m.body%' THEN 'ok' ELSE 'WRONG' END
UNION ALL SELECT 'lists page in the database, 200 at most',
       CASE WHEN pg_get_functiondef('public.admin_bookings_list(text,text,text,text,integer,text,integer,integer)'::regprocedure) LIKE '%least(coalesce(p_limit, 50), 200)%' THEN 'ok' ELSE 'WRONG' END
UNION ALL SELECT 'the old lists are still there',
       CASE WHEN to_regprocedure('public.admin_bookings(text,text,integer,integer)') IS NOT NULL AND to_regprocedure('public.admin_businesses()') IS NOT NULL THEN 'ok' ELSE 'MISSING' END;
 