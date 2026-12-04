-- Migration: 20261204130000_personhood_documents (additive only).
-- A person may verify with more than one document (passport, ID card): ZKPassport gives each its own
-- identifier. Each further document of a verified person is linked to the same account, so signing
-- in with any of them finds that account (lib/personhood/store.ts).
CREATE TABLE IF NOT EXISTS "PersonhoodDocument" (
    "docKey" TEXT NOT NULL,
    "wallet" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PersonhoodDocument_pkey" PRIMARY KEY ("docKey")
);
CREATE INDEX IF NOT EXISTS "PersonhoodDocument_wallet_idx" ON "PersonhoodDocument"("wallet");
