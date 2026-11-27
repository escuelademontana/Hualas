CREATE TYPE "AccountScope" AS ENUM ('HUALAS', 'TRANSPORT_ONLY');
CREATE TYPE "TransportReservationStatus" AS ENUM ('ACTIVE', 'CANCELLED');
CREATE TYPE "TransportDirection" AS ENUM ('OUTBOUND', 'RETURN');
CREATE TYPE "TransportPaymentMethod" AS ENUM ('CASH', 'MERCADO_PAGO_IN_PERSON');

ALTER TABLE "User" ADD COLUMN "accessScope" "AccountScope" NOT NULL DEFAULT 'HUALAS';
ALTER TABLE "Child" ADD COLUMN "transportGroup" TEXT;

CREATE TABLE "TransportWeek" (
  "id" TEXT PRIMARY KEY,
  "name" TEXT NOT NULL,
  "startsAt" TIMESTAMP(3) NOT NULL,
  "endsAt" TIMESTAMP(3) NOT NULL,
  "dailyPrice" INTEGER NOT NULL DEFAULT 8000,
  "fourDayPrice" INTEGER NOT NULL DEFAULT 25000,
  "capacity" INTEGER NOT NULL DEFAULT 15,
  "isPublished" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL
);
CREATE INDEX "TransportWeek_startsAt_endsAt_idx" ON "TransportWeek"("startsAt", "endsAt");

CREATE TABLE "TransportServiceDay" (
  "id" TEXT PRIMARY KEY,
  "weekId" TEXT NOT NULL REFERENCES "TransportWeek"("id") ON DELETE CASCADE,
  "date" DATE NOT NULL,
  "hasService" BOOLEAN NOT NULL DEFAULT true,
  "dailyPrice" INTEGER,
  "capacity" INTEGER
);
CREATE UNIQUE INDEX "TransportServiceDay_weekId_date_key" ON "TransportServiceDay"("weekId", "date");
CREATE INDEX "TransportServiceDay_date_idx" ON "TransportServiceDay"("date");

CREATE TABLE "TransportGroupDestination" (
  "id" TEXT PRIMARY KEY,
  "weekId" TEXT NOT NULL REFERENCES "TransportWeek"("id") ON DELETE CASCADE,
  "serviceDayId" TEXT REFERENCES "TransportServiceDay"("id") ON DELETE CASCADE,
  "groupName" TEXT NOT NULL,
  "destination" TEXT NOT NULL
);
CREATE INDEX "TransportGroupDestination_weekId_groupName_idx" ON "TransportGroupDestination"("weekId", "groupName");
CREATE INDEX "TransportGroupDestination_serviceDayId_groupName_idx" ON "TransportGroupDestination"("serviceDayId", "groupName");

CREATE TABLE "TransportReservation" (
  "id" TEXT PRIMARY KEY,
  "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
  "childId" TEXT NOT NULL REFERENCES "Child"("id") ON DELETE CASCADE,
  "status" "TransportReservationStatus" NOT NULL DEFAULT 'ACTIVE',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL
);
CREATE UNIQUE INDEX "TransportReservation_userId_childId_key" ON "TransportReservation"("userId", "childId");
CREATE INDEX "TransportReservation_userId_idx" ON "TransportReservation"("userId");
CREATE INDEX "TransportReservation_childId_idx" ON "TransportReservation"("childId");

CREATE TABLE "TransportReservationLeg" (
  "id" TEXT PRIMARY KEY,
  "reservationId" TEXT NOT NULL REFERENCES "TransportReservation"("id") ON DELETE CASCADE,
  "serviceDayId" TEXT NOT NULL REFERENCES "TransportServiceDay"("id") ON DELETE CASCADE,
  "direction" "TransportDirection" NOT NULL,
  "price" INTEGER NOT NULL,
  "boardedAt" TIMESTAMP(3)
);
CREATE UNIQUE INDEX "TransportReservationLeg_reservationId_serviceDayId_direction_key" ON "TransportReservationLeg"("reservationId", "serviceDayId", "direction");
CREATE INDEX "TransportReservationLeg_serviceDayId_direction_idx" ON "TransportReservationLeg"("serviceDayId", "direction");

CREATE TABLE "TransportPayment" (
  "id" TEXT PRIMARY KEY,
  "amount" INTEGER NOT NULL,
  "method" "TransportPaymentMethod" NOT NULL,
  "note" TEXT,
  "recordedById" TEXT NOT NULL REFERENCES "User"("id"),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE "TransportPaymentPart" (
  "paymentId" TEXT NOT NULL REFERENCES "TransportPayment"("id") ON DELETE CASCADE,
  "legId" TEXT NOT NULL REFERENCES "TransportReservationLeg"("id") ON DELETE CASCADE,
  "amount" INTEGER NOT NULL,
  PRIMARY KEY ("paymentId", "legId")
);
CREATE INDEX "TransportPaymentPart_legId_idx" ON "TransportPaymentPart"("legId");

CREATE TABLE "TransportAdminGrant" (
  "id" TEXT PRIMARY KEY,
  "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
  "grantedById" TEXT NOT NULL REFERENCES "User"("id"),
  "grantedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "revokedById" TEXT REFERENCES "User"("id"),
  "revokedAt" TIMESTAMP(3)
);
CREATE INDEX "TransportAdminGrant_userId_revokedAt_idx" ON "TransportAdminGrant"("userId", "revokedAt");
CREATE UNIQUE INDEX "TransportAdminGrant_one_active_grant_per_user" ON "TransportAdminGrant"("userId") WHERE "revokedAt" IS NULL;

-- The NextAuth identity is not available to Supabase Data API policies. Keep
-- every transport table inaccessible to Data API roles; the server-only
-- Prisma connection remains the sole application data path.
DO $$
DECLARE table_name text;
BEGIN
  FOREACH table_name IN ARRAY ARRAY[
    'TransportWeek', 'TransportServiceDay', 'TransportGroupDestination',
    'TransportReservation', 'TransportReservationLeg', 'TransportPayment',
    'TransportPaymentPart', 'TransportAdminGrant', 'Child'
  ] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', table_name);
    EXECUTE format('REVOKE ALL PRIVILEGES ON TABLE public.%I FROM PUBLIC, anon, authenticated, service_role', table_name);
    EXECUTE format('DROP POLICY IF EXISTS deny_direct_data_api_access ON public.%I', table_name);
    EXECUTE format('CREATE POLICY deny_direct_data_api_access ON public.%I AS RESTRICTIVE FOR ALL TO PUBLIC USING (false) WITH CHECK (false)', table_name);
  END LOOP;
END;
$$;
