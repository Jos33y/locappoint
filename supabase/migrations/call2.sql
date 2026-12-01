-- call2: files in the booking chat (doc 37, decided 30 November 2026).
--   PDFs and images only: 10 MB a file, 5 a message (the screen's limit), 20 a booking, both sides
--   together. Each file waits in a private bucket while the chatfile function checks it the way the
--   gallery checks a photo (all its text, and whether it is fit to share) and runs the text through
--   the chat's contact rules (chat_has_contact). A file that passes arrives in the chat as a "file"
--   message, labelled with who shared it. One that does not is deleted at once and never reaches the
--   other side; only the sender is told why.
--   Both sides can open the files, read-only, until 90 days after the booking; longer while a Support
--   ticket about the booking is open. Nothing is added after the chat closes. A guest invited to the
--   call sees the files only while the call is open.
--   Nobody reads or writes the files or this table directly: only the chatfile function, through
--   these functions. Needs chatguard1.sql and calltime1.sql. Safe to run again.

BEGIN;

DO $$
BEGIN
  IF to_regprocedure('public.chat_has_contact(text)') IS NULL OR to_regprocedure('public.call_entry(uuid,text,uuid)') IS NULL THEN
    RAISE EXCEPTION 'Run chatguard1.sql and calltime1.sql first';
  END IF;
END
$$;

-- 1. The private bucket. Paths are {appointment_id}/{file_id}. No policies: only the service role.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('chat-files', 'chat-files', false, 10485760, ARRAY['application/pdf', 'image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO UPDATE
   SET public = false,
       file_size_limit = EXCLUDED.file_size_limit,
       allowed_mime_types = EXCLUDED.allowed_mime_types;

-- 2. The files. state: uploading (a place is kept), checking, sent (in the chat), held (did not pass,
--    deleted at once), deleted (gone after the time we keep them, or abandoned while uploading).
CREATE TABLE IF NOT EXISTS public.chat_files (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  appointment_id uuid NOT NULL REFERENCES public.appointments(id) ON DELETE CASCADE,
  side text NOT NULL CHECK (side IN ('client', 'business')),
  sender_user uuid REFERENCES public.users(id) ON DELETE SET NULL,
  sender_name text,
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 200),
  mime text NOT NULL CHECK (mime IN ('application/pdf', 'image/jpeg', 'image/png', 'image/webp')),
  size integer NOT NULL CHECK (size BETWEEN 1 AND 10485760),
  path text NOT NULL,
  state text NOT NULL DEFAULT 'uploading' CHECK (state IN ('uploading', 'checking', 'sent', 'held', 'deleted')),
  reason text CHECK (reason IN ('contact', 'unsafe', 'unchecked', 'closed')),
  check_note text,
  message_id uuid REFERENCES public.booking_messages(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  checked_at timestamptz,
  deleted_at timestamptz
);
CREATE INDEX IF NOT EXISTS chat_files_booking ON public.chat_files (appointment_id, created_at);
CREATE INDEX IF NOT EXISTS chat_files_live ON public.chat_files (state) WHERE state <> 'deleted';
ALTER TABLE public.chat_files ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.chat_files FROM anon, authenticated;

-- A file is a message kind of its own; its card carries the file's id, name, type and size.
ALTER TABLE public.booking_messages DROP CONSTRAINT IF EXISTS booking_messages_kind_check;
ALTER TABLE public.booking_messages ADD CONSTRAINT booking_messages_kind_check CHECK (kind IN ('text', 'event', 'offer', 'file'));

CREATE OR REPLACE FUNCTION public.chat_files_max() RETURNS integer LANGUAGE sql IMMUTABLE SET search_path TO '' AS $$ SELECT 20 $$;

-- 3. Who is asking, for one booking: by sign-in, by the client's manage link, or by a call guest's link.
--    may_add: the chat is open to them. may_read: the files are still kept, and for a call guest only
--    while the call is open.
CREATE OR REPLACE FUNCTION public.chat_file_who(p_appointment uuid, p_token text, p_user uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  a public.appointments;
  b public.businesses;
  g public.call_guests;
  v_side text;
  v_name text;
  v_ends timestamptz;
  v_open boolean;
  v_kept boolean;
BEGIN
  IF p_token IS NOT NULL THEN
    SELECT ap.* INTO a FROM public.booking_links l JOIN public.appointments ap ON ap.id = l.appointment_id
     WHERE l.token = p_token AND length(p_token) >= 32;
    IF a.id IS NOT NULL THEN
      v_side := 'client'; v_name := a.client_name;
    ELSE
      SELECT x.* INTO g FROM public.call_guests x WHERE x.token = p_token AND x.removed_at IS NULL AND length(p_token) >= 32;
      IF g.id IS NOT NULL THEN
        SELECT ap.* INTO a FROM public.appointments ap WHERE ap.id = g.appointment_id;
        v_side := 'guest';
      END IF;
    END IF;
  ELSE
    SELECT * INTO a FROM public.appointments WHERE id = p_appointment;
    v_side := public.chat_side(a.id, p_user);
    IF v_side = 'client' THEN
      v_name := a.client_name;
    ELSIF v_side = 'business' THEN
      v_name := coalesce((SELECT x.display_name FROM public.business_members x
                           WHERE x.business_id = a.business_id AND x.user_id = p_user AND x.status = 'active'
                           ORDER BY (x.role = 'owner') DESC LIMIT 1), 'The business');
    END IF;
  END IF;
  IF a.id IS NULL THEN RETURN jsonb_build_object('error', 'not_found'); END IF;
  IF v_side IS NULL THEN RETURN jsonb_build_object('error', 'not_yours'); END IF;

  SELECT * INTO b FROM public.businesses WHERE id = a.business_id;
  v_ends := (a.appointment_date + a.appointment_time) AT TIME ZONE b.timezone + make_interval(mins => a.duration_minutes);
  v_open := a.status IN ('confirmed', 'completed', 'no_show') AND now() < public.chat_closes_at(a.id)
            AND NOT (v_side = 'client' AND public.client_is_blocked(a.business_id, a.client_id, a.client_email, a.client_phone));
  v_kept := now() < v_ends + interval '90 days'
            OR EXISTS (SELECT 1 FROM public.support_tickets t WHERE t.appointment_id = a.id AND t.status <> 'closed');

  RETURN jsonb_build_object(
    'appointment_id', a.id,
    'side', v_side,
    'name', v_name,
    'may_add', v_side IN ('client', 'business') AND v_open,
    'may_read', CASE WHEN v_side = 'guest'
                     THEN v_kept AND (public.call_entry(NULL, p_token, NULL) ->> 'state') = 'open'
                     ELSE v_kept END
  );
END;
$function$;

-- 4. Keep a place for a file before it is uploaded: the limits, and its name through the contact rules.
CREATE OR REPLACE FUNCTION public.chat_file_start(p_appointment uuid, p_side text, p_user uuid, p_sender text, p_name text, p_mime text, p_size integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_name text := left(btrim(regexp_replace(coalesce(p_name, ''), '[[:cntrl:]/\\]+', ' ', 'g')), 200);
  f public.chat_files;
BEGIN
  PERFORM 1 FROM public.appointments WHERE id = p_appointment FOR UPDATE;
  IF p_mime IS NULL OR p_mime NOT IN ('application/pdf', 'image/jpeg', 'image/png', 'image/webp') THEN
    RAISE EXCEPTION 'Send a PDF or a photo (JPG, PNG or WebP)' USING ERRCODE = 'P0001';
  END IF;
  IF coalesce(p_size, 0) < 1 THEN RAISE EXCEPTION 'This file is empty' USING ERRCODE = 'P0001'; END IF;
  IF p_size > 10485760 THEN RAISE EXCEPTION 'Files can be up to 10 MB' USING ERRCODE = 'P0001'; END IF;
  IF length(v_name) = 0 THEN v_name := CASE WHEN p_mime = 'application/pdf' THEN 'Document.pdf' ELSE 'Photo' END; END IF;
  IF public.chat_has_contact(v_name) IS NOT NULL THEN
    RAISE EXCEPTION 'This file''s name has contact details. Rename it, then send it again.' USING ERRCODE = 'P0001';
  END IF;
  IF (SELECT count(*) FROM public.chat_files x
       WHERE x.appointment_id = p_appointment
         AND (x.state IN ('checking', 'sent') OR (x.state = 'uploading' AND x.created_at > now() - interval '1 hour'))) >= public.chat_files_max() THEN
    RAISE EXCEPTION 'This booking already has 20 files, the most it can have' USING ERRCODE = 'P0001';
  END IF;
  -- Twenty a minute from one side is more than anyone picks; it stops a stuck loop.
  IF (SELECT count(*) FROM public.chat_files x WHERE x.appointment_id = p_appointment AND x.side = p_side AND x.created_at > now() - interval '1 minute') >= 20 THEN
    RAISE EXCEPTION 'Slow down a little, then try again' USING ERRCODE = 'P0001';
  END IF;
  INSERT INTO public.chat_files (appointment_id, side, sender_user, sender_name, name, mime, size, path)
  VALUES (p_appointment, p_side, p_user, p_sender, v_name, p_mime, p_size, '')
  RETURNING * INTO f;
  UPDATE public.chat_files SET path = p_appointment::text || '/' || f.id::text WHERE id = f.id RETURNING * INTO f;
  RETURN jsonb_build_object('id', f.id, 'path', f.path, 'name', f.name);
END;
$function$;

-- 5. The upload arrived: the stored object must be there, and no bigger than the limit.
CREATE OR REPLACE FUNCTION public.chat_file_uploaded(p_file uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  f public.chat_files;
  v_size bigint;
BEGIN
  SELECT * INTO f FROM public.chat_files WHERE id = p_file FOR UPDATE;
  IF f.id IS NULL THEN RETURN jsonb_build_object('error', 'not_found'); END IF;
  IF f.state <> 'uploading' THEN RETURN to_jsonb(f); END IF;
  SELECT (o.metadata ->> 'size')::bigint INTO v_size FROM storage.objects o WHERE o.bucket_id = 'chat-files' AND o.name = f.path;
  IF v_size IS NULL THEN RETURN jsonb_build_object('error', 'not_uploaded'); END IF;
  IF v_size > 10485760 THEN RETURN jsonb_build_object('error', 'too_big'); END IF;
  UPDATE public.chat_files SET state = 'checking', size = greatest(1, v_size::integer) WHERE id = f.id RETURNING * INTO f;
  RETURN to_jsonb(f);
END;
$function$;

-- 6. The check's answer. A file passes only when it is fit to share and has no contact details, by our
--    rules on all its text or by the check's own eye (a QR code, a handle in a logo). Passing, it goes
--    into the chat as the sender's message; the chat may have closed while it was checked.
CREATE OR REPLACE FUNCTION public.chat_file_decide(p_file uuid, p_safe text, p_text text, p_hint boolean, p_note text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  f public.chat_files;
  a public.appointments;
  v_found text;
  v_reason text;
  m public.booking_messages;
BEGIN
  SELECT * INTO f FROM public.chat_files WHERE id = p_file FOR UPDATE;
  IF f.id IS NULL OR f.state <> 'checking' THEN
    RETURN jsonb_build_object('state', f.state, 'reason', f.reason);
  END IF;
  SELECT * INTO a FROM public.appointments WHERE id = f.appointment_id;
  v_found := public.chat_has_contact(concat_ws(' ', f.name, p_text));
  v_reason := CASE
    WHEN p_safe = 'no' THEN 'unsafe'
    WHEN v_found IS NOT NULL OR coalesce(p_hint, false) THEN 'contact'
    WHEN p_safe IS DISTINCT FROM 'yes' THEN 'unchecked'
    WHEN a.status NOT IN ('confirmed', 'completed', 'no_show') OR now() >= public.chat_closes_at(a.id) THEN 'closed'
  END;
  IF v_reason IS NOT NULL THEN
    UPDATE public.chat_files
       SET state = 'held', reason = v_reason, checked_at = now(),
           check_note = left(concat_ws('. ', CASE WHEN v_found IS NOT NULL THEN 'Contact rules: ' || v_found END, nullif(btrim(coalesce(p_note, '')), '')), 300)
     WHERE id = f.id;
    RETURN jsonb_build_object('state', 'held', 'reason', v_reason, 'path', f.path);
  END IF;
  INSERT INTO public.booking_messages (appointment_id, side, sender_user, sender_name, kind, body, payload)
  VALUES (f.appointment_id, f.side, f.sender_user, f.sender_name, 'file', left('Shared a file: ' || f.name, 2000),
          jsonb_build_object('file_id', f.id, 'name', f.name, 'mime', f.mime, 'size', f.size))
  RETURNING * INTO m;
  UPDATE public.chat_files SET state = 'sent', checked_at = now(), message_id = m.id WHERE id = f.id;
  -- The sender has read their own file, as with a typed message.
  IF f.sender_user IS NOT NULL THEN
    INSERT INTO public.chat_reads (appointment_id, user_id, read_at) VALUES (f.appointment_id, f.sender_user, m.created_at)
    ON CONFLICT (appointment_id, user_id) DO UPDATE SET read_at = greatest(public.chat_reads.read_at, excluded.read_at);
  ELSIF f.side = 'client' THEN
    UPDATE public.booking_links SET chat_read_at = greatest(coalesce(chat_read_at, m.created_at), m.created_at) WHERE appointment_id = f.appointment_id;
  END IF;
  RETURN jsonb_build_object('state', 'sent', 'message', to_jsonb(m));
END;
$function$;

-- 7. One file, for opening; and a booking's files, for a call guest's list.
CREATE OR REPLACE FUNCTION public.chat_file_get(p_file uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT to_jsonb(f) FROM public.chat_files f WHERE f.id = p_file;
$function$;

CREATE OR REPLACE FUNCTION public.chat_files_list(p_appointment uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'name', f.name, 'mime', f.mime, 'size', f.size, 'side', f.side,
                                               'sender_name', f.sender_name, 'created_at', f.created_at) ORDER BY f.created_at), '[]'::jsonb)
    FROM public.chat_files f
   WHERE f.appointment_id = p_appointment AND f.state = 'sent';
$function$;

-- 8. What to delete: held files at once (the function does it as it decides; this catches a miss),
--    uploads abandoned for an hour, and every file 90 days after its booking unless a Support ticket
--    about the booking is still open.
CREATE OR REPLACE FUNCTION public.chat_files_due(p_limit integer DEFAULT 200)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'path', x.path)), '[]'::jsonb)
  FROM (
    SELECT f.id, f.path
      FROM public.chat_files f
      JOIN public.appointments a ON a.id = f.appointment_id
      JOIN public.businesses b ON b.id = a.business_id
     WHERE f.state <> 'deleted'
       AND (f.state = 'held'
            OR (f.state IN ('uploading', 'checking') AND f.created_at < now() - interval '1 hour')
            OR ((a.appointment_date + a.appointment_time) AT TIME ZONE b.timezone + make_interval(mins => a.duration_minutes) + interval '90 days' < now()
                AND NOT EXISTS (SELECT 1 FROM public.support_tickets t WHERE t.appointment_id = a.id AND t.status <> 'closed')))
     ORDER BY f.created_at
     LIMIT greatest(1, least(coalesce(p_limit, 200), 1000))
  ) x;
$function$;

CREATE OR REPLACE FUNCTION public.chat_files_gone(p_ids uuid[])
 RETURNS integer
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  WITH done AS (
    UPDATE public.chat_files SET state = 'deleted', deleted_at = now()
     WHERE id = ANY (p_ids) AND state <> 'deleted'
    RETURNING 1
  )
  SELECT count(*)::integer FROM done;
$function$;

REVOKE EXECUTE ON FUNCTION public.chat_file_who(uuid, text, uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.chat_file_start(uuid, text, uuid, text, text, text, integer) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.chat_file_uploaded(uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.chat_file_decide(uuid, text, text, boolean, text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.chat_file_get(uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.chat_files_list(uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.chat_files_due(integer) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.chat_files_gone(uuid[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.chat_file_who(uuid, text, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.chat_file_start(uuid, text, uuid, text, text, text, integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.chat_file_uploaded(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.chat_file_decide(uuid, text, text, boolean, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.chat_file_get(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.chat_files_list(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.chat_files_due(integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.chat_files_gone(uuid[]) TO service_role;

-- 9. Once a day, the chatfile function deletes what is due, when anything is.
CREATE OR REPLACE FUNCTION public.chatfile_url()
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT regexp_replace(decrypted_secret, '/notify/?$', '/chatfile')
    FROM vault.decrypted_secrets WHERE name = 'notify_url';
$function$;
REVOKE EXECUTE ON FUNCTION public.chatfile_url() FROM PUBLIC, anon, authenticated;

SELECT cron.unschedule(jobid) FROM cron.job WHERE jobname = 'chat-files-tidy';
SELECT cron.schedule('chat-files-tidy', '23 4 * * *', $job$
  SELECT net.http_post(
    url := public.chatfile_url(),
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-notify-secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'notify_secret')
    ),
    body := '{"action":"tidy"}'::jsonb
  )
  WHERE jsonb_array_length(public.chat_files_due(1)) > 0;
$job$);

NOTIFY pgrst, 'reload schema';

COMMIT;
