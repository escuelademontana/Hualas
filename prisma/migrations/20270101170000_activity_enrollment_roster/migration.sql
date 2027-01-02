CREATE TABLE "ActivityEnrollmentRoster" (
    "id" TEXT NOT NULL,
    "activityId" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "lastName" TEXT NOT NULL,
    "documentNumber" TEXT NOT NULL,
    "birthDate" TIMESTAMP(3),
    "familyEmail" TEXT,
    "responsibleName" TEXT,
    "familyMatchKey" TEXT,
    "reviewReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ActivityEnrollmentRoster_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ActivityEnrollmentRoster_activityId_documentNumber_key"
ON "ActivityEnrollmentRoster"("activityId", "documentNumber");

CREATE INDEX "ActivityEnrollmentRoster_activityId_groupId_idx"
ON "ActivityEnrollmentRoster"("activityId", "groupId");

CREATE INDEX "ActivityEnrollmentRoster_activityId_familyMatchKey_idx"
ON "ActivityEnrollmentRoster"("activityId", "familyMatchKey");

ALTER TABLE "ActivityEnrollmentRoster" ADD CONSTRAINT "ActivityEnrollmentRoster_activityId_fkey"
FOREIGN KEY ("activityId") REFERENCES "Activity"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ActivityEnrollmentRoster" ADD CONSTRAINT "ActivityEnrollmentRoster_groupId_fkey"
FOREIGN KEY ("groupId") REFERENCES "ActivityGroup"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ActivityEnrollmentRoster" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE "ActivityEnrollmentRoster" FROM PUBLIC, anon, authenticated;
