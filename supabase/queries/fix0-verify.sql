-- fix0 verify: every row should say ok.

WITH f AS (
  SELECT p.proname AS n, pg_get_function_identity_arguments(p.oid) AS a, pg_get_functiondef(p.oid) AS d
    FROM pg_proc p JOIN pg_namespace s ON s.oid = p.pronamespace
   WHERE s.nspname = 'public' AND p.prokind = 'f'
),
ng AS (
  SELECT DISTINCT ON (b.market) b.id, b.market FROM public.businesses b WHERE b.country = 'NG' ORDER BY b.market, b.created_at
)
SELECT 'WhatsApp bookings get WhatsApp news' AS "check",
       CASE WHEN (SELECT d FROM f WHERE n = 'send_booking_notice') LIKE '%wa_client_notice(a, p_kind, v_payload, p_key)%' THEN 'ok' ELSE 'FAIL' END AS result
UNION ALL
SELECT 'WhatsApp bookings with an email get emails',
       CASE WHEN (SELECT d FROM f WHERE n = 'send_booking_notice') LIKE '%a.source IN (''web'', ''whatsapp'')%' THEN 'ok' ELSE 'FAIL' END
UNION ALL
SELECT 'Emails carry join link, place, address and group size',
       CASE WHEN (SELECT d FROM f WHERE n = 'booking_notice_payload') LIKE '%''meeting_url''%'
             AND (SELECT d FROM f WHERE n = 'booking_notice_payload') LIKE '%''client_address''%'
             AND (SELECT d FROM f WHERE n = 'booking_notice_payload') LIKE '%''people''%' THEN 'ok' ELSE 'FAIL' END
UNION ALL
SELECT 'Manage page carries mode, join link and group size',
       CASE WHEN (SELECT d FROM f WHERE n = 'booking_by_link') LIKE '%''mode''%'
             AND (SELECT d FROM f WHERE n = 'booking_by_link') LIKE '%''meeting_url''%'
             AND (SELECT d FROM f WHERE n = 'booking_by_link') LIKE '%''max_people''%' THEN 'ok' ELSE 'FAIL' END
UNION ALL
SELECT 'Client fee uses the bands, business fee carries VAT',
       CASE WHEN (SELECT d FROM f WHERE n = 'payment_terms') LIKE '%client_fee_of(%'
             AND (SELECT d FROM f WHERE n = 'payment_terms') LIKE '%business_fee_vat_pct%' THEN 'ok' ELSE 'FAIL' END
UNION ALL
SELECT 'Nigeria client fee at NGN 10,000 is NGN 200 (' || coalesce(string_agg(DISTINCT ng.market, ', '), 'no Nigerian business') || ')',
       CASE WHEN count(ng.id) = 0 THEN 'ok (nothing to test with)'
            WHEN bool_and((SELECT t.client_fee FROM public.payment_terms(ng.id, 10000) t) = 200) THEN 'ok'
            ELSE 'FAIL: ' || string_agg(ng.market || ' ' || (SELECT t.client_fee FROM public.payment_terms(ng.id, 10000) t)::text, ', ') END
  FROM ng
UNION ALL
SELECT 'VAT on the business fee, by market',
       'ok (' || (SELECT string_agg(r.market || ' ' || r.business_fee_vat_pct || '%', ', ' ORDER BY r.market) FROM public.market_rules r) || ')'
UNION ALL
SELECT 'Payments job retries card clean-ups',
       CASE WHEN (SELECT command FROM cron.job WHERE jobname = 'payments-every-minute') LIKE '%payment_cleanup%' THEN 'ok' ELSE 'FAIL' END
UNION ALL
SELECT 'Old 10-argument book_appointment gone',
       CASE WHEN (SELECT count(*) FROM f WHERE n = 'book_appointment') = 1 THEN 'ok' ELSE 'FAIL: ' || (SELECT count(*) FROM f WHERE n = 'book_appointment') || ' versions' END
UNION ALL
SELECT 'Old 3-argument payment_quote gone',
       CASE WHEN (SELECT count(*) FROM f WHERE n = 'payment_quote') = 1 THEN 'ok' ELSE 'FAIL: ' || (SELECT count(*) FROM f WHERE n = 'payment_quote') || ' versions' END;
