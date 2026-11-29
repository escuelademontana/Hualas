-- SavedLocation is created after the general public-schema lock-down migration.
-- Keep it inaccessible through the Supabase Data API, matching the other
-- application tables while Prisma remains the server-side data path.
ALTER TABLE public."SavedLocation" ENABLE ROW LEVEL SECURITY;

REVOKE ALL PRIVILEGES ON TABLE public."SavedLocation"
  FROM PUBLIC, anon, authenticated, service_role;

DROP POLICY IF EXISTS deny_direct_data_api_access
  ON public."SavedLocation";

CREATE POLICY deny_direct_data_api_access
  ON public."SavedLocation"
  AS RESTRICTIVE
  FOR ALL
  TO PUBLIC
  USING (false)
  WITH CHECK (false);
