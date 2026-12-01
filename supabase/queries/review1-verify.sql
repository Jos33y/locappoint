-- review1 verify: every row should say ok.
SELECT 'the two review accounts are listed' AS check_name,
       CASE WHEN (SELECT count(*) FROM public.review_accounts WHERE email IN ('review.owner@locappoint.com', 'review.client@locappoint.com')) = 2 THEN 'ok' ELSE 'missing' END AS result
UNION ALL
SELECT 'search leaves review businesses out',
       CASE WHEN pg_get_functiondef((SELECT oid FROM pg_proc WHERE proname = 'engine_match' AND pronamespace = 'public'::regnamespace LIMIT 1)) LIKE '%NOT b.is_review%' THEN 'ok' ELSE 'not yet' END
UNION ALL
SELECT 'front board, popular, AI search and WhatsApp too',
       CASE WHEN (SELECT bool_and(pg_get_functiondef(p.oid) LIKE '%NOT b.is_review%') FROM pg_proc p
                   WHERE p.pronamespace = 'public'::regnamespace AND p.proname IN ('front_board', 'engine_popular', 'search_ai_context', 'wa_directory')) THEN 'ok' ELSE 'not yet' END
UNION ALL
SELECT 'admin numbers leave them out',
       CASE WHEN (SELECT bool_and(pg_get_functiondef(p.oid) LIKE '%NOT b.is_review%' AND pg_get_functiondef(p.oid) LIKE '%is_review_user(u.id)%') FROM pg_proc p
                   WHERE p.pronamespace = 'public'::regnamespace AND p.proname = 'admin_pulse') THEN 'ok' ELSE 'not yet' END
UNION ALL
SELECT 'every review account''s business is flagged',
       CASE WHEN NOT EXISTS (SELECT 1 FROM public.businesses b WHERE b.is_review IS DISTINCT FROM public.is_review_user(b.user_id)) THEN 'ok' ELSE 'some differ' END;
