-- ring1 part 2 (webpush1): browsers get the same notifications as the Android app, through Firebase
-- Cloud Messaging. A browser is saved like a phone, as platform 'web'; the notify function sends to every
-- saved device of the person, and forgets a browser Firebase says is gone. Needs push.sql. Safe to run again.

BEGIN;

ALTER TABLE public.push_tokens DROP CONSTRAINT IF EXISTS push_tokens_platform_check;
ALTER TABLE public.push_tokens ADD CONSTRAINT push_tokens_platform_check CHECK (platform IN ('android', 'ios', 'web'));

CREATE OR REPLACE FUNCTION public.register_push_token(p_token text, p_platform text, p_app_version text DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sign in first' USING ERRCODE = '42501';
  END IF;
  IF p_platform NOT IN ('android', 'ios', 'web') OR length(coalesce(p_token, '')) NOT BETWEEN 20 AND 4096 THEN
    RAISE EXCEPTION 'Not a phone or browser token' USING ERRCODE = '22023';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.users WHERE id = v_uid) THEN
    RETURN;
  END IF;

  INSERT INTO public.push_tokens (token, user_id, platform, app_version)
  VALUES (p_token, v_uid, p_platform, left(p_app_version, 40))
  ON CONFLICT (token) DO UPDATE
    SET user_id = EXCLUDED.user_id, platform = EXCLUDED.platform,
        app_version = EXCLUDED.app_version, last_seen_at = now();

  -- Ten phones and browsers is plenty; the oldest go first.
  DELETE FROM public.push_tokens
   WHERE user_id = v_uid
     AND token <> p_token
     AND token NOT IN (SELECT token FROM public.push_tokens WHERE user_id = v_uid ORDER BY token = p_token DESC, last_seen_at DESC LIMIT 10);
END;
$$;

REVOKE EXECUTE ON FUNCTION public.register_push_token(text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.register_push_token(text, text, text) TO authenticated;

NOTIFY pgrst, 'reload schema';

COMMIT;
