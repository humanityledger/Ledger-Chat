-- Migration: 20261216120000_moderation_and_support (16 December 2026).
-- docs/plan/PROMPT_MODERACION_Y_SOPORTE.md: reports keep what was reported and why; communities get a
-- moderation status; people can be suspended; support tickets; an audit log of operator actions.
-- Additive only: no column or row is removed.
ALTER TABLE "ModerationReport" ADD COLUMN IF NOT EXISTS "kind" TEXT NOT NULL DEFAULT 'message';
ALTER TABLE "ModerationReport" ADD COLUMN IF NOT EXISTS "reason" TEXT;
ALTER TABLE "ModerationReport" ADD COLUMN IF NOT EXISTS "reportedAddress" TEXT;
ALTER TABLE "ModerationReport" ADD COLUMN IF NOT EXISTS "communityId" TEXT;
ALTER TABLE "ModerationReport" ADD COLUMN IF NOT EXISTS "evidence" TEXT;
ALTER TABLE "ModerationReport" ADD COLUMN IF NOT EXISTS "resolvedAt" TIMESTAMP(3);
ALTER TABLE "ModerationReport" ADD COLUMN IF NOT EXISTS "resolvedBy" TEXT;
ALTER TABLE "ModerationReport" ADD COLUMN IF NOT EXISTS "resolution" TEXT;
CREATE INDEX IF NOT EXISTS "ModerationReport_status_idx" ON "ModerationReport"("status");
CREATE INDEX IF NOT EXISTS "ModerationReport_messageHash_idx" ON "ModerationReport"("messageHash");
CREATE INDEX IF NOT EXISTS "ModerationReport_reportedAddress_idx" ON "ModerationReport"("reportedAddress");
CREATE INDEX IF NOT EXISTS "ModerationReport_communityId_idx" ON "ModerationReport"("communityId");

ALTER TABLE "Community" ADD COLUMN IF NOT EXISTS "moderationStatus" TEXT NOT NULL DEFAULT 'ACTIVE';
ALTER TABLE "Community" ADD COLUMN IF NOT EXISTS "moderationReason" TEXT;
ALTER TABLE "Community" ADD COLUMN IF NOT EXISTS "moderatedAt" TIMESTAMP(3);

CREATE TABLE IF NOT EXISTS "PersonSuspension" (
    "id" TEXT NOT NULL,
    "wallet" TEXT NOT NULL,
    "docKeys" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "personKey" TEXT,
    "reason" TEXT NOT NULL,
    "until" TIMESTAMP(3),
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "liftedAt" TIMESTAMP(3),
    "liftedBy" TEXT,
    CONSTRAINT "PersonSuspension_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "PersonSuspension_wallet_idx" ON "PersonSuspension"("wallet");
CREATE INDEX IF NOT EXISTS "PersonSuspension_personKey_idx" ON "PersonSuspension"("personKey");

CREATE TABLE IF NOT EXISTS "SupportTicket" (
    "id" TEXT NOT NULL,
    "ref" TEXT NOT NULL,
    "wallet" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "priority" TEXT NOT NULL DEFAULT 'normal',
    "communityId" TEXT,
    "reportedAddress" TEXT,
    "reportKey" TEXT,
    "lastUserAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastOperatorAt" TIMESTAMP(3),
    "userSeenAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "closedAt" TIMESTAMP(3),
    CONSTRAINT "SupportTicket_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "SupportTicket_ref_key" ON "SupportTicket"("ref");
CREATE INDEX IF NOT EXISTS "SupportTicket_wallet_updatedAt_idx" ON "SupportTicket"("wallet", "updatedAt");
CREATE INDEX IF NOT EXISTS "SupportTicket_status_priority_idx" ON "SupportTicket"("status", "priority");

CREATE TABLE IF NOT EXISTS "SupportMessage" (
    "id" TEXT NOT NULL,
    "ticketId" TEXT NOT NULL,
    "author" TEXT NOT NULL,
    "authorWallet" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "SupportMessage_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "SupportMessage_ticketId_createdAt_idx" ON "SupportMessage"("ticketId", "createdAt");
DO $$ BEGIN
  ALTER TABLE "SupportMessage" ADD CONSTRAINT "SupportMessage_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "SupportTicket"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS "ModerationAction" (
    "id" TEXT NOT NULL,
    "operator" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "targetType" TEXT NOT NULL,
    "targetId" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "meta" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ModerationAction_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "ModerationAction_targetType_targetId_idx" ON "ModerationAction"("targetType", "targetId");
CREATE INDEX IF NOT EXISTS "ModerationAction_createdAt_idx" ON "ModerationAction"("createdAt");
