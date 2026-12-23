'use client';
import React from 'react';
import { presenceKind, presenceText } from '@/lib/chat/presence';
import { useT } from '@/lib/i18n/client';

/**
 * The status line under a contact's name in the chat header (design 103): "Typing…", "Online", or a
 * last-seen / fallback text, as text only. One line of fixed height that never changes the header's
 * layout. Nothing animates: the other person's typing is not something this person did (NORMA §7).
 */
export function PresenceLine({ typing, online, idle }: { typing: boolean; online: boolean; idle: string }) {
  const tr = useT();
  const kind = presenceKind({ typing, online });
  const text = presenceText({ typing, online, idle }, tr);
  return (
    <span className="relative block h-[18px] leading-[18px] min-w-0" aria-live="polite">
      <span className={`block truncate text-[13px] text-[var(--ld-text-3)] ${kind === 'idle' ? '' : 'font-medium'}`} data-presence={kind}>
        {text}
      </span>
    </span>
  );
}

/**
 * "Sara is typing…" at the end of the thread (design 103): a quiet bubble with the sentence, no dots
 * and no animation. It sits inside the scroll flow, so the list keeps its height.
 */
export function PeerTypingBubble({ label }: { label: string }) {
  return (
    <div className="ld-card self-start mt-2 ml-1" style={{ padding: '10px 14px', borderBottomLeftRadius: 6 }} role="status" data-testid="peer-typing">
      <span className="ld-meta" style={{ display: 'block', fontStyle: 'italic', color: 'var(--ld-text-3)' }}>{label}</span>
    </div>
  );
}
