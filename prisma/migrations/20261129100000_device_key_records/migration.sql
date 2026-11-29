-- Migration: 20261129100000_device_key_records (additive only). A passkey added on a second device
-- (an iPhone, for an account whose passkey was made with Windows Hello) wraps the account root under its
-- own PRF; this keeps that ciphertext so the device can open the account after its browser clears site
-- data. The server cannot open it (lib/g8/deviceKey.ts).
CREATE TABLE IF NOT EXISTS "DeviceKeyRecord" (
    "credentialId" TEXT NOT NULL,
    "wallet" TEXT NOT NULL,
    "iv" TEXT NOT NULL,
    "ct" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "DeviceKeyRecord_pkey" PRIMARY KEY ("credentialId")
);
CREATE INDEX IF NOT EXISTS "DeviceKeyRecord_wallet_idx" ON "DeviceKeyRecord"("wallet");
