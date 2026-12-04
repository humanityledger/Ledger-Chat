-- Migration: 20261204120000_human_credential (additive only). Phase A of the Aztec human credential
-- (docs/AZTEC_HUMAN_CREDENTIAL.md): one IdentityCredential leaf per account verified with ZKPassport.
-- Holds the device's commitment H([member, secret]) (the secret never reaches us), the salt and expiry
-- chosen by the issuer, and the jurisdiction (0 = not disclosed). Leaf index = id - 1.
CREATE TABLE IF NOT EXISTS "HumanCredential" (
    "id" SERIAL NOT NULL,
    "wallet" TEXT NOT NULL,
    "commitment" TEXT NOT NULL,
    "salt" TEXT NOT NULL,
    "expiry" INTEGER NOT NULL,
    "jurisdiction" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "HumanCredential_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "HumanCredential_wallet_key" ON "HumanCredential"("wallet");
CREATE UNIQUE INDEX IF NOT EXISTS "HumanCredential_commitment_key" ON "HumanCredential"("commitment");
