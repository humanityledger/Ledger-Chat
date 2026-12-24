/**
 * A call that started ringing while Ledger Chat was closed (15 Dec 2026).
 *
 * The caller rings for up to OFFER_FRESH_MS. The offer travels as an XMTP message
 * (`__CALL_OFFER__:<peerId>:<audio|video>`), and the live stream only delivers messages that arrive
 * after it opens: someone who opened Ledger Chat while being called saw nothing. The chat poll
 * (components/terminal/LedgerChatV2.tsx) now asks this module whether a DM's newest call signal is a
 * fresh offer from the other person, and if so it rings through the same function as the stream.
 *
 * Only the newest call signal counts: a hang-up, decline or answer after the offer (from either side,
 * or from our other device) means the call is over or taken.
 */
export interface CallSignalLike {
  id: string;
  content: string;
  sentAtMs: number;
  fromPeer: boolean;
}

/** How long a caller rings before giving up; an offer older than this never rings. */
export const OFFER_FRESH_MS = 45_000;
/** Clocks differ between devices: an offer stamped up to two minutes in the future is still fresh. */
export const CLOCK_SKEW_MS = 120_000;
/**
 * How long this device rings for an offer it hears about at once: as long as the caller calls. It was 35 s
 * against the caller's 45: for ten seconds someone was calling a phone that had gone quiet (24 Dec 2026).
 */
export const RING_MS = OFFER_FRESH_MS;
/** Shortest ring for an offer found late, so the screen does not flash and vanish. */
export const MIN_RING_MS = 5_000;

export function isFreshOffer(ageMs: number): boolean {
  return ageMs > -CLOCK_SKEW_MS && ageMs < OFFER_FRESH_MS;
}

/** The newest call signal in these messages, if it is a fresh offer from the other person. */
export function pendingCallOffer(messages: readonly CallSignalLike[], now: number): CallSignalLike | null {
  let latest: CallSignalLike | null = null;
  for (const m of messages) {
    if (typeof m?.content !== 'string' || !m.content.startsWith('__CALL_')) continue;
    if (!Number.isFinite(m.sentAtMs)) continue;
    if (!latest || m.sentAtMs >= latest.sentAtMs) latest = m;
  }
  if (!latest || !latest.fromPeer || !latest.content.startsWith('__CALL_OFFER__:')) return null;
  return isFreshOffer(now - latest.sentAtMs) ? latest : null;
}

/** How long to ring for an offer of this age: never past the caller's own ring. */
export function ringWindowMs(ageMs: number): number {
  const left = OFFER_FRESH_MS - Math.max(0, ageMs);
  return Math.max(MIN_RING_MS, Math.min(RING_MS, left));
}
