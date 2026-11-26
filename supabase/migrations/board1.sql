-- board1 (doc 43): the front page board shows real free times. Up to five, one per live business, the
-- next free time today or tomorrow for the business's first service at its place or online. Demo
-- businesses, businesses still in setup and visits at the client's place are left out. Anyone may
-- ask (the front page is public); a visitor asking too often gets an empty board, never an error.
-- Safe to run twice.

CREATE OR REPLACE FUNCTION public.front_board(p_market text)
RETURNS jsonb
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_tz text;
  v_now timestamp;
  v_today date;
  v_rows jsonb := '[]'::jsonb;
  v_day date;
  v_slot time;
  r record;
BEGIN
  SELECT m.timezone INTO v_tz FROM public.markets m WHERE m.code = p_market;
  IF v_tz IS NULL THEN
    RETURN '[]'::jsonb;
  END IF;
  IF NOT public.rate_ok(CASE WHEN public.request_origin() IS NOT NULL THEN 'board:' || public.request_origin() END, 60, 600) THEN
    RETURN '[]'::jsonb;
  END IF;
  v_now := now() AT TIME ZONE v_tz;
  v_today := v_now::date;

  FOR r IN
    SELECT b.id AS bid, b.business_name, b.slug, coalesce(nullif(b.locality, ''), b.city) AS area, b.currency,
           s.id AS sid, s.service_name, s.price, s.mode
      FROM public.businesses b
      JOIN LATERAL (
        SELECT sv.id, sv.service_name, sv.price,
               CASE WHEN 'at_business' = ANY (coalesce(sv.modes, ARRAY['at_business'])) THEN 'at_business' ELSE 'online' END AS mode
          FROM public.services sv
         WHERE sv.business_id = b.id AND sv.is_active AND NOT sv.is_addon AND sv.duration_minutes > 0
           AND (coalesce(sv.modes, ARRAY['at_business']) && ARRAY['at_business', 'online'])
         ORDER BY sv.sort_order, sv.price
         LIMIT 1
      ) s ON true
     WHERE b.market = p_market AND b.is_active AND NOT b.is_demo AND b.launched_at IS NOT NULL AND b.slug IS NOT NULL
     ORDER BY random()
     LIMIT 12
  LOOP
    EXIT WHEN jsonb_array_length(v_rows) >= 5;
    FOREACH v_day IN ARRAY ARRAY[v_today, v_today + 1] LOOP
      SELECT sl.slot_time INTO v_slot
        FROM public.get_available_slots(p_business_id => r.bid, p_service_id => r.sid, p_date => v_day, p_mode => r.mode) sl
       WHERE v_day > v_today OR sl.slot_time > v_now::time
       ORDER BY sl.slot_time
       LIMIT 1;
      IF v_slot IS NOT NULL THEN
        v_rows := v_rows || jsonb_build_object(
          'business_name', r.business_name, 'slug', r.slug, 'area', r.area, 'currency', r.currency,
          'service_id', r.sid, 'service_name', r.service_name, 'price', r.price, 'mode', r.mode,
          'date', v_day, 'time', to_char(v_slot, 'HH24:MI'), 'today', v_day = v_today);
        EXIT;
      END IF;
    END LOOP;
  END LOOP;

  RETURN (SELECT coalesce(jsonb_agg(x ORDER BY x->>'date', x->>'time'), '[]'::jsonb) FROM jsonb_array_elements(v_rows) x);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.front_board(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.front_board(text) TO anon, authenticated, service_role;

-- Check (expect: a list, empty until a business in the country is live with free times):
-- SELECT public.front_board('pt');
