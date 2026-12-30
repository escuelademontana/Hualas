ALTER TABLE "Activity" ADD COLUMN "publicCatalogVisible" BOOLEAN NOT NULL DEFAULT false;

-- Keep this year's and future offerings available for review in the catalog.
-- Administrators can change visibility independently of the activity dates.
UPDATE "Activity"
SET "publicCatalogVisible" = true
WHERE "endDate" >= date_trunc('year', CURRENT_TIMESTAMP AT TIME ZONE 'America/Argentina/Buenos_Aires')
  AND NULLIF(btrim("image"), '') IS NOT NULL;

ALTER TABLE "Activity" ALTER COLUMN "publicCatalogVisible" SET DEFAULT true;
