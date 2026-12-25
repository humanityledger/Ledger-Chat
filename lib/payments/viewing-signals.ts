/**
 * lib/payments/viewing-signals.ts: the names of the two hidden messages of G7 v3 and the one line the chat needs.
 * Nothing else is here, so the chat screen can import it without loading the Aztec code (viewing-talk.ts does the work).
 */
import { IVSK_POP_ENABLED } from '@/lib/aztec/ivsk-challenge';

/** Every client hides and skips what starts with __SIGNAL_, also the versions from before this one. */
export const ASK_SIGNAL = '__SIGNAL_G7_ASK_V1__';
export const ANSWER_SIGNAL = '__SIGNAL_G7_ANSWER_V1__';
/** A payment is waiting for this person's device: ask it now (ZkMoneyModal → useViewingTalk). */
export const VIEWING_WANTED_EVENT = 'hl:g7-viewing-wanted';

const ANNOUNCEMENT = '{"type":"hl.aztec_address"';

/** A message arrived: `from` is the inbox that wrote it. Off, or about something else: nothing, and nothing is loaded. */
export function hearViewing(client: unknown, from: string, content: unknown): void {
  if (!IVSK_POP_ENABLED() || typeof content !== 'string') return;
  if (!content.startsWith(ASK_SIGNAL) && !content.startsWith(ANSWER_SIGNAL) && !content.startsWith(ANNOUNCEMENT)) return;
  void import('./viewing-talk').then((m) => m.heard(client, from, content)).catch(() => {});
}
