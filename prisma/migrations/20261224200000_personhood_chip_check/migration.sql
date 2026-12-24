-- The document's chip, checked by us (24 Dec 2026, docs/ADR/008-documento-propio.md). A new table; no other changes, so the
-- version before this one runs on this database as well. Empty while PERSONHOOD_CHIP is off.
CREATE TABLE IF NOT EXISTS "PersonhoodChipCheck" (
  "wallet"     TEXT NOT NULL,
  "level"      TEXT NOT NULL,
  "algorithms" TEXT NOT NULL,
  "root"       TEXT NOT NULL,
  "checkedAt"  TIMESTAMP(3) NOT NULL,
  CONSTRAINT "PersonhoodChipCheck_pkey" PRIMARY KEY ("wallet")
);
