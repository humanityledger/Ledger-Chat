'use client';
/**
 * Test-only: the sheets and panels that open over a conversation, with fixtures, so the design pass
 * of 069–075 compares the real components on screenshots. /chat?e2e=conversation&sheet=<name>, only
 * in builds with NEXT_PUBLIC_E2E_HARNESS=1. No network: no XMTP client is passed, so the safety
 * number shows its "not available" state.
 */
import React from 'react';
import { BurnTimerSheet } from '@/components/chat/BurnTimerSheet';
import { EncryptionInfoSheet } from '@/components/chat/EncryptionInfoSheet';
import { SavedMessagesModal } from '@/components/chat/SavedMessagesModal';
import { ScheduleMessageSheet } from '@/components/chat/ScheduleMessageSheet';
import { InChatSearch } from '@/components/chat/InChatSearch';
import { PrivateNotesView } from '@/components/chat/PrivateNotesView';
import { ContactInfoPanel } from '@/components/chat/ContactInfoPanel';
import { FIXTURE_MESSAGES, FIXTURE_PEER, HARNESS_ME } from './chatFixtures';

export const HARNESS_SHEETS = ['burn', 'safety', 'saved', 'schedule', 'search', 'notes', 'contact'] as const;
export type HarnessSheet = (typeof HARNESS_SHEETS)[number];

export function isHarnessSheet(v: string | null): v is HarnessSheet {
  return !!v && (HARNESS_SHEETS as readonly string[]).includes(v);
}

const noop = () => undefined;
const plain = FIXTURE_MESSAGES.filter(m => !m.content.startsWith('__') && !m.content.startsWith('['));

export function ChatSheetsHarness({ sheet }: { sheet: HarnessSheet }) {
  switch (sheet) {
    case 'burn':
      return <BurnTimerSheet isOpen currentTimer={86400} onSelect={noop} onClose={noop} />;
    case 'safety':
      return <EncryptionInfoSheet open onClose={noop} peerName={FIXTURE_PEER.displayLabel} myAddress={HARNESS_ME} peerAddress={FIXTURE_PEER.peerAddress} serverCount={0} />;
    case 'saved':
      return (
        <SavedMessagesModal
          isOpen
          onClose={noop}
          onRemove={noop}
          onJumpToMessage={noop}
          savedMessages={plain.slice(0, 3).map((m, i) => ({ id: m.id, content: m.content, savedAt: Date.now() - (i + 1) * 3_600_000 }))}
        />
      );
    case 'schedule':
      return <ScheduleMessageSheet isOpen onSchedule={noop} onClose={noop} />;
    case 'search':
      return <InChatSearch open messages={plain.map(m => ({ id: m.id, content: m.content, sentAt: Number(BigInt(m.sentAtNs) / BigInt(1_000_000)) }))} onClose={noop} onNavigate={noop} />;
    case 'notes':
      return <PrivateNotesView wallet={HARNESS_ME} onClose={noop} />;
    case 'contact':
      return (
        <ContactInfoPanel
          peerAddress={FIXTURE_PEER.peerAddress}
          peerName={FIXTURE_PEER.displayLabel}
          myAddress={HARNESS_ME}
          messages={FIXTURE_MESSAGES}
          onClose={noop}
          onVoiceCall={noop}
          onVideoCall={noop}
          onSearch={noop}
          onBlock={noop}
        />
      );
  }
}
