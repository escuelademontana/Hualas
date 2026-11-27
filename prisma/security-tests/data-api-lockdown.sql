-- Run only against a disposable local database or Supabase staging project,
-- after applying the lock-down migration. This test performs no writes.
DO $$
DECLARE
  relation_row record;
  role_name text;
BEGIN
  FOR relation_row IN
    SELECT c.oid::regclass AS relation, c.relname AS table_name,
           c.relrowsecurity AS rls_enabled
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relkind IN ('r', 'p')
  LOOP
    IF NOT relation_row.rls_enabled THEN
      RAISE EXCEPTION 'RLS is disabled on %', relation_row.relation;
    END IF;

    FOREACH role_name IN ARRAY ARRAY['anon', 'authenticated', 'service_role']
    LOOP
      IF has_table_privilege(role_name, relation_row.relation, 'SELECT')
        OR has_table_privilege(role_name, relation_row.relation, 'INSERT')
        OR has_table_privilege(role_name, relation_row.relation, 'UPDATE')
        OR has_table_privilege(role_name, relation_row.relation, 'DELETE')
        OR has_table_privilege(role_name, relation_row.relation, 'TRUNCATE')
        OR has_table_privilege(role_name, relation_row.relation, 'REFERENCES')
        OR has_table_privilege(role_name, relation_row.relation, 'TRIGGER') THEN
        RAISE EXCEPTION '% still has table access to %', role_name, relation_row.relation;
      END IF;

      IF NOT EXISTS (
        SELECT 1
        FROM pg_policies p
        WHERE p.schemaname = 'public'
          AND p.tablename = relation_row.table_name
          AND p.policyname = 'deny_direct_data_api_access'
          AND p.permissive = 'RESTRICTIVE'
          AND regexp_replace(coalesce(p.qual, ''), '[()]', '', 'g') = 'false'
          AND regexp_replace(coalesce(p.with_check, ''), '[()]', '', 'g') = 'false'
          AND (
            'public' = ANY (p.roles::text[])
            OR role_name = ANY (p.roles::text[])
          )
      ) THEN
        RAISE EXCEPTION 'Deny policy is missing for % on %', role_name, relation_row.relation;
      END IF;
    END LOOP;
  END LOOP;

  IF NOT has_table_privilege('postgres', 'public."User"', 'SELECT') THEN
    RAISE EXCEPTION 'Prisma postgres role lost access to User';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relkind IN ('v', 'm')
  ) THEN
    RAISE EXCEPTION 'Review public views/materialized views before exposing the schema';
  END IF;

END;
$$;
