ALTER TABLE "TransportAdminGrant"
  ADD COLUMN "canManageSchedule" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "canManageDestinations" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "canManageAttendance" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "canManagePayments" BOOLEAN NOT NULL DEFAULT false;
