-- Community Apps and Governance were removed from Ledger Chat on 3 December 2026 (PR #413).
-- IRREVERSIBLE: run scripts/export-before-drop.ts against production first and keep the export.
-- Merge this migration only after Stefan Antonio Cirisanu says yes: deploys run `prisma migrate deploy`.

-- Community apps: entries first (they reference the apps), then the apps.
DROP TABLE IF EXISTS "CommunityAppEntry";
DROP TABLE IF EXISTS "CommunityApp";

-- Community proposals and votes (the only live use; /api/relayer/execute was already retired).
DROP TABLE IF EXISTS "ProposalVote";
DROP TABLE IF EXISTS "MarketProposal";
