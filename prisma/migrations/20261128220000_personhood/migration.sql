-- Migration: 20261128220000_personhood (additive only). G8 Level 2: one person, one account.
CREATE TABLE IF NOT EXISTS "PersonhoodBinding" (
    "id" TEXT NOT NULL,
    "wallet" TEXT NOT NULL,
    "docKey" TEXT NOT NULL,
    "personKey" TEXT,
    "method" TEXT NOT NULL DEFAULT 'zkpassport',
    "facematch" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "PersonhoodBinding_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "PersonhoodBinding_wallet_key" ON "PersonhoodBinding"("wallet");
CREATE UNIQUE INDEX IF NOT EXISTS "PersonhoodBinding_docKey_key" ON "PersonhoodBinding"("docKey");
CREATE UNIQUE INDEX IF NOT EXISTS "PersonhoodBinding_personKey_key" ON "PersonhoodBinding"("personKey");

CREATE TABLE IF NOT EXISTS "PersonhoodChallenge" (
    "nonce" TEXT NOT NULL,
    "wallet" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PersonhoodChallenge_pkey" PRIMARY KEY ("nonce")
);
CREATE INDEX IF NOT EXISTS "PersonhoodChallenge_wallet_idx" ON "PersonhoodChallenge"("wallet");
