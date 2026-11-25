-- adminfix1 verify: run after adminfix1.sql. Every line should read ok.
SELECT 'photos keep what the check said about contact' AS check,
       CASE WHEN EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'business_photos' AND column_name = 'check_contact') THEN 'ok' ELSE 'MISSING' END AS result
UNION ALL SELECT 'contact seen by the check stops the photo',
       CASE WHEN pg_get_functiondef('public.gallery_decide(uuid,text,text,boolean,text)'::regprocedure) LIKE '%v_found IS NOT NULL OR v_seen%' THEN 'ok' ELSE 'WRONG' END
UNION ALL SELECT 'a short number goes to a person',
       CASE WHEN pg_get_functiondef('public.gallery_decide(uuid,text,text,boolean,text)'::regprocedure) LIKE '%v_short%' THEN 'ok' ELSE 'WRONG' END
UNION ALL SELECT 'the decision is still for the function only',
       CASE WHEN NOT has_function_privilege('authenticated', 'public.gallery_decide(uuid,text,text,boolean,text)', 'EXECUTE')
             AND NOT has_function_privilege('anon', 'public.gallery_decide(uuid,text,text,boolean,text)', 'EXECUTE') THEN 'ok' ELSE 'WRONG' END
UNION ALL SELECT 'staff queue shows the contact flag',
       CASE WHEN pg_get_functiondef('public.admin_gallery(text)'::regprocedure) LIKE '%check_contact%' THEN 'ok' ELSE 'WRONG' END
UNION ALL SELECT 'checked photos have the flag filled in',
       CASE WHEN NOT EXISTS (SELECT 1 FROM public.business_photos WHERE checked_at IS NOT NULL AND check_contact IS NULL) THEN 'ok' ELSE 'WRONG' END;
