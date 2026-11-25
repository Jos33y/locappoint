-- gallery1: the work gallery (doc 41, section 0). Up to 12 photos per business, each tied to one of
-- its services or to none. A photo arrives in a private inbox, the gallery function checks it (unsafe
-- content, and contact details written in it), and only a photo that may be shown is copied to the
-- public bucket. A new business's first photos wait for staff; once staff have approved one of its
-- photos, its later photos go live as soon as they pass the checks. Clients can report a photo.
-- Safe to run twice. No column is added to businesses or appointments.

-- 1. Two buckets: the private inbox the owner uploads to, and the public gallery only the gallery
--    function writes to. Paths are {business_id}/{photo_id}.jpg in both.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('gallery-inbox', 'gallery-inbox', false, 5242880, ARRAY['image/jpeg', 'image/webp']),
       ('gallery', 'gallery', true, 5242880, ARRAY['image/jpeg', 'image/webp'])
ON CONFLICT (id) DO UPDATE
   SET public = EXCLUDED.public,
       file_size_limit = EXCLUDED.file_size_limit,
       allowed_mime_types = EXCLUDED.allowed_mime_types;

-- The owner writes, reads and deletes in their own folder of the inbox (owns_media_path, onboarding-a).
-- Staff read the inbox to review. Nobody but the gallery function writes the public bucket.
DROP POLICY IF EXISTS gallery_inbox_owner_insert ON storage.objects;
CREATE POLICY gallery_inbox_owner_insert ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'gallery-inbox' AND public.owns_media_path(name));

DROP POLICY IF EXISTS gallery_inbox_owner_read ON storage.objects;
CREATE POLICY gallery_inbox_owner_read ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'gallery-inbox' AND (public.owns_media_path(name) OR public.is_admin()));

DROP POLICY IF EXISTS gallery_inbox_owner_delete ON storage.objects;
CREATE POLICY gallery_inbox_owner_delete ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'gallery-inbox' AND public.owns_media_path(name));

-- 2. The photos. state: checking (just arrived), review (waits for staff), live (on the page),
--    stopped (not shown, with the reason the owner reads), removed (deleted by the owner).
CREATE TABLE IF NOT EXISTS public.business_photos (
  id uuid PRIMARY KEY,
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  service_id uuid REFERENCES public.services(id) ON DELETE SET NULL,
  inbox_path text NOT NULL,
  public_path text,
  width integer CHECK (width BETWEEN 1 AND 10000),
  height integer CHECK (height BETWEEN 1 AND 10000),
  sort_order integer NOT NULL DEFAULT 0,
  state text NOT NULL DEFAULT 'checking' CHECK (state IN ('checking', 'review', 'live', 'stopped', 'removed')),
  reason text CHECK (reason IN ('unsafe', 'contact', 'not_theirs', 'quality')),
  check_safe text CHECK (check_safe IN ('yes', 'no', 'unsure')),
  check_text text,
  check_note text,
  checked_at timestamptz,
  asked_review_at timestamptz,
  decided_by uuid,
  decided_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS business_photos_business ON public.business_photos (business_id, state, sort_order);
CREATE INDEX IF NOT EXISTS business_photos_state ON public.business_photos (state, created_at);
ALTER TABLE public.business_photos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.business_photos FROM anon, authenticated;
-- The public page reads live photos directly: only what it needs, never the check results.
GRANT SELECT (id, business_id, service_id, public_path, width, height, sort_order, state) ON public.business_photos TO anon, authenticated;
DROP POLICY IF EXISTS business_photos_live_read ON public.business_photos;
CREATE POLICY business_photos_live_read ON public.business_photos
  FOR SELECT TO anon, authenticated
  USING (state = 'live');

-- Reports from clients. One row per report; staff clear them by keeping or removing the photo.
CREATE TABLE IF NOT EXISTS public.gallery_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  photo_id uuid NOT NULL REFERENCES public.business_photos(id) ON DELETE CASCADE,
  reporter uuid,
  reason text NOT NULL CHECK (reason IN ('unsafe', 'contact', 'not_theirs')),
  created_at timestamptz NOT NULL DEFAULT now(),
  handled_at timestamptz
);
CREATE INDEX IF NOT EXISTS gallery_reports_open ON public.gallery_reports (photo_id) WHERE handled_at IS NULL;
ALTER TABLE public.gallery_reports ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.gallery_reports FROM anon, authenticated;

