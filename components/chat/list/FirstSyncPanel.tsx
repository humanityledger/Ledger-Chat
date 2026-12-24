'use client';

/**
 * Design 030 (24 Dec 2026): the desktop content column while a new installation brings the
 * person's chats to this device. ChatPickPane draws it instead of «Choose a chat» only while
 * lib/sync/first-sync.ts has something true to say; then «Choose a chat» comes back by itself.
 *
 * The board's structure: one title, the line on where things are decrypted, a card with the chats
 * and the earlier messages, a note and «New chat» (you can start writing meanwhile). A state is an
 * icon and a word (LdStatus); nothing moves, spins or depends on hover. Left out of the board,
 * because nothing measures it: «18 of 26 chats» with its bar, «About 40 s», communities and files.
 */
import React, { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { LedgerChatLogo } from '@/components/shared/LedgerChatLogo';
import { LdCard, LdNote, LdRow, LdStatus } from '@/components/ledger-ds';
import { useT } from '@/lib/i18n/client';
import { getDeviceSetup, onDeviceSetup, type DeviceSetup } from '@/lib/sync/device-setup';
import { FIRST_SYNC_BODY, firstSyncEndsIn, firstSyncView, type FirstSyncView } from '@/lib/sync/first-sync';

/** The panel to show now, following the device-setup state (or a fixed one, for the harness). */
export function useFirstSync(fixed?: DeviceSetup): FirstSyncView | null {
  const [setup, setSetup] = useState<DeviceSetup>(() => fixed ?? getDeviceSetup());
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (fixed) return;
    return onDeviceSetup((s) => { setSetup(s); setNow(Date.now()); });
  }, [fixed]);
  // A «ready» panel goes away on time, as the chat list's strip does.
  useEffect(() => {
    if (fixed) return;
    const left = firstSyncEndsIn(setup, now);
    if (left === null) return;
    const t = setTimeout(() => setNow(Date.now()), left);
    return () => clearTimeout(t);
  }, [fixed, setup, now]);
  return firstSyncView(fixed ?? setup, fixed ? (fixed.at || 0) : now);
}

export function FirstSyncPanel({ view, onNewChat }: { view: FirstSyncView; onNewChat: () => void }) {
  const tr = useT();
  return (
    <div className="w-full max-w-[480px] flex flex-col gap-4" data-testid="first-sync" data-phase={view.phase}>
      <div className="flex flex-col items-center text-center">
        <LedgerChatLogo variant="mark" size={56} />
        <h1 className="ld-title !mt-4">{tr(view.title)}</h1>
        <p className="ld-meta !mt-1.5">{tr(FIRST_SYNC_BODY)}</p>
      </div>
      <LdCard>
        <LdRow
          title={tr("Chats")}
          subtitle={view.total !== null ? tr("{total} on your contact list", { total: view.total }) : undefined}
          trailing={<LdStatus kind={view.chatsStatus}>{tr(view.chatsWord)}</LdStatus>}
        />
        <LdRow title={tr("Earlier messages")} subtitle={tr(view.earlier)} />
      </LdCard>
      <LdNote icon={view.phase === 'partial' ? 'clock' : 'check'}>{tr(view.note)}</LdNote>
      <div className="flex justify-center">
        <button type="button" onClick={onNewChat} className="ld-btn ld-btn--secondary">
          <Plus size={16} strokeWidth={2} aria-hidden="true" />
          {tr("New chat")}
        </button>
      </div>
    </div>
  );
}

export default FirstSyncPanel;
