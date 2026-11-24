-- call1b2: a service the business offers first (doc 37, discovery calls). Any service can be marked,
-- online or in person, free or paid; the business page shows it at the top as "Book a free call
-- first" (or visit), with its next free times. One per business: the app clears the others, and the
-- page takes the first in menu order if two ever are.
-- Needs call1b.sql. Safe to run again.

BEGIN;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                  WHERE table_schema = 'public' AND table_name = 'services' AND column_name = 'call_ways') THEN
    RAISE EXCEPTION 'Run call1b.sql first';
  END IF;
END
$$;

ALTER TABLE public.services ADD COLUMN IF NOT EXISTS is_first boolean NOT NULL DEFAULT false;

COMMIT;
