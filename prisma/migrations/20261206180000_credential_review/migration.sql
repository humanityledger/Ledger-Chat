-- Migration: 20261206180000_credential_review (security review, 6 December 2026).
-- L-3: credential expiry as 64-bit (a 32-bit column overflows on 19 January 2038, so issuance with a
--      long expiry would fail earlier).
-- M-1: screenings record the list version they were checked against; credentials can be revoked.
-- L-4 / R-1: credential trees are stored by the operator, and paths are served from them.
ALTER TABLE "HumanCredential" ALTER COLUMN "expiry" TYPE BIGINT;
ALTER TABLE "HumanCredential" ADD COLUMN IF NOT EXISTS "revokedAt" TIMESTAMP(3);
-- L-6: a credential can move to a new commitment only before it was first published (SEC-I2).
ALTER TABLE "HumanCredential" ADD COLUMN IF NOT EXISTS "publishedAt" TIMESTAMP(3);
ALTER TABLE "PersonhoodScreening" ADD COLUMN IF NOT EXISTS "listVersion" INTEGER NOT NULL DEFAULT 1;

CREATE TABLE IF NOT EXISTS "CredentialSnapshot" (
    "id" SERIAL NOT NULL,
    "root" TEXT NOT NULL,
    "leafCount" INTEGER NOT NULL,
    "leaves" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "publishedAt" TIMESTAMP(3),
    "publishTx" TEXT,
    CONSTRAINT "CredentialSnapshot_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "CredentialSnapshot_root_key" ON "CredentialSnapshot"("root");
