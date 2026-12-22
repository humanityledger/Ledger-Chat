'use client';
/**
 * One row of the Chats list, without data: LedgerChatV2 works out the name, the preview and the
 * state, and this draws them. Pure, so the chat list harness (components/chat/e2e/ChatListHarness,
 * /chat?e2e=chatlist) can mount it with fixtures, and so the design pass (040–057) changes one file.
 * The row sits inside SwipeableConversationRow, which keeps the swipe actions.
 *
 * Performance (docs/ops/slo.md): a row is a plain button with no backdrop-filter and no heavy
 * shadow, because the list can hold hundreds of them.
 */
import React from 'react';
import { BellOff, Check, Pin } from 'lucide-react';
import { GoldTick } from '@/components/personhood/GoldTick';
import { RowLock, RowTicks } from '@/components/chat/ChatRowMeta';
import { useT } from '@/lib/i18n/client';

/** Today's messages show the time, older ones the day and month, in the browser's locale. */
export function formatRowTime(t: string | number | Date | undefined | null, now: Date = new Date()): string {
  if (!t) return '';
  const d = new Date(t);
  const isToday = d.toDateString() === now.toDateString();
  return isToday
    ? d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : d.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

export interface ChatListRowProps {
  peerAddress: string;
  displayLabel: string;
  /** The person's name came from their document (ZKPassport): gold tick. */
  verified: boolean;
  isMuted: boolean;
  isPinned: boolean;
  isActive: boolean;
  /** Online dot, shown only on the chat that is open (presence is known only there). */
  online: boolean;
  /** Null when the chat has no last message: no time is drawn. */
  timeLabel: string | null;
  /** Null when there is nothing to show under the name (a cleared chat). */
  preview: string | null;
  /** Direct messages are MLS end to end: the lock. */
  isDm: boolean;
  /** The state of the last message when it is yours, else null (no ticks). */
  lastMine: { status?: string } | null;
  readReceipts: boolean;
  unreadCount: number;
  avatar: React.ReactNode;
  onClick: () => void;
  onContextMenu: (e: React.MouseEvent) => void;
  /** Design 056: set while several chats are being selected. The row is then a checkbox. */
  selected?: boolean;
}

export function ChatListRow({
  displayLabel, verified, isMuted, isPinned, isActive, online, timeLabel, preview, isDm, lastMine,
  readReceipts, unreadCount, avatar, onClick, onContextMenu, selected,
}: ChatListRowProps) {
  const tr = useT();
  const selecting = typeof selected === 'boolean';
  return (
    <button
      type="button"
      onContextMenu={onContextMenu}
      onClick={onClick}
      // Inside the section card (ChatListSection): full width, 72 px, the divider comes from the card.
      className={`w-full text-left px-4 min-h-[72px] py-3 transition-colors ${isActive || selected ? 'bg-[#f1f2f4]' : 'hover:bg-[#f7f8fa]'}`}
      aria-current={isActive && !selecting ? 'true' : undefined}
      role={selecting ? 'checkbox' : undefined}
      aria-checked={selecting ? selected : undefined}
      data-chat-row=""
    >
      <div className="flex items-center gap-3 w-full">
        {selecting && (
          // The mark of a selected chat (design 056): ink with a tick, or an empty ring.
          <span aria-hidden="true" className={`w-[22px] h-[22px] rounded-full shrink-0 flex items-center justify-center ${selected ? 'bg-[#15171c] text-white' : 'border-2 border-[#5b606b] bg-white'}`}>
            {selected ? <Check size={14} strokeWidth={2.6} /> : null}
          </span>
        )}
        <div className="relative shrink-0 flex items-center justify-center leading-none">
          {avatar}
          {online && (
            <span className="absolute -bottom-px -right-px w-3 h-3 rounded-full bg-[#1f9d55] border-2 border-white" aria-label={tr("Online")} />
          )}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-1 mb-0.5">
            <div className="flex items-center gap-1.5 min-w-0">
              <p className={`text-[15px] font-semibold truncate ${isMuted ? 'text-[#5b606b]' : 'text-[#15171c]'}`}>{displayLabel}</p>
              {verified ? <GoldTick size={15} /> : null}
              {isMuted && <BellOff size={13} strokeWidth={1.9} className="text-[#5b606b] shrink-0" aria-label={tr("Muted")} />}
              {isPinned && <Pin size={12} strokeWidth={2} className="text-[#5b606b] shrink-0 rotate-45" aria-label={tr("Pinned")} />}
            </div>
            {timeLabel !== null && (
              <span className={`text-[12px] shrink-0 tabular-nums font-medium ${unreadCount && !isMuted ? 'text-[#15171c] font-semibold' : 'text-[#5b606b]'}`}>
                {timeLabel}
              </span>
            )}
          </div>
          {preview ? (
            <div className="flex items-center justify-between gap-2">
              <p className="flex items-center gap-1 min-w-0 text-[14px] text-[#475061]">
                {isDm && <RowLock />}
                {lastMine && <RowTicks status={lastMine.status} readReceipts={readReceipts} />}
                <span className="truncate">{preview}</span>
              </p>
              {unreadCount > 0 && !isMuted ? (
                <div className="icon-btn min-w-[20px] h-5 bg-[#15171c] rounded-full flex items-center justify-center px-1.5 shrink-0" aria-label={tr("{unreadCount} unread", { unreadCount })}>
                  <span className="text-[12px] font-bold text-white tabular-nums">
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </span>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
    </button>
  );
}
