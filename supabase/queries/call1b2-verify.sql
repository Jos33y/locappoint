-- call1b2 verify: every row should say ok.

SELECT 'Services can be offered first' AS "check",
       CASE WHEN EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'services' AND column_name = 'is_first')
            THEN 'ok (' || (SELECT count(*) FROM public.services WHERE is_first) || ' offered first)' ELSE 'FAIL' END AS result
UNION ALL
SELECT 'At most one per business',
       CASE WHEN NOT EXISTS (SELECT 1 FROM public.services WHERE is_first GROUP BY business_id HAVING count(*) > 1)
            THEN 'ok' ELSE 'FAIL: a business has two, the page shows the first in menu order' END
UNION ALL
SELECT 'Visitors can read it',
       CASE WHEN has_column_privilege('anon', 'public.services', 'is_first', 'SELECT') THEN 'ok' ELSE 'FAIL' END;
