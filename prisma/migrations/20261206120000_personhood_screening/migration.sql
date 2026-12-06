-- Migration: 20261206120000_personhood_screening (additive only).
-- The Aztec human credential refuses jurisdiction 0 and the sanctioned floor. The server keeps no
-- nationality: it records only that a verified document's nationality was outside the floor
-- (lib/personhood/screening.ts), and credentials carry jurisdiction 1000 ("screened, not disclosed").
CREATE TABLE IF NOT EXISTS "PersonhoodScreening" (
    "docKey" TEXT NOT NULL,
    "screenedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PersonhoodScreening_pkey" PRIMARY KEY ("docKey")
);
ALTER TABLE "HumanCredential" ALTER COLUMN "jurisdiction" SET DEFAULT 1000;
