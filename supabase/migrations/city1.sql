-- city1 (doc 43): the guides, blog, help and about pages can never be a business's web address.
-- Mirrors src/constants/reservedSlugs.js. The city pages (/porto, /lisbon, /lagos) are reserved by
-- businesses_slug_pages (home2.sql). Safe to run twice.

DO $$
DECLARE
  r record;
BEGIN
  FOR r IN
    SELECT id, slug FROM public.businesses WHERE slug IN ('guides', 'blog', 'help', 'about')
  LOOP
    RAISE NOTICE 'Business % already uses the address /%: change it before validating.', r.id, r.slug;
  END LOOP;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'businesses_slug_learn' AND conrelid = 'public.businesses'::regclass) THEN
    ALTER TABLE public.businesses
      ADD CONSTRAINT businesses_slug_learn
      CHECK (slug IS NULL OR slug NOT IN ('guides', 'blog', 'help', 'about'))
      NOT VALID;
  END IF;

  BEGIN
    ALTER TABLE public.businesses VALIDATE CONSTRAINT businesses_slug_learn;
  EXCEPTION WHEN check_violation THEN
    RAISE NOTICE 'businesses_slug_learn is in place for new addresses; existing ones above still need changing.';
  END;
END $$;

-- Check: one row, convalidated true.
SELECT conname, convalidated FROM pg_constraint WHERE conname = 'businesses_slug_learn';
