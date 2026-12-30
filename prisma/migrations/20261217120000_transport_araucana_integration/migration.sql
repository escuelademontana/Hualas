CREATE TABLE "TransportAraucanaConfig" (
    "id" TEXT NOT NULL DEFAULT 'araucana',
    "webhookUrl" TEXT,
    "webhookSecretCiphertext" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "TransportAraucanaConfig_pkey" PRIMARY KEY ("id")
);

ALTER TABLE public."TransportAraucanaConfig" ENABLE ROW LEVEL SECURITY;

REVOKE ALL PRIVILEGES ON TABLE public."TransportAraucanaConfig"
  FROM PUBLIC, anon, authenticated, service_role;

CREATE POLICY deny_direct_data_api_access
  ON public."TransportAraucanaConfig"
  AS RESTRICTIVE
  FOR ALL
  TO PUBLIC
  USING (false)
  WITH CHECK (false);

CREATE UNIQUE INDEX "DbAuditLog_araucana_webhook_event_id_key"
  ON public."DbAuditLog" ("model", "recordId")
  WHERE "model" = 'AraucanaWebhookEvent' AND "recordId" IS NOT NULL;
