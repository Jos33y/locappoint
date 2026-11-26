-- home2 (doc 43): the front page for both sides, /explore, /for-business and /pricing.
-- 1. Traffic counts each new page in its own group; /businesses (now a redirect) counts as Explore.
-- 2. The new page addresses, and the city and country pages still to come, can never be a business's
--    web address. Mirrors src/constants/reservedSlugs.js.
-- Safe to run twice.

CREATE OR REPLACE FUNCTION public.site_page(p_path text)
RETURNS text[]
LANGUAGE plpgsql
IMMUTABLE
SET search_path TO ''
AS $$
DECLARE
  v text := lower(coalesce(p_path, '/'));
  v_parts text[];
BEGIN
  v := split_part(split_part(v, '?', 1), '#', 1);
  v := regexp_replace(v, '/+$', '');
  IF v = '' THEN v := '/'; END IF;
  IF v !~ '^/[a-z0-9/_.-]*$' THEN RETURN ARRAY['other', '/other']; END IF;
  IF v ~ '^/(portal|client|admin|b|me|join|team|chat|call|r|pay|payouts|forgot-password|reset-password|auth/confirm)(/|$)' THEN
    RETURN NULL;
  END IF;
  v_parts := string_to_array(trim(both '/' from v), '/');
  RETURN CASE
    WHEN v = '/' THEN ARRAY['home', '/']
    WHEN v IN ('/explore', '/businesses') THEN ARRAY['explore', '/explore']
    WHEN v = '/for-business' THEN ARRAY['for_business', v]
    WHEN v = '/pricing' THEN ARRAY['pricing', v]
    WHEN v = '/app' THEN ARRAY['app', v]
    WHEN v ~ '^/auth' THEN ARRAY['auth', '/auth']
    WHEN v ~ '^/(legal|privacy|terms)(/|$)' THEN ARRAY['legal', left(v, 60)]
    WHEN v ~ '^/(contact|partnership)$' THEN ARRAY['contact', v]
    WHEN v ~ '^/help(/|$)' THEN ARRAY['help', left(v, 120)]
    WHEN v ~ '^/blog(/|$)' THEN ARRAY['blog', left(v, 120)]
    WHEN v ~ '^/guides?(/|$)' THEN ARRAY['guides', left(v, 120)]
    WHEN v ~ '^/(lisbon|lisboa|porto|lagos|abuja|portugal|nigeria|cities)(/|$)' THEN ARRAY['places', left(v, 120)]
    WHEN array_length(v_parts, 1) = 1 THEN ARRAY['business', left(v, 80)]
    ELSE ARRAY['other', '/other']
  END;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.site_page(text) FROM PUBLIC, anon, authenticated;

-- Any business already holding one of these addresses is listed, and the rule is added without
-- touching it; a person fixes those by hand, then runs the VALIDATE line at the bottom.
DO $$
DECLARE
  r record;
BEGIN
  FOR r IN
    SELECT id, slug FROM public.businesses
     WHERE slug IN ('explore', 'for-business', 'pricing', 'cities', 'porto', 'lisbon', 'lisboa', 'lagos', 'portugal', 'nigeria')
  LOOP
    RAISE NOTICE 'Business % already uses the address /%: change it before validating.', r.id, r.slug;
  END LOOP;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'businesses_slug_pages' AND conrelid = 'public.businesses'::regclass) THEN
    ALTER TABLE public.businesses
      ADD CONSTRAINT businesses_slug_pages
      CHECK (slug IS NULL OR slug NOT IN ('explore', 'for-business', 'pricing', 'cities', 'porto', 'lisbon', 'lisboa', 'lagos', 'portugal', 'nigeria'))
      NOT VALID;
  END IF;

  BEGIN
    ALTER TABLE public.businesses VALIDATE CONSTRAINT businesses_slug_pages;
  EXCEPTION WHEN check_violation THEN
    RAISE NOTICE 'businesses_slug_pages is in place for new addresses; existing ones above still need changing.';
  END;
END $$;

-- Check (expect: the groups, then true):
-- SELECT public.site_page('/explore'), public.site_page('/businesses?q=nails'), public.site_page('/for-business'), public.site_page('/pricing');
-- SELECT convalidated FROM pg_constraint WHERE conname = 'businesses_slug_pages';
