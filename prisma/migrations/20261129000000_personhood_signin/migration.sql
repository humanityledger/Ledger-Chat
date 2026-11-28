-- Migration: 20261129000000_personhood_signin (additive only). Sign-in with ZKPassport: a verified
-- request can wait for its account to be opened in the same browser.
ALTER TABLE "PersonhoodChallenge" ALTER COLUMN "wallet" DROP NOT NULL;
ALTER TABLE "PersonhoodChallenge" ADD COLUMN IF NOT EXISTS "docKey" TEXT;
ALTER TABLE "PersonhoodChallenge" ADD COLUMN IF NOT EXISTS "personKey" TEXT;
ALTER TABLE "PersonhoodChallenge" ADD COLUMN IF NOT EXISTS "verifiedAt" TIMESTAMP(3);
ALTER TABLE "PersonhoodChallenge" ADD COLUMN IF NOT EXISTS "claimedAt" TIMESTAMP(3);
