'use client';
/**
 * Design 056: several chats selected in the list. The header (Stop selecting and how many) takes
 * the place of the list's own header, and the action bar sits at the foot of the list column,
 * where the dock was. Pure, so the chat list harness (/chat?e2e=chatlist&state=select) mounts the
 * same markup; LedgerChatV2 decides what each action does (lib/chat/list-selection.ts).
 */
import React from 'react';
import { Archive, ArchiveRestore, Bell, BellOff, CheckCheck, Trash2, X } from 'lucide-react';
import { useT } from '@/lib/i18n/client';
import { selectedTitle, type SelectionPlan } from '@/lib/chat/list-selection';

export function ChatSelectionHeader({ count, onClose }: { count: number; onClose: () => void }) {
  const tr = useT();
  const [key, params] = selectedTitle(count);
  return (
    <div className="flex items-center gap-1 -mx-2 min-h-[44px]" role="toolbar" aria-label={tr("Selected chats")}>
      <button type="button" className="ld-icon-btn" onClick={onClose} aria-label={tr("Stop selecting")}>
        <X size={20} strokeWidth={1.9} aria-hidden="true" />
      </button>
      <h1 className="ld-title" aria-live="polite">{tr(key, params)}</h1>
    </div>
  );
}

const ACT = 'flex flex-col items-center justify-center gap-1 min-h-[52px] min-w-[64px] flex-1 rounded-xl border-0 bg-transparent text-[12.5px] font-medium disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#141900]';

export function ChatSelectionActions({ plan, onArchive, onMute, onRead, onDelete }: {
  plan: SelectionPlan;
  onArchive: () => void;
  onMute: () => void;
  onRead: () => void;
  onDelete: () => void;
}) {
  const tr = useT();
  const none = plan.count === 0;
  return (
    <div
      className="ld-bar flex gap-1"
      style={{ paddingTop: 8, paddingBottom: 'max(10px, env(safe-area-inset-bottom, 0px))' }}
      role="toolbar"
      aria-label={tr("Actions for the selected chats")}
      data-chat-selection-actions=""
    >
      <button type="button" className={ACT} style={{ color: 'var(--ld-ink)' }} disabled={none} onClick={onArchive}>
        {plan.archive === 'unarchive'
          ? <><ArchiveRestore size={20} strokeWidth={1.9} aria-hidden="true" />{tr("Move to inbox")}</>
          : <><Archive size={20} strokeWidth={1.9} aria-hidden="true" />{tr("Archive")}</>}
      </button>
      <button type="button" className={ACT} style={{ color: 'var(--ld-ink)' }} disabled={none} onClick={onMute}>
        {plan.mute === 'unmute'
          ? <><Bell size={20} strokeWidth={1.9} aria-hidden="true" />{tr("Unmute")}</>
          : <><BellOff size={20} strokeWidth={1.9} aria-hidden="true" />{tr("Mute")}</>}
      </button>
      <button type="button" className={ACT} style={{ color: 'var(--ld-ink)' }} disabled={plan.unread.length === 0} onClick={onRead}>
        <CheckCheck size={20} strokeWidth={1.9} aria-hidden="true" />{tr("Mark read")}
      </button>
      <button type="button" className={ACT} style={{ color: 'var(--ld-danger)' }} disabled={none} onClick={onDelete}>
        <Trash2 size={20} strokeWidth={1.9} aria-hidden="true" />{tr("Delete")}
      </button>
    </div>
  );
}
