'use client';
/**
 * The pieces around the rows of the Chats list, without data: the filters, the empty inbox and the
 * empty filter. Pure, like ChatListRow, so the chat list harness (/chat?e2e=chatlist) mounts the
 * same markup that LedgerChatV2 draws.
 */
import React from 'react';
import { GlassTabs } from '@/components/ui/GlassTabs';
import { FolderOpen, MessagesSquare } from 'lucide-react';
import { usePlayEdition } from '@/lib/platform/usePlayEdition';
import { useT } from '@/lib/i18n/client';

export type ChatFilter = 'all' | 'unread' | 'groups' | 'payments';
/** A fixed filter, or one of your folders (design 052, lib/chat/chat-folders.ts). */
export type ListFilter = ChatFilter | `folder:${string}`;

export const CHAT_FILTERS: ReadonlyArray<readonly [ChatFilter, string]> = [
  ['all', 'All'], ['unread', 'Unread'], ['groups', 'Groups'], ['payments', 'Payments'],
] as const;

/**
 * Design 042: the chips scroll sideways on one line (never wrap under the search), each 36 px high
 * inside a 44 px touch row, and Unread says how many chats have something new.
 */
export function ChatListFilters({ value, onChange, unreadChats = 0, folders, onFolders }: {
  value: ListFilter;
  onChange: (f: ListFilter) => void;
  unreadChats?: number;
  /** Design 052: your folders, as chips after the fixed ones. */
  folders?: ReadonlyArray<{ id: string; name: string }>;
  /** Design 052: the last chip, «Folders», opens the folders sheet. */
  onFolders?: () => void;
}) {
  const tr = useT();
  const inPlayApp = usePlayEdition();
  const chip = (on: boolean) => `icon-btn shrink-0 h-9 px-3.5 rounded-full text-[13px] whitespace-nowrap transition-colors ${on ? 'bg-[#141900] lg-ink text-white font-semibold' : 'lg-card text-[#141900] font-medium hover:bg-[#f9f3ea]'}`;
  return (
    <GlassTabs tone="ink" drag={false} items="button" role="group" aria-label={tr("Filter chats")} className="flex gap-1.5 overflow-x-auto no-scrollbar -mx-4 px-4 md:-mx-5 md:px-5 py-1" data-chat-filters="">
      {CHAT_FILTERS.filter(([id]) => !inPlayApp || id !== 'payments').map(([id, label]) => (
        <button
          key={id}
          type="button"
          aria-pressed={value === id}
          onClick={() => onChange(id)}
          className={`icon-btn shrink-0 h-9 px-3.5 rounded-full text-[13px] whitespace-nowrap transition-colors ${value === id ? 'bg-[#141900] lg-ink text-white font-semibold' : 'lg-card text-[#141900] font-medium hover:bg-[#f9f3ea]'}`}
        >
          {tr(label)}
          {id === 'unread' && unreadChats > 0 ? <span className="tabular-nums">{' · '}{unreadChats > 99 ? '99+' : unreadChats}</span> : null}
        </button>
      ))}
      {folders?.map(f => {
        const id = `folder:${f.id}` as const;
        return (
          <button key={id} type="button" aria-pressed={value === id} onClick={() => onChange(id)} className={`${chip(value === id)} max-w-[180px] truncate`} data-chat-filter-folder={f.id}>
            {f.name}
          </button>
        );
      })}
      {onFolders && (
        <button type="button" onClick={onFolders} className={`${chip(false)} inline-flex items-center gap-1.5`} data-chat-folders-open="">
          <FolderOpen size={15} strokeWidth={1.9} aria-hidden="true" />{tr("Folders")}
        </button>
      )}
    </GlassTabs>
  );
}

/**
 * A part of the list (design 040/057): an uppercase label with its count and the rows in one card.
 * The card is static glass (ld-card: no backdrop-filter), so it costs the same for 5 rows or 500.
 */
