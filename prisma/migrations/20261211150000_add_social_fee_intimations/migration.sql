CREATE TABLE "SocialFeeIntimation" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "childId" TEXT,
    "unpaidPeriods" JSONB NOT NULL,
    "memberNameSnapshot" TEXT NOT NULL,
    "recipientNameSnapshot" TEXT NOT NULL,
    "recipientAddressSnapshot" TEXT,
    "deliveredAt" TIMESTAMP(3) NOT NULL,
    "deliveryMethod" TEXT NOT NULL,
    "deliveryEvidence" TEXT NOT NULL,
    "dischargeRecordedAt" TIMESTAMP(3),
    "dischargeCommunicatedAt" TIMESTAMP(3),
    "dischargeCommunicationAddress" TEXT,
    "dischargeDecisionReference" TEXT,
    "dischargeCommunicationNote" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SocialFeeIntimation_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "SocialFeeIntimation_userId_childId_deliveredAt_idx"
ON "SocialFeeIntimation"("userId", "childId", "deliveredAt");

CREATE INDEX "SocialFeeIntimation_deliveredAt_idx"
ON "SocialFeeIntimation"("deliveredAt");

ALTER TABLE "SocialFeeIntimation"
ADD CONSTRAINT "SocialFeeIntimation_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "SocialFeeIntimation"
ADD CONSTRAINT "SocialFeeIntimation_childId_fkey"
FOREIGN KEY ("childId") REFERENCES "Child"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "SocialFeeIntimation"
ADD CONSTRAINT "SocialFeeIntimation_createdById_fkey"
FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Keep the Prisma-only table inaccessible through Supabase's Data API.
ALTER TABLE public."SocialFeeIntimation" ENABLE ROW LEVEL SECURITY;

REVOKE ALL PRIVILEGES ON TABLE public."SocialFeeIntimation"
  FROM PUBLIC, anon, authenticated, service_role;

CREATE POLICY deny_direct_data_api_access
  ON public."SocialFeeIntimation"
  AS RESTRICTIVE
  FOR ALL
  TO PUBLIC
  USING (false)
  WITH CHECK (false);
