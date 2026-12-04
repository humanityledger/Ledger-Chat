-- Who saw a Status (lib/chat/story-views.ts). One row per viewer and Status; deleted after 48 h.
CREATE TABLE "StoryView" (
    "storyId" TEXT NOT NULL,
    "viewerAddress" TEXT NOT NULL,
    "viewedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "StoryView_pkey" PRIMARY KEY ("storyId", "viewerAddress")
);

CREATE INDEX "StoryView_storyId_viewedAt_idx" ON "StoryView"("storyId", "viewedAt");
CREATE INDEX "StoryView_viewedAt_idx" ON "StoryView"("viewedAt");