-- 3. Helpers.
CREATE OR REPLACE FUNCTION public.gallery_max() RETURNS integer LANGUAGE sql IMMUTABLE SET search_path TO '' AS $$ SELECT 12 $$;

-- The owner check for the gallery function, which runs as the service role and passes the user.
CREATE OR REPLACE FUNCTION public.gallery_owner(p_business uuid, p_user uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.business_members m
     WHERE m.business_id = p_business AND m.user_id = p_user AND m.status = 'active' AND m.role = 'owner')
$function$;

-- A business is trusted once staff have approved one of its photos.
CREATE OR REPLACE FUNCTION public.gallery_trusted(p_business uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT EXISTS (SELECT 1 FROM public.business_photos p WHERE p.business_id = p_business AND p.state = 'live' AND p.decided_by IS NOT NULL)
$function$;

CREATE OR REPLACE FUNCTION public.gallery_row(p public.business_photos)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT jsonb_build_object(
    'id', p.id, 'business_id', p.business_id, 'service_id', p.service_id,
    'service_name', (SELECT s.service_name FROM public.services s WHERE s.id = p.service_id),
    'state', p.state, 'reason', p.reason, 'inbox_path', p.inbox_path, 'public_path', p.public_path,
    'width', p.width, 'height', p.height, 'sort_order', p.sort_order,
    'asked_review', p.asked_review_at IS NOT NULL, 'created_at', p.created_at)
$function$;

-- 4. The owner's side.
CREATE OR REPLACE FUNCTION public.gallery_mine(p_business uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
  IF NOT public.is_business_owner(p_business) THEN
    RAISE EXCEPTION 'Only the owner can change the gallery' USING ERRCODE = '42501';
  END IF;
  RETURN jsonb_build_object(
    'max', public.gallery_max(),
    'trusted', public.gallery_trusted(p_business),
    'photos', coalesce((SELECT jsonb_agg(public.gallery_row(p) ORDER BY p.sort_order, p.created_at)
                          FROM public.business_photos p WHERE p.business_id = p_business AND p.state <> 'removed'), '[]'::jsonb));
END;
$function$;

-- A photo the owner has just uploaded to the inbox: checked in the gallery function next.
CREATE OR REPLACE FUNCTION public.gallery_add(p_business uuid, p_id uuid, p_service uuid, p_width integer, p_height integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_path text := p_business::text || '/' || p_id::text || '.jpg';
  p public.business_photos;
BEGIN
  IF NOT public.is_business_owner(p_business) THEN
    RAISE EXCEPTION 'Only the owner can change the gallery' USING ERRCODE = '42501';
  END IF;
  -- One at a time per business, so two uploads at once cannot both take the twelfth place.
  PERFORM 1 FROM public.businesses b WHERE b.id = p_business FOR UPDATE;
  IF (SELECT count(*) FROM public.business_photos x WHERE x.business_id = p_business AND x.state <> 'removed') >= public.gallery_max() THEN
    RAISE EXCEPTION 'Your gallery is full: 12 photos. Delete one to add another.' USING ERRCODE = '22023';
  END IF;
  IF p_service IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.services s WHERE s.id = p_service AND s.business_id = p_business) THEN
    RAISE EXCEPTION 'Pick one of your own services' USING ERRCODE = '22023';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM storage.objects o WHERE o.bucket_id = 'gallery-inbox' AND o.name = v_path) THEN
    RAISE EXCEPTION 'The photo did not arrive. Try the upload again.' USING ERRCODE = '22023';
  END IF;
  INSERT INTO public.business_photos (id, business_id, service_id, inbox_path, width, height, sort_order)
  VALUES (p_id, p_business, p_service, v_path, p_width, p_height,
          coalesce((SELECT max(x.sort_order) + 1 FROM public.business_photos x WHERE x.business_id = p_business), 0))
  ON CONFLICT (id) DO NOTHING
  RETURNING * INTO p;
  IF p.id IS NULL THEN
    RAISE EXCEPTION 'That photo is already in your gallery' USING ERRCODE = '22023';
  END IF;
  RETURN public.gallery_row(p);
END;
$function$;

CREATE OR REPLACE FUNCTION public.gallery_set_service(p_photo uuid, p_service uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  p public.business_photos;
BEGIN
  SELECT * INTO p FROM public.business_photos WHERE id = p_photo AND state <> 'removed';
  IF p.id IS NULL OR NOT public.is_business_owner(p.business_id) THEN
    RAISE EXCEPTION 'We could not find that photo' USING ERRCODE = 'P0002';
  END IF;
  IF p_service IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.services s WHERE s.id = p_service AND s.business_id = p.business_id) THEN
    RAISE EXCEPTION 'Pick one of your own services' USING ERRCODE = '22023';
  END IF;
  UPDATE public.business_photos SET service_id = p_service WHERE id = p.id RETURNING * INTO p;
  RETURN public.gallery_row(p);
END;
$function$;

-- The order on the page: the ids in the order the owner wants. Ids not given keep their place after.
CREATE OR REPLACE FUNCTION public.gallery_order(p_business uuid, p_ids uuid[])
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
  IF NOT public.is_business_owner(p_business) THEN
    RAISE EXCEPTION 'Only the owner can change the gallery' USING ERRCODE = '42501';
  END IF;
  UPDATE public.business_photos p
     SET sort_order = coalesce(array_position(p_ids, p.id) - 1, cardinality(p_ids) + p.sort_order)
   WHERE p.business_id = p_business AND p.state <> 'removed';
END;
$function$;

-- The owner thinks a stopped photo was stopped wrongly: it goes to staff.
CREATE OR REPLACE FUNCTION public.gallery_ask_review(p_photo uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  p public.business_photos;
BEGIN
  SELECT * INTO p FROM public.business_photos WHERE id = p_photo;
  IF p.id IS NULL OR NOT public.is_business_owner(p.business_id) THEN
    RAISE EXCEPTION 'We could not find that photo' USING ERRCODE = 'P0002';
  END IF;
  IF p.state <> 'stopped' THEN
    RAISE EXCEPTION 'Only a photo that is not shown can be sent for a look' USING ERRCODE = '22023';
  END IF;
  IF p.asked_review_at IS NOT NULL THEN
    RAISE EXCEPTION 'You already asked us to look at this photo' USING ERRCODE = '22023';
  END IF;
  UPDATE public.business_photos SET state = 'review', asked_review_at = now() WHERE id = p.id RETURNING * INTO p;
  RETURN public.gallery_row(p);
END;
$function$;

-- 5. The gallery function's side (service role only).
-- The check's result decides where the photo goes. Contact details are decided by the same rules as the
-- booking chat (chat_has_contact) on the text read from the photo, not by the model's opinion; a model
-- that only suspects contact details, or is unsure, sends the photo to staff. Returns publish = true
-- when the photo may go live now: the function copies it to the public bucket, then calls gallery_publish.
CREATE OR REPLACE FUNCTION public.gallery_decide(p_photo uuid, p_safe text, p_text text, p_hint boolean, p_note text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  p public.business_photos;
  v_found text := public.chat_has_contact(p_text);
  v_state text;
  v_reason text;
BEGIN
  SELECT * INTO p FROM public.business_photos WHERE id = p_photo FOR UPDATE;
  IF p.id IS NULL OR p.state <> 'checking' THEN
    RETURN jsonb_build_object('state', p.state, 'publish', false);
  END IF;
  IF p_safe = 'no' THEN
    v_state := 'stopped'; v_reason := 'unsafe';
  ELSIF v_found IS NOT NULL THEN
    v_state := 'stopped'; v_reason := 'contact';
  ELSIF p_safe IS DISTINCT FROM 'yes' OR coalesce(p_hint, false) OR NOT public.gallery_trusted(p.business_id) THEN
    v_state := 'review';
  ELSE
    v_state := 'live';
  END IF;
  UPDATE public.business_photos
     SET check_safe = CASE WHEN p_safe IN ('yes', 'no', 'unsure') THEN p_safe END,
         check_text = left(coalesce(p_text, ''), 2000),
         check_note = left(concat_ws('. ', CASE WHEN v_found IS NOT NULL THEN 'Contact rules: ' || v_found END, nullif(trim(coalesce(p_note, '')), '')), 300),
         checked_at = now(),
         state = CASE WHEN v_state = 'live' THEN 'checking' ELSE v_state END,
         reason = v_reason
   WHERE id = p.id;
  RETURN jsonb_build_object('state', v_state, 'reason', v_reason, 'publish', v_state = 'live');
END;
$function$;

-- The copy is in the public bucket: the photo goes live. p_by is the staff member who approved it, or
-- null when the checks alone decided.
CREATE OR REPLACE FUNCTION public.gallery_publish(p_photo uuid, p_path text, p_by uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  p public.business_photos;
BEGIN
  UPDATE public.business_photos
     SET state = 'live', reason = NULL, public_path = p_path,
         decided_by = coalesce(p_by, decided_by), decided_at = CASE WHEN p_by IS NOT NULL THEN now() ELSE decided_at END
   WHERE id = p_photo AND state <> 'removed'
  RETURNING * INTO p;
  IF p.id IS NULL THEN RAISE EXCEPTION 'We could not find that photo' USING ERRCODE = 'P0002'; END IF;
  UPDATE public.gallery_reports SET handled_at = now() WHERE photo_id = p.id AND handled_at IS NULL AND p_by IS NOT NULL;
  RETURN public.gallery_row(p);
END;
$function$;

-- Staff stop a photo (with the reason the owner reads), or the owner deletes one (no reason).
-- Returns the paths for the function to delete: the public copy always; the inbox copy only when the
-- owner deleted it, so an owner still sees which photo staff stopped.
CREATE OR REPLACE FUNCTION public.gallery_take_down(p_photo uuid, p_reason text, p_by uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  p public.business_photos;
  v_public text;
BEGIN
  SELECT * INTO p FROM public.business_photos WHERE id = p_photo FOR UPDATE;
  IF p.id IS NULL OR p.state = 'removed' THEN RAISE EXCEPTION 'We could not find that photo' USING ERRCODE = 'P0002'; END IF;
  IF p_reason IS NOT NULL AND p_reason NOT IN ('unsafe', 'contact', 'not_theirs', 'quality') THEN
    RAISE EXCEPTION 'Pick a reason the owner will read' USING ERRCODE = '22023';
  END IF;
  v_public := p.public_path;
  UPDATE public.business_photos
     SET state = CASE WHEN p_reason IS NULL THEN 'removed' ELSE 'stopped' END,
         reason = p_reason, public_path = NULL,
         decided_by = CASE WHEN p_reason IS NOT NULL THEN p_by ELSE decided_by END,
         decided_at = CASE WHEN p_reason IS NOT NULL THEN now() ELSE decided_at END
   WHERE id = p.id;
  UPDATE public.gallery_reports SET handled_at = now() WHERE photo_id = p.id AND handled_at IS NULL;
  RETURN jsonb_build_object('public_path', v_public, 'inbox_path', CASE WHEN p_reason IS NULL THEN p.inbox_path END, 'business_id', p.business_id);
END;
$function$;

-- 6. Reports from the public page. Anyone may report a live photo; a burst on one photo is capped.
CREATE OR REPLACE FUNCTION public.gallery_report(p_photo uuid, p_reason text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
  IF p_reason NOT IN ('unsafe', 'contact', 'not_theirs') THEN
    RAISE EXCEPTION 'Pick what is wrong with the photo' USING ERRCODE = '22023';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.business_photos p WHERE p.id = p_photo AND p.state = 'live') THEN
    RAISE EXCEPTION 'That photo is no longer shown' USING ERRCODE = 'P0002';
  END IF;
  IF (SELECT count(*) FROM public.gallery_reports r WHERE r.photo_id = p_photo AND r.created_at > now() - interval '1 hour') >= 10 THEN
    RETURN;
  END IF;
  IF auth.uid() IS NOT NULL AND EXISTS (SELECT 1 FROM public.gallery_reports r WHERE r.photo_id = p_photo AND r.reporter = auth.uid() AND r.handled_at IS NULL) THEN
    RETURN;
  END IF;
  INSERT INTO public.gallery_reports (photo_id, reporter, reason) VALUES (p_photo, auth.uid(), p_reason);
END;
$function$;

-- 7. Staff. Views: first (waiting for staff), reported (live with open reports), stopped (by the checks
--    or by staff, last 30 days), removed (deleted by owners, last 30 days). Grouped by business.
CREATE OR REPLACE FUNCTION public.admin_gallery(p_view text DEFAULT 'first')
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_view text := CASE WHEN p_view IN ('first', 'reported', 'stopped', 'removed') THEN p_view ELSE 'first' END;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Staff only' USING ERRCODE = '42501';
  END IF;
  RETURN jsonb_build_object(
    'view', v_view,
    'counts', jsonb_build_object(
      'first', (SELECT count(*) FROM public.business_photos WHERE state = 'review'),
      'reported', (SELECT count(DISTINCT r.photo_id) FROM public.gallery_reports r JOIN public.business_photos p ON p.id = r.photo_id WHERE r.handled_at IS NULL AND p.state = 'live'),
      'stopped', (SELECT count(*) FROM public.business_photos WHERE state = 'stopped' AND coalesce(decided_at, checked_at, created_at) > now() - interval '30 days'),
      'removed', (SELECT count(*) FROM public.business_photos WHERE state = 'removed' AND created_at > now() - interval '30 days')),
    'last_decision', (SELECT jsonb_build_object('at', p.decided_at, 'by', coalesce(u.full_name, u.email))
                        FROM public.business_photos p LEFT JOIN public.users u ON u.id = p.decided_by
                       WHERE p.decided_at IS NOT NULL ORDER BY p.decided_at DESC LIMIT 1),
    'groups', coalesce((
      SELECT jsonb_agg(g ORDER BY g->>'oldest')
        FROM (
          SELECT jsonb_build_object(
                   'business_id', b.id, 'name', b.business_name, 'slug', b.slug, 'city', b.city,
                   'launched_at', b.launched_at, 'trusted', public.gallery_trusted(b.id),
                   'oldest', min(p.created_at),
                   'photos', jsonb_agg(public.gallery_row(p) || jsonb_build_object(
                       'check_safe', p.check_safe, 'check_text', p.check_text, 'check_note', p.check_note,
                       'checked_at', p.checked_at,
                       'reports', (SELECT coalesce(jsonb_agg(jsonb_build_object('reason', r.reason, 'at', r.created_at) ORDER BY r.created_at), '[]'::jsonb)
                                     FROM public.gallery_reports r WHERE r.photo_id = p.id AND r.handled_at IS NULL))
                     ORDER BY p.created_at)) AS g
            FROM public.business_photos p
            JOIN public.businesses b ON b.id = p.business_id
           WHERE CASE v_view
                   WHEN 'first' THEN p.state = 'review'
                   WHEN 'reported' THEN p.state = 'live' AND EXISTS (SELECT 1 FROM public.gallery_reports r WHERE r.photo_id = p.id AND r.handled_at IS NULL)
                   WHEN 'stopped' THEN p.state = 'stopped' AND coalesce(p.decided_at, p.checked_at, p.created_at) > now() - interval '30 days'
                   ELSE p.state = 'removed' AND p.created_at > now() - interval '30 days'
                 END
           GROUP BY b.id
           LIMIT 50) s(g)), '[]'::jsonb));
END;
$function$;

-- A report that does not hold up: the photo stays, the reports are closed.
CREATE OR REPLACE FUNCTION public.admin_gallery_keep(p_photo uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Staff only' USING ERRCODE = '42501';
  END IF;
  UPDATE public.gallery_reports SET handled_at = now() WHERE photo_id = p_photo AND handled_at IS NULL;
END;
$function$;

-- 8. Who may call what.
REVOKE EXECUTE ON FUNCTION public.gallery_owner(uuid, uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.gallery_trusted(uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.gallery_row(public.business_photos) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.gallery_decide(uuid, text, text, boolean, text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.gallery_publish(uuid, text, uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.gallery_take_down(uuid, text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.gallery_owner(uuid, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.gallery_trusted(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.gallery_decide(uuid, text, text, boolean, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.gallery_publish(uuid, text, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.gallery_take_down(uuid, text, uuid) TO service_role;

REVOKE EXECUTE ON FUNCTION public.gallery_mine(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.gallery_add(uuid, uuid, uuid, integer, integer) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.gallery_set_service(uuid, uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.gallery_order(uuid, uuid[]) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.gallery_ask_review(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.admin_gallery(text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.admin_gallery_keep(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.gallery_mine(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.gallery_add(uuid, uuid, uuid, integer, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.gallery_set_service(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.gallery_order(uuid, uuid[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.gallery_ask_review(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_gallery(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_gallery_keep(uuid) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.gallery_report(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.gallery_report(uuid, text) TO anon, authenticated;

-- 9. Nightly tidy: the record of a deleted photo (its files are deleted at once) goes after 90 days,
--    and closed reports after a year, as the privacy policy says.
CREATE OR REPLACE FUNCTION public.gallery_tidy()
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  DELETE FROM public.business_photos WHERE state = 'removed' AND created_at < now() - interval '90 days';
  DELETE FROM public.gallery_reports WHERE handled_at < now() - interval '365 days';
$function$;
REVOKE EXECUTE ON FUNCTION public.gallery_tidy() FROM PUBLIC, anon, authenticated;
SELECT cron.schedule('gallery-tidy', '29 4 * * *', 'SELECT public.gallery_tidy()');
