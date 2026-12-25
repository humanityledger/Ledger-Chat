-- The log of names (25 Dec 2026, lib/transparency). A new table; nothing else changes and nothing is copied
-- into it: a name enters the first time somebody looks it up with the log on.
CREATE TABLE IF NOT EXISTS "NameLogEntry" (
  "seq"           INTEGER NOT NULL,
  "nameIndex"     TEXT NOT NULL,
  "version"       INTEGER NOT NULL,
  "holder"        TEXT NOT NULL,
  "mapRoot"       TEXT NOT NULL,
  "at"            TIMESTAMP(3) NOT NULL,
  "walletAddress" TEXT,
  "opening"       TEXT,
  CONSTRAINT "NameLogEntry_pkey" PRIMARY KEY ("seq")
);
CREATE UNIQUE INDEX IF NOT EXISTS "NameLogEntry_nameIndex_version_key" ON "NameLogEntry"("nameIndex", "version");
CREATE INDEX IF NOT EXISTS "NameLogEntry_walletAddress_idx" ON "NameLogEntry"("walletAddress");
