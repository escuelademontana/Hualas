-- Read-only checks for the transport tables, after applying both the transport
-- migration and the Supabase Data API lock-down migration on disposable staging.
DO $$
DECLARE
  table_name text;
BEGIN
  FOREACH table_name IN ARRAY ARRAY[
    'TransportWeek', 'TransportServiceDay', 'TransportGroupDestination',
    'TransportReservation', 'TransportReservationLeg', 'TransportPayment',
    'TransportPaymentPart', 'TransportAdminGrant', 'Child'
  ] LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relname = table_name AND c.relrowsecurity
    ) THEN RAISE EXCEPTION 'RLS is missing on public.%', table_name; END IF;
    IF has_table_privilege('anon', format('public.%I', table_name), 'SELECT')
      OR has_table_privilege('anon', format('public.%I', table_name), 'INSERT')
      OR has_table_privilege('authenticated', format('public.%I', table_name), 'SELECT')
      OR has_table_privilege('authenticated', format('public.%I', table_name), 'UPDATE')
      OR has_table_privilege('service_role', format('public.%I', table_name), 'SELECT') THEN
      RAISE EXCEPTION 'A Data API role still has access to public.%', table_name;
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM pg_policies p
      WHERE p.schemaname = 'public' AND p.tablename = table_name
        AND p.policyname = 'deny_direct_data_api_access'
        AND p.permissive = 'RESTRICTIVE'
        AND regexp_replace(coalesce(p.qual, ''), '[()]', '', 'g') = 'false'
        AND regexp_replace(coalesce(p.with_check, ''), '[()]', '', 'g') = 'false'
    ) THEN RAISE EXCEPTION 'Deny policy missing on public.%', table_name; END IF;
  END LOOP;
  IF NOT has_table_privilege('postgres', 'public."TransportReservation"', 'SELECT')
    OR NOT has_table_privilege('postgres', 'public."TransportReservation"', 'INSERT') THEN
    RAISE EXCEPTION 'Prisma postgres role lost transport table access';
  END IF;
END;
$$;
