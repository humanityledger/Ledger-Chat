'use client';
/**
 * Design 044 (15 Dec 2026): the archived chats, on the board structure. Pure, like ChatListChrome, so
 * the chat list harness (/chat?e2e=chatlist&state=archived) mounts the same markup as LedgerChatV2.
 *
 *   ArchivedEntry   the row at the top of the list: "Archived" and how many
 *   ArchivedHeader  inside the archived view: Back, the title and how many
 *   ArchivedNote    under the rows: what happens when a new message arrives
 *
 * Not from the board: its "Keep archived" switch. The code has no such choice: an archived chat stays
 * archived when a message arrives (only "Move to inbox" brings it back, toggleArchive in
 * LedgerChatV2), so the note says that instead of offering a switch that would do nothing.
 */
import React from 'react';
import { Archive, ChevronLeft, ChevronRight } from 'lucide-react';
import { useT } from '@/lib/i18n/client';

/** "1 chat", "{count} chats": the count under the title (English keys, translated with t()). */
export function chatCountKey(count: number): { key: '1 chat' | '{count} chats'; params?: { count: number } } {
  return count === 1 ? { key: '1 chat' } : { key: '{count} chats', params: { count } };
}

export function ArchivedEntry({ count, onOpen }: { count: number; onOpen: () => void }) {
  const tr = useT();
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-expanded={false}
      data-testid="archived-entry"
      className="w-full text-left px-4 min-h-[48px] flex items-center justify-between gap-3"
      style={{ borderBottom: '1px solid var(--ld-divider)', color: 'var(--ld-text-2)' }}
    >
      <span className="flex items-center gap-3">
        <Archive size={17} strokeWidth={1.8} aria-hidden="true" />
        <span className="ld-body" style={{ fontWeight: 500, color: 'var(--ld-ink)' }}>{tr("Archived")}</span>
      </span>
      <span className="flex items-center gap-1 ld-meta tabular-nums">
        {count}
        <ChevronRight size={16} strokeWidth={1.9} aria-hidden="true" />
      </span>
    </button>
  );
}

export function ArchivedHeader({ count, onBack }: { count: number; onBack: () => void }) {
  const tr = useT();
  const c = chatCountKey(count);
  return (
    <div className="flex items-center gap-2 px-2 py-2" data-testid="archived-header" style={{ borderBottom: '1px solid var(--ld-divider)' }}>
      <button type="button" onClick={onBack} className="ld-icon-btn shrink-0" aria-label={tr("Back to chats")}>
        <ChevronLeft size={20} aria-hidden="true" />
      </button>
      <div className="min-w-0">
        <h2 className="ld-title">{tr("Archived chats")}</h2>
        <p className="ld-small">{tr(c.key, c.params)}</p>
      </div>
    </div>
  );
}

export function ArchivedNote() {
  const tr = useT();
  return (
    <div className="ld-note mx-4 my-3" data-testid="archived-note">
      <span style={{ flex: 'none', marginTop: 2 }}><Archive size={16} aria-hidden="true" /></span>
      <span>{tr("Archived chats stay here when a new message arrives. To bring one back, choose Move to inbox in its actions.")}</span>
    </div>
  );
}
