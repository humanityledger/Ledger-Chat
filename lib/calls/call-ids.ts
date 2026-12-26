/**
 * lib/calls/call-ids.ts: which call a message belongs to. 26 Dec 2026. Pure.
 *
 * A call is rung and hung up twice: straight between the devices, at once, and by a message of the chat,
 * which arrives a moment later. When the two people were quicker than the message, it reached the next call:
 *   - someone declined, and the phone rang again when the message with the offer arrived;
 *   - someone hung up, was called back at once, and the message with the first hang-up ended the second call.
 * Both seen in the lab with the published app (scripts/ui/calls-two-person.mjs).
 *
 * Now each call has a name of its own (an id) in its offer, its answer and its end, which every client reads
 * since 18 Dec 2026. For someone whose app does not send it yet each message is counted instead: a hang-up
 * already heard directly is owed one message, and so is a call that rang directly and ended before its offer
 * came. Counted, not timed: the clocks of two phones and of the network differ by more than people wait.
 */
import type { ParsedCallSignal } from './signals';

/** 16 random bytes, 22 letters. */
export function newCallId(): string {
  const b = crypto.getRandomValues(new Uint8Array(16));
  return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** How long the message of something already heard directly is waited for, and how many ended calls are remembered. */
const OWED_MS = 20_000;
const KEPT = 50;

export class EndedCalls {
  private ids = new Set<string>();
  private owedEnd = new Map<string, number>();
  private owedOffer = new Map<string, number>();
  /** Messages already recognised as the end of an earlier call: both readers of the chat ask. */
  private past = new Set<string>();

  /**
   * A call is over on this device. `directly`: the other device said so itself, and its message is still to come.
   * `offerOwed`: it rang straight from the other device and the message with its offer has not come either.
   */
  ended(o: { peer: string | null; callId: string; directly: boolean; offerOwed?: boolean; now: number }): void {
    if (o.callId) keep(this.ids, o.callId);
    if (!o.peer) return;
    const peer = o.peer.toLowerCase();
    if (o.directly) this.owedEnd.set(peer, o.now + OWED_MS);
    if (o.offerOwed) this.owedOffer.set(peer, o.now + OWED_MS); else this.owedOffer.delete(peer);
  }

  /** The end signal of an earlier call, not of the one in progress. `callIds`: its names, '' for none (two when both called at once). */
  isOfEarlierCall(o: { sig: Pick<ParsedCallSignal, 'callId'> | null; messageId: string; peer: string; callIds: string[]; now: number }): boolean {
    const peer = o.peer.toLowerCase();
    if (o.sig?.callId) {
      if (o.callIds.includes(o.sig.callId)) return false; // the one in progress, whatever was thought of it before
      if (this.ids.has(o.sig.callId)) { this.owedEnd.delete(peer); return true; }
      return o.callIds.some(Boolean);
    }
    if (this.past.has(o.messageId)) return true;
    if (!take(this.owedEnd, peer, o.now)) return false;
    keep(this.past, o.messageId);
    return true;
  }

  /** A call of this name was here, and it is over. */
  isOver(callId: string | undefined): boolean { return !!callId && this.ids.has(callId); }

  /** An offer of a call that is already over here: it does not ring. */
  offerIsOver(o: { peer: string; callId?: string; now: number }): boolean {
    if (o.callId) return this.ids.has(o.callId);
    return take(this.owedOffer, o.peer.toLowerCase(), o.now);
  }
}

function keep(set: Set<string>, value: string): void { set.add(value); if (set.size > KEPT) set.delete(set.values().next().value!); }
/** True once: what was owed has come. */
function take(owed: Map<string, number>, peer: string, now: number): boolean {
  const until = owed.get(peer);
  if (until === undefined) return false;
  owed.delete(peer);
  return now <= until;
}

/**
 * Another call of the person who is ringing: does it take the place of the one on the screen? Straight from their
 * device, yes: their page was loaded again, or they cancelled and called once more. A message only if it is later
 * than the offer of the call that rings; before that offer has come nobody knows which was first, and the direct
 * ring is right.
 */
export function newerCallRings(o: { ringingId: string; ringingOfferAt: number; id: string; sentAt: number | null }): boolean {
  if (!o.id || !o.ringingId || o.id === o.ringingId) return false;
  return o.sentAt === null || (o.ringingOfferAt > 0 && o.sentAt > o.ringingOfferAt);
}
