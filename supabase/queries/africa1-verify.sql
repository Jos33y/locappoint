-- africa1 verify: every row should say ok.
SELECT 'currency is a plain column' AS check_name,
       CASE WHEN (SELECT is_generated FROM information_schema.columns WHERE table_schema = 'public'
                   AND table_name = 'businesses' AND column_name = 'currency') = 'NEVER' THEN 'ok' ELSE 'not yet' END AS result
UNION ALL
SELECT 'Ghana prices in cedi, Zimbabwe in dollars',
       CASE WHEN public.country_currency('GH') = 'GHS' AND public.country_currency('ZW') = 'USD'
             AND public.country_currency('PT') = 'EUR' AND public.country_currency('NG') = 'NGN' THEN 'ok' ELSE 'wrong' END
UNION ALL
SELECT 'every business carries its country''s currency',
       CASE WHEN NOT EXISTS (SELECT 1 FROM public.businesses
                              WHERE public.country_currency(country) IS NOT NULL
                                AND currency IS DISTINCT FROM public.country_currency(country)) THEN 'ok' ELSE 'some differ' END
UNION ALL
SELECT 'bookings may be in cedi',
       CASE WHEN pg_get_constraintdef((SELECT oid FROM pg_constraint WHERE conname = 'appointments_currency')) LIKE '%GHS%'
            THEN 'ok' ELSE 'not yet' END
UNION ALL
SELECT 'online payment stays euro and naira',
       CASE WHEN NOT EXISTS (SELECT 1 FROM public.markets WHERE currency NOT IN ('EUR', 'NGN')) THEN 'ok' ELSE 'check markets' END;
