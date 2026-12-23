/**
 * lib/calls/call-waiting.ts: design 175, "Call waiting" (wave 82, ficha docs/plan/fichas/175-llamada-en-espera.md).
 *
 * Before this wave a dial that arrived during a call was closed at once and logged as missed, with a
 * quiet notice (B18, noteBusyDial in LedgerChatV2). Now, while a call is live, one such dial waits for
 * as long as its caller rings (RING_MS) and the call screen shows who is calling with two choices:
 *
 *   «End and answer»  hang up the call in progress (logged as usual), then answer this one
 *   «Decline»         the caller hears that the call was declined; it is logged as declined
 *
 * Unanswered, it ends as before: missed, with the same notice. Holding the first call while you
 * answer the second (the board's first button) is not here: a call is between two people and the app
 * keeps one call at a time (one PeerJS media connection, one microphone stream).
 *
 * Pure: no React, no PeerJS. The chat passes the connection's metadata and PeerJS id.
 */
import { RING_MS } from './pending-offer';
import { fromCalledPeer, isAnswerDial, type CallState } from './ring-guard';
import { isResumeMeta } from './resume';

/** A waiting call rings no longer than its caller does. */
export const WAITING_RING_MS = RING_MS;

export interface WaitingCall {
  /** The caller's wallet address, lower case. */
  peer: string;
  kind: 'audio' | 'video';
  /** The PeerJS id the dial came from. */
  peerId: string;
  /** When the dial arrived, by this device's clock. */
  since: number;
}

const ADDRESS = /^0x[0-9a-f]{40}$/;

export interface WaitingInput {
  /** The connection's metadata, as the caller's app set it (untrusted). */
  meta: unknown;
  /** The PeerJS id the connection came from. */
  fromId: unknown;
  state: CallState;
  /** Who the call in progress is with. */
  callPeer: string | null | undefined;
  /** A call already waiting: only one waits at a time. */
  waiting: WaitingCall | null;
  /** The PeerJS id this app derives from an address (derivePeerId in the chat). */
  derive: (address: string) => string;
  blocked: (address: string) => boolean;
  /** The G8 shield: a stranger's call waits in Requests and never rings. */
  held: (address: string) => boolean;
  now: number;
}

/**
 * The call that may wait, or null when the dial is closed as before. Only during a live call, only a
 * fresh dial (not a shared screen, a resume or an answer dial: the chat routes those first), only
 * from a caller whose address matches the PeerJS id it came from, and never from someone blocked,
 * held by the shield, or the person already on the call.
 */
export function waitingCallFrom(input: WaitingInput): WaitingCall | null {
  if (input.state !== 'active' || input.waiting) return null;
  const meta = (input.meta && typeof input.meta === 'object' ? input.meta : {}) as Record<string, unknown>;
  if (meta.kind === 'screen' || isResumeMeta(meta) || isAnswerDial(meta)) return null;
  const peer = typeof meta.from === 'string' ? meta.from.trim().toLowerCase() : '';
  if (!ADDRESS.test(peer)) return null;
  const fromId = typeof input.fromId === 'string' ? input.fromId : '';
  const base = input.derive(peer);
  if (!base || !fromCalledPeer(fromId, base)) return null;
  if (peer === String(input.callPeer || '').toLowerCase()) return null;
  if (input.blocked(peer) || input.held(peer)) return null;
  return { peer, kind: meta.callType === 'video' ? 'video' : 'audio', peerId: fromId, since: input.now };
}

/** True once the caller has stopped ringing: the waiting call is then a missed call. */
export function waitingExpired(w: Pick<WaitingCall, 'since'>, now: number): boolean {
  return now - w.since >= WAITING_RING_MS;
}

/** True when an end signal (hang-up, decline, failed, busy) from `fromPeer` ends the waiting call. */
export function endsWaiting(w: WaitingCall | null, fromPeer: unknown): boolean {
  return !!w && typeof fromPeer === 'string' && fromPeer.trim().toLowerCase() === w.peer;
}
