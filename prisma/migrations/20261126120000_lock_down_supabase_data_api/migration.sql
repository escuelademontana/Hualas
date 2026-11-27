-- Hualas authenticates users with NextAuth, not Supabase Auth. The Data API
-- therefore has no trustworthy auth.uid() identity to use for family policies.
-- All application access continues through the server-side Prisma connection
-- (the Supabase postgres role), while direct Data API access is denied.

DO $$
DECLARE
  relation_name text;
BEGIN
  FOR relation_name IN
    SELECT format('%I.%I', n.nspname, c.relname)
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relkind IN ('r', 'p')
  LOOP
    EXECUTE format('ALTER TABLE %s ENABLE ROW LEVEL SECURITY', relation_name);
    EXECUTE format(
      'REVOKE ALL PRIVILEGES ON TABLE %s FROM PUBLIC, anon, authenticated, service_role',
      relation_name
    );
    EXECUTE format(
      'DROP POLICY IF EXISTS deny_direct_data_api_access ON %s',
      relation_name
    );
    EXECUTE format(
      'CREATE POLICY deny_direct_data_api_access ON %s AS RESTRICTIVE FOR ALL TO PUBLIC USING (false) WITH CHECK (false)',
      relation_name
    );
  END LOOP;
END;
$$;

-- Remove access to existing sequences and prevent newly-created Prisma tables
-- and sequences from inheriting broad Data API grants.
REVOKE ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public
  FROM PUBLIC, anon, authenticated, service_role;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL PRIVILEGES ON TABLES FROM PUBLIC, anon, authenticated, service_role;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL PRIVILEGES ON SEQUENCES FROM PUBLIC, anon, authenticated, service_role;
