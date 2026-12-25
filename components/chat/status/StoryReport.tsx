'use client';
/**
 * Report someone else's story (25 Dec 2026). The viewer closes first and this sheet opens in its place: a reason, and what is
 * sent. The server finds who published it and the words in its own record (app/api/moderation/report/route.ts).
 */
import React from 'react';
import { toast } from 'sonner';
import { ReportMessageSheet } from '@/components/chat/ReportMessageSheet';
import { storyQuoteKind, storyQuoteSnippet } from '@/lib/chat/story-reply';
import { useT } from '@/lib/i18n/client';
import { storyReportBody } from '@/lib/moderation/report-reasons';
import type { ViewerStory } from './StoryViewer';

export function StoryReport({ story, authorName, onClose }: { story: ViewerStory | null; authorName: string; onClose: () => void }) {
  const t = useT();
  const kind = story ? storyQuoteKind(story.mediaType) : 'text';
  const what = !story ? '' : kind === 'text' ? storyQuoteSnippet(story) : kind === 'image' ? t('Photo') : t('Video');
  const send = async (reason: string) => {
    if (!story) return;
    onClose();
    try {
      const r = await fetch('/api/moderation/report', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(storyReportBody(story.id, reason, Date.now())) });
      if (!r.ok) throw new Error(String(r.status));
      toast.success(t('Reported. Thank you.'));
    } catch { toast.error(t('The report did not go through. Try again in a moment.')); }
  };
  return <ReportMessageSheet open={story !== null} target="story" preview={`${authorName} · ${what}`} onReport={(reason) => void send(reason)} onClose={onClose} />;
}
