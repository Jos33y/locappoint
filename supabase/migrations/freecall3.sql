-- freecall3: a client may book up to 3 free first calls with each business (was 1). The number lives
-- in one place, public.free_calls_per_client(); change it there. Same person by account, phone or
-- email, as before; a cancelled booking does not count; a booking the business makes itself is free.

CREATE OR REPLACE FUNCTION public.free_calls_per_client()
 RETURNS integer
 LANGUAGE sql
 IMMUTABLE
AS $function$ SELECT 3 $function$;
GRANT EXECUTE ON FUNCTION public.free_calls_per_client() TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.appointments_one_free_first()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_phone text := right(regexp_replace(coalesce(NEW.client_phone, ''), '\D', '', 'g'), 9);
  v_email text := lower(nullif(trim(NEW.client_email), ''));
  v_max integer := public.free_calls_per_client();
  v_had integer;
  v_name text;
BEGIN
  IF NEW.source IS NOT DISTINCT FROM 'manual' THEN RETURN NEW; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.services s WHERE s.id = NEW.service_id AND s.is_first AND coalesce(s.price, 0) = 0) THEN
    RETURN NEW;
  END IF;
  SELECT count(*) INTO v_had
    FROM public.appointments x
    JOIN public.services s ON s.id = x.service_id AND s.is_first AND coalesce(s.price, 0) = 0
   WHERE x.business_id = NEW.business_id AND x.id <> NEW.id
     AND x.status IN ('pending', 'confirmed', 'completed', 'no_show')
     -- The same person by any of what they gave: their account, their phone or their email.
     AND ((NEW.client_id IS NOT NULL AND x.client_id = NEW.client_id)
       OR (length(v_phone) >= 6 AND right(regexp_replace(coalesce(x.client_phone, ''), '\D', '', 'g'), 9) = v_phone)
       OR (v_email IS NOT NULL AND lower(trim(x.client_email)) = v_email));
  IF v_had >= v_max THEN
    SELECT business_name INTO v_name FROM public.businesses WHERE id = NEW.business_id;
    RAISE EXCEPTION 'You have already had % free first calls with %. Pick one of their other services.', v_max, coalesce(v_name, 'this business')
      USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.appointments_one_free_first() FROM PUBLIC, anon, authenticated;

-- Check: 3, and the trigger still in place.
SELECT public.free_calls_per_client() AS free_calls_per_client,
       EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'appointments_one_free_first' AND NOT tgisinternal) AS trigger_on;
