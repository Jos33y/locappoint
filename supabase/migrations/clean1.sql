-- clean1: the old waitlist site is gone from the code. Its visit measurement (taken only with consent,
-- for a site that no longer exists) is deleted, and nothing can write to the old tables any more.
-- Waitlist sign-ups and partnership requests are kept for staff, read-only, as the Privacy Policy says.
-- The tables stay: older admin functions still count from them.
-- Safe to run again.

BEGIN;

DELETE FROM public.analytics_events;
DELETE FROM public.analytics_sessions;

REVOKE INSERT, UPDATE ON public.analytics_events FROM anon, authenticated;
REVOKE INSERT, UPDATE ON public.analytics_sessions FROM anon, authenticated;
REVOKE INSERT, UPDATE ON public.waitlist FROM anon, authenticated;
REVOKE INSERT, UPDATE ON public.partnership_requests FROM anon, authenticated;

COMMIT;

-- Check: both counts 0, and no insert left for the public.
SELECT (SELECT count(*) FROM public.analytics_sessions) AS sessions_left,
       (SELECT count(*) FROM public.analytics_events) AS events_left,
       has_table_privilege('anon', 'public.waitlist', 'INSERT') AS anon_can_join_waitlist;
