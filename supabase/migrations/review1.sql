-- review1: the Google Play reviewer's business (doc 39, phase 4, item 6; doc 47).
--   The reviewer accounts are known: review.owner@locappoint.com owns the review business and
--   review.client@locappoint.com books it. A business owned by an account on this list is a review
--   business, from the moment it is made: bookable like any other, but never in search, the front
--   board, popular searches, the WhatsApp assistant's directory, Browse, the sitemap or the admin
--   numbers, and kept by the launch-day clean-up. The review accounts are left out of admin's new
--   people too.
--   The search, board and admin functions are changed where they stand in the database, one line each:
--   each change finds its line in the live definition or stops the whole file, so nothing is guessed.
--   Safe to run again.

BEGIN;

-- 1. Who reviews.
CREATE TABLE IF NOT EXISTS public.review_accounts (
  email text PRIMARY KEY CHECK (email = lower(email)),
  note text,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.review_accounts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.review_accounts FROM anon, authenticated;
INSERT INTO public.review_accounts (email, note) VALUES
  ('review.owner@locappoint.com', 'Google Play reviewer, owner of the review business'),
  ('review.client@locappoint.com', 'Google Play reviewer, client')
ON CONFLICT (email) DO NOTHING;

CREATE OR REPLACE FUNCTION public.is_review_user(p_user uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT EXISTS (SELECT 1 FROM public.users u JOIN public.review_accounts r ON r.email = lower(u.email) WHERE u.id = p_user);
$function$;
REVOKE EXECUTE ON FUNCTION public.is_review_user(uuid) FROM PUBLIC, anon, authenticated;

-- 2. The flag on the business, kept from its owner, readable by the site like the demo flag.
ALTER TABLE public.businesses ADD COLUMN IF NOT EXISTS is_review boolean NOT NULL DEFAULT false;
GRANT SELECT (is_review) ON public.businesses TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.businesses_review()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
  NEW.is_review := public.is_review_user(NEW.user_id);
  RETURN NEW;
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.businesses_review() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS businesses_review ON public.businesses;
CREATE TRIGGER businesses_review
  BEFORE INSERT OR UPDATE OF user_id, is_review ON public.businesses
  FOR EACH ROW EXECUTE FUNCTION public.businesses_review();

UPDATE public.businesses SET is_review = is_review WHERE is_review IS DISTINCT FROM public.is_review_user(user_id);

-- 3. Leave review businesses out where people find businesses, and out of the admin numbers. Each
--    change is one line in the live function; if the line is not there, the file stops here.
CREATE OR REPLACE FUNCTION pg_temp.review_patch(p_name text, p_from text, p_to text)
 RETURNS void
 LANGUAGE plpgsql
AS $function$
DECLARE
  f record;
  v_def text;
  v_done integer := 0;
BEGIN
  FOR f IN SELECT p.oid FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname = p_name LOOP
    v_def := pg_get_functiondef(f.oid);
    IF position(p_to IN v_def) > 0 THEN
      v_done := v_done + 1;
    ELSIF position(p_from IN v_def) > 0 THEN
      EXECUTE replace(v_def, p_from, p_to);
      v_done := v_done + 1;
    END IF;
  END LOOP;
  IF v_done = 0 THEN
    RAISE EXCEPTION 'review1: public.% does not have the line it expects (%). Nothing was changed; send its definition.', p_name, p_from;
  END IF;
END;
$function$;

SELECT pg_temp.review_patch('engine_match',
  'WHERE b.is_active = true AND s.is_active = true',
  'WHERE b.is_active = true AND s.is_active = true AND NOT b.is_review');
SELECT pg_temp.review_patch('engine_popular',
  'WHERE b.is_active = true AND coalesce(b.is_demo, false) = false',
  'WHERE b.is_active = true AND coalesce(b.is_demo, false) = false AND NOT b.is_review');
SELECT pg_temp.review_patch('front_board',
  'AND b.is_active AND NOT b.is_demo',
  'AND b.is_active AND NOT b.is_demo AND NOT b.is_review');
SELECT pg_temp.review_patch('search_ai_context',
  'AND coalesce(b.is_demo, false) = false',
  'AND coalesce(b.is_demo, false) = false AND NOT b.is_review');
SELECT pg_temp.review_patch('wa_directory',
  'AND b.suspended_at IS NULL AND NOT b.is_demo',
  'AND b.suspended_at IS NULL AND NOT b.is_demo AND NOT b.is_review');
SELECT pg_temp.review_patch('admin_pulse',
  'WHERE NOT coalesce(b.is_demo, false) AND (v_country IS NULL OR b.country = v_country)',
  'WHERE NOT coalesce(b.is_demo, false) AND NOT b.is_review AND (v_country IS NULL OR b.country = v_country)');
SELECT pg_temp.review_patch('admin_pulse',
  'FROM public.users u WHERE u.created_at',
  'FROM public.users u WHERE NOT public.is_review_user(u.id) AND u.created_at');

-- 4. For the launch-day clean-up: what to keep.
CREATE OR REPLACE FUNCTION public.review_keep()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT jsonb_build_object(
    'businesses', coalesce((SELECT jsonb_agg(jsonb_build_object('id', b.id, 'slug', b.slug, 'name', b.business_name)) FROM public.businesses b WHERE b.is_review), '[]'::jsonb),
    'users', coalesce((SELECT jsonb_agg(jsonb_build_object('id', u.id, 'email', u.email)) FROM public.users u JOIN public.review_accounts r ON r.email = lower(u.email)), '[]'::jsonb)
  );
$function$;
REVOKE EXECUTE ON FUNCTION public.review_keep() FROM PUBLIC, anon, authenticated;

NOTIFY pgrst, 'reload schema';

COMMIT;
