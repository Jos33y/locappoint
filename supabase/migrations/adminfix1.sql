-- adminfix1: contact details in a gallery photo stop it, whether our rules or the check found them.
-- 1. The photo keeps what the check said about contact details, so staff see one clear verdict.
-- 2. gallery_decide and admin_gallery are copied from gallery1.sql with asserted edits.
-- 3. Photos already checked get the flag from what their note says.
-- Every statement can be run again. No column is added to businesses or appointments. 

ALTER TABLE public.business_photos ADD COLUMN IF NOT EXISTS check_contact boolean;

CREATE OR REPLACE FUNCTION public.gallery_decide(p_photo uuid, p_safe text, p_text text, p_hint boolean, p_note text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  p public.business_photos;
  v_found text := public.chat_has_contact(p_text);
  -- adminfix1: what the check saw counts as much as our rules; a short local number (7 or 8 digits,
  -- like 384 33 737) is not stopped on its own, but a person looks first.
  v_seen boolean := coalesce(p_hint, false);
  v_short boolean := coalesce(p_text, '') ~ '(\d[\s.()/-]?){7,}';
  v_state text;
  v_reason text;
BEGIN
  SELECT * INTO p FROM public.business_photos WHERE id = p_photo FOR UPDATE;
  IF p.id IS NULL OR p.state <> 'checking' THEN
    RETURN jsonb_build_object('state', p.state, 'publish', false);
  END IF;
  IF p_safe = 'no' THEN
    v_state := 'stopped'; v_reason := 'unsafe';
  ELSIF v_found IS NOT NULL OR v_seen THEN
    v_state := 'stopped'; v_reason := 'contact';
  ELSIF p_safe IS DISTINCT FROM 'yes' OR v_short OR NOT public.gallery_trusted(p.business_id) THEN
    v_state := 'review';
  ELSE
    v_state := 'live';
  END IF;
  UPDATE public.business_photos
     SET check_safe = CASE WHEN p_safe IN ('yes', 'no', 'unsure') THEN p_safe END,
         check_text = left(coalesce(p_text, ''), 2000),
         check_note = left(concat_ws('. ', CASE WHEN v_found IS NOT NULL THEN 'Contact rules: ' || v_found END,
                                     CASE WHEN v_short AND v_found IS NULL AND NOT v_seen THEN 'A short number in the text' END,
                                     nullif(trim(coalesce(p_note, '')), '')), 300),
         check_contact = (v_found IS NOT NULL OR v_seen),
         checked_at = now(),
         state = CASE WHEN v_state = 'live' THEN 'checking' ELSE v_state END,
         reason = v_reason
   WHERE id = p.id;
  RETURN jsonb_build_object('state', v_state, 'reason', v_reason, 'publish', v_state = 'live');
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.gallery_decide(uuid, text, text, boolean, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.gallery_decide(uuid, text, text, boolean, text) TO service_role;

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
                       'check_safe', p.check_safe, 'check_text', p.check_text, 'check_note', p.check_note, 'check_contact', p.check_contact,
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
REVOKE EXECUTE ON FUNCTION public.admin_gallery(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_gallery(text) TO authenticated;

UPDATE public.business_photos
   SET check_contact = (coalesce(check_note, '') ~* '(contact rules|phone|number|instagram|handle|email|whatsapp|website|qr code|tiktok|facebook)')
 WHERE check_contact IS NULL AND checked_at IS NOT NULL;
