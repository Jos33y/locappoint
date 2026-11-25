-- admin2: Support rebuilt (where-we-are 25 November). Two changes to the database, both for staff only:
-- 1. The shared booking chat also shows the sends the contact check held back (admin1's log).
--    admin_ticket_chat is copied from chat2c.sql with that one key added; reading still logs.
-- 2. admin_ticket_chat_state: whether a ticket's chat was shared and who has read it, without
--    reading the chat, so staff see that before deciding to open it. It logs nothing and returns no messages.
-- Every statement can be run again. No column is added to businesses or appointments. 

CREATE OR REPLACE FUNCTION public.admin_ticket_chat(p_ticket uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  t public.support_tickets;
  v_root public.support_tickets;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admins only' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO t FROM public.support_tickets WHERE id = p_ticket;
  -- A report joined to an earlier one shares through either.
  SELECT * INTO v_root FROM public.support_tickets WHERE id = coalesce(t.parent_id, t.id);
  IF t.id IS NULL OR t.appointment_id IS NULL
     OR NOT EXISTS (SELECT 1 FROM public.support_tickets x
                     WHERE x.appointment_id = t.appointment_id AND x.chat_shared_at IS NOT NULL
                       AND (x.id = t.id OR x.id = v_root.id OR x.parent_id = v_root.id)) THEN
    RETURN jsonb_build_object('shared', false);
  END IF;
  INSERT INTO public.chat_access_log (ticket_id, appointment_id, admin_user) VALUES (t.id, t.appointment_id, auth.uid());
  RETURN jsonb_build_object(
    'shared', true,
    'messages', (SELECT coalesce(jsonb_agg(jsonb_build_object('side', m.side, 'name', m.sender_name, 'kind', m.kind, 'body', m.body, 'at', m.created_at)
                                ORDER BY m.created_at), '[]'::jsonb)
                   FROM public.booking_messages m WHERE m.appointment_id = t.appointment_id),
    'reads', (SELECT coalesce(jsonb_agg(jsonb_build_object('at', r.read_at, 'by', coalesce(u.full_name, u.email)) ORDER BY r.read_at DESC), '[]'::jsonb)
                FROM public.chat_access_log r LEFT JOIN public.users u ON u.id = r.admin_user
               WHERE r.appointment_id = t.appointment_id),
    -- admin2: sends the contact check held back, in the same timeline. The kind and the time, never words.
    'stops', (SELECT coalesce(jsonb_agg(jsonb_build_object('side', s.side, 'kind', s.kind, 'at', s.created_at) ORDER BY s.created_at), '[]'::jsonb)
                FROM public.chat_contact_stops s WHERE s.appointment_id = t.appointment_id));
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.admin_ticket_chat(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_ticket_chat(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_ticket_chat_state(p_ticket uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  t public.support_tickets;
  v_root public.support_tickets;
  v_shared timestamptz;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admins only' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO t FROM public.support_tickets WHERE id = p_ticket;
  IF t.id IS NULL OR t.appointment_id IS NULL THEN
    RETURN jsonb_build_object('booking', false, 'shared', false, 'reads', '[]'::jsonb);
  END IF;
  SELECT * INTO v_root FROM public.support_tickets WHERE id = coalesce(t.parent_id, t.id);
  SELECT min(x.chat_shared_at) INTO v_shared
    FROM public.support_tickets x
   WHERE x.appointment_id = t.appointment_id AND x.chat_shared_at IS NOT NULL
     AND (x.id = t.id OR x.id = v_root.id OR x.parent_id = v_root.id);
  RETURN jsonb_build_object(
    'booking', true,
    'shared', v_shared IS NOT NULL,
    'shared_at', v_shared,
    'messages', (SELECT count(*) FROM public.booking_messages m WHERE m.appointment_id = t.appointment_id),
    'reads', (SELECT coalesce(jsonb_agg(jsonb_build_object('at', r.read_at, 'by', coalesce(u.full_name, u.email)) ORDER BY r.read_at DESC), '[]'::jsonb)
                FROM public.chat_access_log r LEFT JOIN public.users u ON u.id = r.admin_user
               WHERE r.appointment_id = t.appointment_id));
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.admin_ticket_chat_state(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_ticket_chat_state(uuid) TO authenticated;
