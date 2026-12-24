/**
 * lib/sync/first-sync.ts — what the desktop content column says while a new installation brings
 * the person's chats to this device (design 030, 24 Dec 2026). Pure: it reads the in-memory state
 * of lib/sync/device-setup.ts, which hooks/useOwnDevicesCoverage.ts sets around bootstrapNewDevice.
 *
 * Every line comes from that state, and only from it:
 *   - phase: opening (the run is going), ready (it finished, shown for READY_VISIBLE_MS, like the
 *     chat list's strip) or partial (some chats could not be opened; it is tried again);
 *   - total: the chat partners on the person's server contact list (`/api/chat/contacts`);
 *   - history: whether native history sync runs, so earlier messages can arrive here.
 * Not here, because nothing measures them: chat-by-chat progress, a time estimate, communities and
 * files. Nothing claims that older messages are copied: with SDK 5.2 they stay on the other devices.
 */
import { READY_VISIBLE_MS, type DeviceSetup } from '@/lib/sync/device-setup';

export type FirstSyncPhase = 'opening' | 'ready' | 'partial';
export type FirstSyncStatus = 'ok' | 'warn' | 'muted';

export interface FirstSyncView {
  phase: FirstSyncPhase;
  title: string;
  /** The chat partners on the contact list, or null when the state has none to say. */
  total: number | null;
  chatsStatus: FirstSyncStatus;
  chatsWord: string;
  earlier: string;
  note: string;
}

export const FIRST_SYNC_BODY = 'Everything is decrypted here, on this device. You can start writing: the rest keeps arriving.';

const TITLE: Record<FirstSyncPhase, string> = {
  opening: 'Preparing your chats on this device',
  ready: 'Your chats are on this device',
  partial: 'Some chats are not on this device yet',
};
const WORD: Record<FirstSyncPhase, [FirstSyncStatus, string]> = {
  opening: ['muted', 'Opening'],
  ready: ['ok', 'Ready here'],
  partial: ['warn', 'Not all yet'],
};

/** The panel to draw, or null when the content column shows «Choose a chat» as usual. */
export function firstSyncView(s: DeviceSetup, now: number): FirstSyncView | null {
  const phase = s.phase;
  if (phase !== 'opening' && phase !== 'ready' && phase !== 'partial') return null;
  if (phase === 'ready' && now - s.at >= READY_VISIBLE_MS) return null;
  const [chatsStatus, chatsWord] = WORD[phase];
  const total = Number.isInteger(s.total) && s.total > 0 ? s.total : null;
  return {
    phase,
    title: TITLE[phase],
    total,
    chatsStatus,
    chatsWord,
    earlier: s.history
      ? 'They arrive when another of your devices is open.'
      : 'They stay on your other devices. New ones arrive here.',
    note: phase === 'partial'
      ? 'They are tried again about every minute; keeping another of your devices open helps.'
      : 'Your other devices were asked to add this one to your chats.',
  };
}

/** Milliseconds until a «ready» panel goes away (to re-render on time), or null if it stays. */
export function firstSyncEndsIn(s: DeviceSetup, now: number): number | null {
  if (s.phase !== 'ready') return null;
  const left = READY_VISIBLE_MS - (now - s.at);
  return left > 0 ? left : null;
}
