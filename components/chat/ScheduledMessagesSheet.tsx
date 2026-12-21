"use client";
/**
 * Scheduled messages in this chat (design 089): every one, with when it goes and Cancel. The composer
 * shows the first three; this sheet shows all of them. They are sent from this device at that time
 * (lib/chat/scheduled.ts), which is what the note says.
 */
import React from 'react';
import { CalendarClock } from 'lucide-react';
import { Sheet } from './ui/kit';
import { LdNote } from '@/components/ledger-ds';
import { whenLabel } from './ScheduleMessageSheet';
import type { ScheduledMessage } from '@/lib/chat/scheduled';
import { useT } from '@/lib/i18n/client';

export function ScheduledMessagesSheet({ open, items, preview, onCancel, onClose }: {
  open: boolean;
  items: ScheduledMessage[];
  preview: (content: string) => string;
  onCancel: (id: string) => void;
  onClose: () => void;
}) {
  const t = useT();
  const sorted = [...items].sort((a, b) => a.sendAt - b.sendAt);
  const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
  return (
    <Sheet open={open} onClose={onClose} title={t("Scheduled messages")} subtitle={t("In this chat")}>
      <div className="px-5 pb-5 flex flex-col gap-3" data-testid="scheduled-list">
        {sorted.length === 0 ? (
          <p className="ld-meta text-center py-8">{t("Nothing scheduled in this chat.")}</p>
        ) : (
          <ul className="ld-card [&>li+li]:border-t [&>li+li]:border-[#eceef2]">
            {sorted.map(m => (
              <li key={m.id} className="flex items-center gap-3 px-4 py-3">
                <span className="ld-row__icon w-10 h-10 rounded-xl shrink-0" aria-hidden="true"><CalendarClock size={18} strokeWidth={1.9} /></span>
                <span className="flex-1 min-w-0">
                  <span className="block text-[15px] font-semibold text-[#15171c]">{cap(whenLabel(m.sendAt, t))}</span>
                  <span className="block text-[13px] text-[#475061] line-clamp-2 break-words">{preview(m.content)}</span>
                </span>
                <button type="button" onClick={() => onCancel(m.id)} className="shrink-0 h-11 px-3.5 rounded-xl lg-card text-[14px] font-semibold text-[#c0362c] hover:bg-[#fdf3f2]" aria-label={t("Cancel the message for {when}", { when: whenLabel(m.sendAt, t) })}>
                  {t("Cancel")}
                </button>
              </li>
            ))}
          </ul>
        )}
        <LdNote icon="clock">{t("They are sent from this device at that time, not from a server. If Ledger Chat is closed then, they go the next time you open it.")}</LdNote>
      </div>
    </Sheet>
  );
}
