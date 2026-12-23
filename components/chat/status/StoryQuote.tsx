"use client";

/**
 * Design 151, a reply to a story (ficha docs/plan/fichas/151-respuesta-a-una-historia.md).
 *
 * StoryQuote: the quote on top of the reply in the chat. «<name>'s story» or «Your story», and the
 * start of a text story or the word Photo or Video: no picture of the story travels in the message
 * (lib/chat/story-reply.ts). It is not a button: the story lasts 24 hours on our server and the
 * chat cannot open it, so nothing pretends to.
 *
 * StoryReplyBanner: the line over the composer while the reply is written, with where it goes and
 * what stays (the story goes after 24 hours; the reply is a message of this chat like any other).
 */

import React from 'react';
import { Image as PhotoIcon, Type as TextIcon, Video as VideoIcon, X } from 'lucide-react';
import { useT } from '@/lib/i18n/client';
import type { StoryQuoteKind } from '@/lib/chat/story-reply';

function KindGlyph({ kind, size = 16 }: { kind: StoryQuoteKind; size?: number }) {
  const props = { size, strokeWidth: 1.75, 'aria-hidden': true } as const;
  if (kind === 'image') return <PhotoIcon {...props} />;
  if (kind === 'video') return <VideoIcon {...props} />;
  return <TextIcon {...props} />;
}

function useQuoteBody() {
  const t = useT();
  return (kind: StoryQuoteKind, snippet: string): string => {
    if (kind === 'image') return t('Photo');
    if (kind === 'video') return t('Video');
    return snippet.trim() || t('Text');
  };
}

export function StoryQuote({ kind, snippet, mine, authorName, onDark }: {
  kind: StoryQuoteKind;
  snippet: string;
  /** True when the story was mine (I received the reply). */
  mine: boolean;
  /** The other person's name, when the story was theirs; null in a group or when unknown. */
  authorName: string | null;
  /** The reply is my own bubble (ink background). */
  onDark: boolean;
}) {
  const t = useT();
  const body = useQuoteBody();
  const label = mine ? t('Your story') : authorName ? t("{name}'s story", { name: authorName }) : t('Story');
  return (
    <div
      data-testid="story-quote"
      className={`flex items-center gap-2.5 mb-1.5 -mx-1 p-2 rounded-[10px] text-left max-w-[260px] ${onDark ? 'bg-white/10' : 'lg-recessed'}`}
    >
      <span
        className={`w-9 h-[54px] rounded-md shrink-0 flex items-center justify-center ${onDark ? 'bg-white/15 text-white/85' : 'bg-[#e4e7ec] text-[#475061]'}`}
      >
        <KindGlyph kind={kind} />
      </span>
      <span className="flex flex-col min-w-0">
        <span className={`text-[12.5px] font-semibold truncate ${onDark ? 'text-white/90' : 'text-[#15171c]'}`}>{label}</span>
        <span className={`text-[12.5px] line-clamp-2 ${onDark ? 'text-white/75' : 'text-[#5b606b]'}`}>{body(kind, snippet)}</span>
      </span>
    </div>
  );
}

export function StoryReplyBanner({ kind, snippet, authorName, onCancel }: {
  kind: StoryQuoteKind;
  snippet: string;
  authorName: string;
  onCancel: () => void;
}) {
  const t = useT();
  const body = useQuoteBody();
  return (
    <div data-testid="story-reply-banner" className="mx-3 mt-2 pl-3 pr-1.5 py-2 lg-recessed border border-[#e4e7ec] rounded-xl flex items-start gap-2">
      <span className="w-9 h-[54px] rounded-md shrink-0 flex items-center justify-center bg-[#e4e7ec] text-[#475061]">
        <KindGlyph kind={kind} />
      </span>
      <div className="flex-1 min-w-0">
        <p className="text-[12.5px] font-medium text-[#15171c]">{t("Replying to {name}'s story", { name: authorName })}</p>
        <p className="text-[13.5px] text-[#5b606b] truncate">{body(kind, snippet)}</p>
        <p className="mt-1 text-[12.5px] leading-[17px] text-[#5b606b]">
          {t('The story disappears after 24 hours. Your reply stays in this chat like any other message, with a short quote of the story.')}
        </p>
      </div>
      <button
        type="button"
        onClick={onCancel}
        className="icon-btn w-11 h-11 rounded-full hover:bg-[#eff1f4] flex items-center justify-center text-[#475061] shrink-0"
        aria-label={t('Cancel reply')}
      >
        <X size={16} strokeWidth={1.9} />
      </button>
    </div>
  );
}
