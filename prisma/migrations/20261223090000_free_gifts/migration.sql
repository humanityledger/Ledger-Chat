-- The first edition of the gifts (23 Dec 2026): free, and kept here until the contract is open (docs/gifts/README.md).
-- Adds two tables and changes none.
CREATE TABLE IF NOT EXISTS "FreeGift" (
  "id"           TEXT NOT NULL,
  "series"       INTEGER NOT NULL,
  "finish"       INTEGER NOT NULL,
  "serial"       INTEGER NOT NULL,
  "finishNo"     INTEGER NOT NULL,
  "giverAddress" TEXT NOT NULL,
  "ownerAddress" TEXT NOT NULL,
  "turn"         INTEGER NOT NULL DEFAULT 0,
  "opened"       BOOLEAN NOT NULL DEFAULT false,
  "shown"        BOOLEAN NOT NULL DEFAULT false,
  "givenAt"      TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "gotAt"        TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "FreeGift_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "FreeGift_series_serial_key" ON "FreeGift"("series", "serial");
CREATE UNIQUE INDEX IF NOT EXISTS "FreeGift_series_finish_finishNo_key" ON "FreeGift"("series", "finish", "finishNo");
CREATE INDEX IF NOT EXISTS "FreeGift_ownerAddress_gotAt_idx" ON "FreeGift"("ownerAddress", "gotAt");
CREATE INDEX IF NOT EXISTS "FreeGift_giverAddress_givenAt_idx" ON "FreeGift"("giverAddress", "givenAt");

CREATE TABLE IF NOT EXISTS "FreeGiftHand" (
  "giftId"        TEXT NOT NULL,
  "n"             INTEGER NOT NULL,
  "walletAddress" TEXT NOT NULL,
  "at"            TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "FreeGiftHand_pkey" PRIMARY KEY ("giftId", "n"),
  CONSTRAINT "FreeGiftHand_giftId_fkey" FOREIGN KEY ("giftId") REFERENCES "FreeGift"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "FreeGiftHand_walletAddress_idx" ON "FreeGiftHand"("walletAddress");
