-- Migration: 20261129020000_personhood_display_name (additive only). The verified name shown with the
-- gold tick: given name and the initial of the surname ("Stefan C."), taken from the ZKPassport proof on
-- the server at verification time and never editable. Nothing else of the document is stored.
ALTER TABLE "PersonhoodBinding" ADD COLUMN IF NOT EXISTS "displayName" TEXT;
ALTER TABLE "PersonhoodChallenge" ADD COLUMN IF NOT EXISTS "displayName" TEXT;
