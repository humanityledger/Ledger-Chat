'use client';
/**
 * The pieces around the rows of the Chats list, without data: the filters, the empty inbox and the
 * empty filter. Pure, like ChatListRow, so the chat list harness (/chat?e2e=chatlist) mounts the
 * same markup that LedgerChatV2 draws.
 */
import React from 'react';
import { useT } from '@/lib/i18n/client';

export type ChatFilter = 'all' | 'unread' | 'groups' | 'payments';

export const CHAT_FILTERS: ReadonlyArray<readonly [ChatFilter, string]> = [
  ['all', 'All'], ['unread', 'Unread'], ['groups', 'Groups'], ['payments', 'Payments'],
] as const;

export function ChatListFilters({ value, onChange }: { value: ChatFilter; onChange: (f: ChatFilter) => void }) {
  const tr = useT();
  return (
    <div role="group" aria-label={tr("Filter chats")} className="flex gap-1.5 flex-wrap">
      {CHAT_FILTERS.map(([id, label]) => (
        <button
          key={id}
          type="button"
          aria-pressed={value === id}
          onClick={() => onChange(id)}
          className={`icon-btn h-8 px-3 rounded-full text-[13px] transition-colors ${value === id ? 'bg-[#15171c] lg-ink text-white font-semibold' : 'lg-card text-[#15171c] font-medium hover:bg-[#f7f8fa]'}`}
        >
          {tr(label)}
        </button>
      ))}
    </div>
  );
}

/** No conversation at all yet. */
export function ChatListInboxEmpty() {
  const tr = useT();
  return (
    <div className="flex flex-col flex-1 px-6 py-10" data-chat-list-empty="inbox">
      <p className="font-[family-name:var(--font-aztec-mono)] text-[12px] text-[#5b606b]">{tr("No conversations yet")}</p>
      <p className="mt-2 text-[15px] font-semibold tracking-[-0.01em] text-[#15171c]">{tr("Your inbox is empty")}</p>
      <p className="mt-1 text-[14px] text-[#475061] leading-relaxed max-w-[280px]">{tr("Search for a name or an @username, or paste a wallet address above, to start your first conversation.")}</p>
    </div>
  );
}

/** Conversations exist, but none passes the filter. */
export function ChatListFilterEmpty({ filter }: { filter: ChatFilter }) {
  const tr = useT();
  return (
    <p className="px-6 py-10 text-center text-[14px] text-[#5b606b]" data-chat-list-empty={filter}>
      {filter === 'unread' ? tr("You are all caught up.") : filter === 'groups' ? tr("No group chats yet.") : filter === 'payments' ? tr("No chats with a recent payment.") : tr("No chats here.")}
    </p>
  );
}
