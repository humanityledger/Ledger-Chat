-- Migration: 20261221200000_agent_links (21 December 2026).
-- AI agents linked by their owner (docs/design/AGENT_BRIDGE.md, packages/ledgerchat-agent). Additive only.
CREATE TABLE IF NOT EXISTS "AgentLink" (
    "id" TEXT NOT NULL,
    "ownerWallet" TEXT NOT NULL,
    "agentAddress" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "keyHash" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastUsedAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),
    CONSTRAINT "AgentLink_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "AgentLink_keyHash_key" ON "AgentLink"("keyHash");
CREATE INDEX IF NOT EXISTS "AgentLink_ownerWallet_idx" ON "AgentLink"("ownerWallet");
CREATE INDEX IF NOT EXISTS "AgentLink_agentAddress_idx" ON "AgentLink"("agentAddress");
