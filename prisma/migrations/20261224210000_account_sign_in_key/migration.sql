-- The second key an account signs in with (24 Dec 2026, docs/ADR/009-claves-de-la-cuenta-sin-curva.md). A new table; no other
-- changes, so the version before this one runs on this database as well. Empty while PQ_SIGNIN is off.
CREATE TABLE IF NOT EXISTS "AccountSignInKey" (
  "wallet"    TEXT NOT NULL,
  "publicKey" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AccountSignInKey_pkey" PRIMARY KEY ("wallet")
);
