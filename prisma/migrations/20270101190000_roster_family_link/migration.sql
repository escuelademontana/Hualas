ALTER TABLE "ActivityEnrollmentRoster"
  ADD COLUMN "reportedPackage" TEXT,
  ADD COLUMN "reportedAmount" INTEGER,
  ADD COLUMN "linkedParticipantId" TEXT,
  ADD COLUMN "linkedAt" TIMESTAMP(3);
CREATE UNIQUE INDEX "ActivityEnrollmentRoster_linkedParticipantId_key"
  ON "ActivityEnrollmentRoster"("linkedParticipantId");
ALTER TABLE "ActivityEnrollmentRoster"
  ADD CONSTRAINT "ActivityEnrollmentRoster_linkedParticipantId_fkey"
  FOREIGN KEY ("linkedParticipantId") REFERENCES "ActivityParticipant"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;
