-- Notifications on every device of an account (24 Dec 2026). "PushSubscription" keeps one row per account, so turning them on in a
-- second device turned them off in the first without saying so. This adds a table with one row per browser and changes no other:
-- the version before this one goes on reading "PushSubscription", which is still written.
CREATE TABLE IF NOT EXISTS "PushDevice" (
  "id"            TEXT NOT NULL,
  "walletAddress" TEXT NOT NULL,
  "endpointHash"  TEXT NOT NULL,
  "endpoint"      TEXT NOT NULL,
  "p256dh"        TEXT NOT NULL,
  "auth"          TEXT NOT NULL,
  "createdAt"     TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"     TIMESTAMP(3) NOT NULL,
  CONSTRAINT "PushDevice_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "PushDevice_endpointHash_key" ON "PushDevice"("endpointHash");
CREATE INDEX IF NOT EXISTS "PushDevice_walletAddress_updatedAt_idx" ON "PushDevice"("walletAddress", "updatedAt");

-- The devices of today. A browser used by two accounts belongs to the last one that asked.
INSERT INTO "PushDevice" ("id", "walletAddress", "endpointHash", "endpoint", "p256dh", "auth", "createdAt", "updatedAt")
SELECT "id", "walletAddress", encode(sha256(convert_to("endpoint", 'UTF8')), 'hex'), "endpoint", "p256dh", "auth", "createdAt", "updatedAt"
FROM "PushSubscription" ORDER BY "updatedAt" DESC
ON CONFLICT DO NOTHING;
