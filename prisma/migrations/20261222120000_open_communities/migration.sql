-- Migration: 20261222120000_open_communities (22 December 2026).
-- Public communities whose posts anyone signed in can read, our server included
-- (docs/communities/OPEN_COMMUNITIES.md). Additive only: every existing community keeps openPosts = false.
ALTER TABLE "Community" ADD COLUMN IF NOT EXISTS "openPosts" BOOLEAN NOT NULL DEFAULT false;
-- Reactions, votes and poll closings of an open community: rows that are not posts.
ALTER TABLE "CommunityPost" ADD COLUMN IF NOT EXISTS "control" BOOLEAN NOT NULL DEFAULT false;
CREATE INDEX IF NOT EXISTS "CommunityPost_communityId_channelId_control_createdAt_idx" ON "CommunityPost"("communityId", "channelId", "control", "createdAt");
