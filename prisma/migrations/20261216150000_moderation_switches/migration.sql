-- Migration: 20261216150000_moderation_switches (16 December 2026).
-- Operator switches against waves of abusive public communities (lib/moderation/raid.ts). Additive only.
CREATE TABLE IF NOT EXISTS "ModerationSwitch" (
    "key" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "updatedBy" TEXT NOT NULL,
    CONSTRAINT "ModerationSwitch_pkey" PRIMARY KEY ("key")
);
CREATE INDEX IF NOT EXISTS "Community_moderationStatus_createdAt_idx" ON "Community"("moderationStatus", "createdAt");
CREATE INDEX IF NOT EXISTS "Community_ownerAddress_createdAt_idx" ON "Community"("ownerAddress", "createdAt");