export function ChatListSection({ label, count, children }: { label: 'Pinned' | 'Chats' | null; count?: number; children: React.ReactNode }) {
  const tr = useT();
  return (
    <section className="px-4 md:px-3 pt-3" aria-label={label ? tr(label) : undefined} data-chat-section={label ?? 'all'}>
      {label && (
        <p className="ld-label px-1 pb-2">{tr(label)}{typeof count === 'number' ? <span className="tabular-nums">{' · '}{count}</span> : null}</p>
      )}
      <div className="ld-card [&>.hl-row+.hl-row]:border-t [&>.hl-row+.hl-row]:border-[#e8e8e6]" data-chat-card="">
        {children}
      </div>
    </section>
  );
}

/**
 * While this device opens its message client and there is no chat on screen yet (design 055):
 * grey rows that do not shimmer (NORMA §5), and what is happening in words.
 */
export function ChatListLoading() {
  const tr = useT();
  return (
    <div className="px-4 md:px-3 pt-3" role="status" aria-live="polite" data-chat-list-loading="">
      <div className="ld-card" aria-hidden="true">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className={`flex items-center gap-3 px-4 h-[72px] ${i ? 'border-t border-[#e8e8e6]' : ''}`}>
            <span className="w-12 h-12 rounded-full bg-[#e8e8e6] shrink-0" />
            <span className="flex-1 min-w-0 flex flex-col gap-2">
              <span className="h-3 w-2/5 rounded-full bg-[#e8e8e6]" />
              <span className="lg-recessed h-3 w-3/5 rounded-full bg-[#f2ede4]" />
            </span>
          </div>
        ))}
      </div>
      <p className="ld-small text-center pt-3">{tr("Loading your chats on this device…")}</p>
    </div>
  );
}

/**
 * No conversation at all yet (design 047): what to do, as two buttons that exist in the app
 * (the search field and your code), not a paragraph pointing "above".
 */
export function ChatListInboxEmpty({ onSearch, onShowCode }: { onSearch?: () => void; onShowCode?: () => void }) {
  const tr = useT();
  return (
    <div className="flex flex-col flex-1 items-center justify-center text-center px-6 py-10" data-chat-list-empty="inbox">
      <div className="ld-row__icon w-16 h-16 rounded-[18px] mb-4 text-[#141900]" aria-hidden="true">
        <MessagesSquare size={28} strokeWidth={1.6} />
      </div>
      <h2 className="ld-title">{tr("You have no chats yet")}</h2>
      <p className="ld-meta !mt-1.5 max-w-[300px]">{tr("Share your username or your code so people can write to you, or search for someone.")}</p>
      {(onSearch || onShowCode) && (
        <div className="w-full max-w-[320px] mt-6 flex flex-col gap-2">
          {onSearch && (
            <button type="button" onClick={onSearch} className="h-12 rounded-xl bg-[#141900] lg-ink text-white text-[15px] font-semibold hover:bg-[#292e17] transition-colors">
              {tr("Search for someone")}
            </button>
          )}
          {onShowCode && (
            <button type="button" onClick={onShowCode} className="h-11 rounded-xl lg-card text-[#141900] text-[15px] font-semibold hover:bg-[#f9f3ea] transition-colors">
              {tr("Show my code")}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/** Conversations exist, but none passes the filter. */
export function ChatListFilterEmpty({ filter, onAddChats }: { filter: ListFilter; onAddChats?: () => void }) {
  const tr = useT();
  // Design 052: an empty folder says so and offers to add chats to it.
  if (filter.startsWith('folder:')) {
    return (
      <div className="px-6 py-10 flex flex-col items-center text-center gap-3" data-chat-list-empty="folder">
        <p className="text-[14px] text-[#4b4f3b]">{tr("No chats in this folder.")}</p>
        {onAddChats && <button type="button" className="ld-btn ld-btn--secondary" onClick={onAddChats}>{tr("Add chats")}</button>}
      </div>
    );
  }
  return (
    <p className="px-6 py-10 text-center text-[14px] text-[#4b4f3b]" data-chat-list-empty={filter}>
      {filter === 'unread' ? tr("You are all caught up.") : filter === 'groups' ? tr("No group chats yet.") : filter === 'payments' ? tr("No chats with a recent payment.") : tr("No chats here.")}
    </p>
  );
}
