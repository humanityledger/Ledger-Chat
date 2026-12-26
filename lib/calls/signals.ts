/**
 * lib/calls/signals.ts — the one reader of call signals (L15, L27 of the 18 Dec 2026 prompt).
 *
 * Call signals travel as XMTP text. Until now each reader matched them its own way: the call log by
 * a regex on the end of the text, the ring guard and the chat by exact equality ('__CALL_DECLINE__').
 * Any suffix (a call id, a version) would have turned every video call into a voice call, left a
 * decline unable to stop the ring and a hang-up unable to end the call. Every reader now goes
 * through parseCallSignal, which understands three shapes:
 *
 *   legacy (what every client sends today)
 *     __CALL_OFFER__:<peerId>:<audio|video>      __CALL_ANSWER__:<peerId>
 *     __CALL_DECLINE__                           __CALL_HANGUP__
 *     __CALL_REACTION__:<emoji>
 *   with a call id at the end (S5 of the earlier prompt)
 *     __CALL_OFFER__:<peerId>:<kind>:<callId>    __CALL_ANSWER__:<peerId>:<callId>
 *     __CALL_DECLINE__:<callId>                  __CALL_HANGUP__:<callId>
 *   v2 (T2): call id and the sender's creation time, so a signal published late can be told apart
 *     __CALL_<TYPE>__:v2:<callId>:<createdAtMs>[:<peerId>[:<kind>]][:<seal>]
 *
 * Since 26 Dec 2026 offers, answers, declines and hang-ups are sent with the call id at the end: every
 * client reads that shape since 18 Dec (lib/calls/call-ids.ts says what it is for). An end signal carries
 * the id only when the offer of that call had one.
 *
 * An offer goes out as v2 when the call can be sealed: its last field says whose certificate to expect and
 * how to agree on the keys (lib/calls/seal). Clients read v2 offers since 18 Dec too and ignore what follows
 * the media word. The answer to such an offer is v2 as well.
 *
 * Pure: no React, no XMTP.
 */

export type CallSignalType = 'offer' | 'answer' | 'decline' | 'hangup' | 'reaction' | 'failed' | 'busy' | 'ringing';
export type CallMedia = 'audio' | 'video';

export interface ParsedCallSignal {
  type: CallSignalType;
  /** The PeerJS id the sender announced (offer, answer). */
  peerId?: string;
  /** Voice or video (offer). */
  kind?: CallMedia;
  /** The call this signal belongs to, when the sender named it. */
  callId?: string;
  /** When the sender created the signal, by its own clock (v2 only). */
  createdAtMs?: number;
  /** v2 offers and answers of a call that can be sealed: its last field, still written (lib/calls/seal/agreement.ts). */
  seal?: string;
  /** The emoji of a reaction. */
  emoji?: string;
  /** Which shape it came in. */
  version: 'legacy' | 'callid' | 'v2';
}

const TYPES: Record<string, CallSignalType> = {
  OFFER: 'offer',
  ANSWER: 'answer',
  DECLINE: 'decline',
  HANGUP: 'hangup',
  REACTION: 'reaction',
  FAILED: 'failed',
  BUSY: 'busy',
  RINGING: 'ringing',
};

const HEAD = /^__CALL_([A-Z]+)__(?::(.*))?$/s;
/** PeerJS ids this app derives or registers: letters, digits, '-' and '_' ("ledger0123456789-r2"). */
export const PEER_ID = /^[A-Za-z0-9_-]{1,64}$/;
/** Call ids: random, 8 to 64 url-safe characters. */
export const CALL_ID = /^[A-Za-z0-9_-]{8,64}$/;
const MEDIA = /^(audio|video)$/;
const SEAL = /^[A-Za-z0-9_-]{40,2400}$/;
/**
 * The creation time of the offers and answers we send: none. A reader takes the earlier of this time and the
 * network's, and this one comes from a phone whose clock may be minutes behind: its calls would arrive "old"
 * and not ring. The year 2100 leaves the network's time, as in the legacy shape.
 */
const NO_CLOCK_MS = 4_102_444_800_000;

/** True for any call signal (not the call-log lines the chat stores, '__CALL_LOG__…'). */
export function isCallSignalText(content: unknown): content is string {
  return typeof content === 'string' && content.startsWith('__CALL_') && !content.startsWith('__CALL_LOG__');
}

/**
 * The signal in `content`, or null when it is not a call signal or is malformed. A malformed offer
 * (an unknown media word, a peer id with characters PeerJS ids never have) is null: it must never
 * ring, and its peer id must never be dialled.
 */
export function parseCallSignal(content: unknown): ParsedCallSignal | null {
  if (!isCallSignalText(content)) return null;
  const m = HEAD.exec(content.trim());
  if (!m) return null;
  const type = TYPES[m[1]];
  if (!type) return null;
  const rest = m[2] === undefined ? [] : m[2].split(':');

  if (type === 'reaction') {
    const emoji = m[2] ?? '';
    return emoji ? { type, emoji, version: 'legacy' } : null;
  }

  // v2: __CALL_<TYPE>__:v2:<callId>:<createdAtMs>[:…]
  if (rest[0] === 'v2') {
    const [, callId, created, ...tail] = rest;
    const createdAtMs = Number(created);
    if (!callId || !CALL_ID.test(callId) || !Number.isFinite(createdAtMs) || createdAtMs <= 0) return null;
    const base: ParsedCallSignal = { type, callId, createdAtMs, version: 'v2' };
    if (type === 'offer') {
      const [peerId, kind, seal] = tail;
      if (!peerId || !PEER_ID.test(peerId) || !kind || !MEDIA.test(kind)) return null;
      return { ...base, peerId, kind: kind as CallMedia, ...(seal && SEAL.test(seal) ? { seal } : {}) };
    }
    if (type === 'answer') {
      const [peerId, seal] = tail;
      if (!peerId || !PEER_ID.test(peerId)) return null;
      return { ...base, peerId, ...(seal && SEAL.test(seal) ? { seal } : {}) };
    }
    return tail.length === 0 ? base : null;
  }

  if (type === 'offer') {
    const [peerId, kind, callId, ...extra] = rest;
    if (!peerId || !PEER_ID.test(peerId) || extra.length) return null;
    // A legacy offer without a media word was a voice call; any other word is refused.
    if (kind !== undefined && !MEDIA.test(kind)) return null;
    if (callId !== undefined && !CALL_ID.test(callId)) return null;
    return { type, peerId, kind: (kind as CallMedia | undefined) ?? 'audio', ...(callId ? { callId } : {}), version: callId ? 'callid' : 'legacy' };
  }
  if (type === 'answer') {
    const [peerId, callId, ...extra] = rest;
    if (!peerId || !PEER_ID.test(peerId) || extra.length) return null;
    if (callId !== undefined && !CALL_ID.test(callId)) return null;
    return { type, peerId, ...(callId ? { callId } : {}), version: callId ? 'callid' : 'legacy' };
  }
  // decline, hangup, failed, busy, ringing: nothing, or a call id.
  if (rest.length === 0) return { type, version: 'legacy' };
  if (rest.length === 1 && CALL_ID.test(rest[0])) return { type, callId: rest[0], version: 'callid' };
  return null;
}

// ── What we send ─────────────────────────────────────────────────────────────
const tail = (callId: string | undefined) => (callId && CALL_ID.test(callId) ? `:${callId}` : '');
export const callOfferText = (o: { peerId: string; kind: CallMedia; callId?: string; seal?: string }) =>
  (o.callId && o.seal ? `__CALL_OFFER__:v2:${o.callId}:${NO_CLOCK_MS}:${o.peerId}:${o.kind}:${o.seal}` : `__CALL_OFFER__:${o.peerId}:${o.kind}${tail(o.callId)}`);
export const callAnswerText = (o: { peerId: string; callId?: string; seal?: string }) =>
  (o.callId && o.seal ? `__CALL_ANSWER__:v2:${o.callId}:${NO_CLOCK_MS}:${o.peerId}:${o.seal}` : `__CALL_ANSWER__:${o.peerId}${tail(o.callId)}`);
export const callEndText = (type: 'hangup' | 'decline', callId?: string) => `__CALL_${type === 'hangup' ? 'HANGUP' : 'DECLINE'}__${tail(callId)}`;

/** Shorthands for the readers that only need the type. */
export const isDeclineSignal = (content: unknown) => parseCallSignal(content)?.type === 'decline';
export const isHangupSignal = (content: unknown) => parseCallSignal(content)?.type === 'hangup';
export const isEndSignal = (content: unknown) => {
  const t = parseCallSignal(content)?.type;
  return t === 'decline' || t === 'hangup' || t === 'failed' || t === 'busy';
};

/**
 * How old a signal is: by the sender's own creation time when it carries one (v2), else by the
 * network time of the message. A v2 signal published minutes late is old even if the network
 * stamped it just now (L18).
 */
export function signalAgeMs(sig: Pick<ParsedCallSignal, 'createdAtMs'> | null, networkSentAtMs: number, now: number): number {
  const at = sig?.createdAtMs && Number.isFinite(sig.createdAtMs) ? Math.min(sig.createdAtMs, networkSentAtMs || sig.createdAtMs) : networkSentAtMs;
  return now - at;
}

/**
 * L24: call signals are not chat messages for the send limiter. Answer, decline and hang-up are never
 * held back (a hang-up refused for "too many messages" left the other side in the call); offers and
 * reactions get their own buckets so a chatty conversation cannot block them, and they cannot flood.
 */
export function callSignalBucket(content: unknown): 'never' | 'offer' | 'reaction' | null {
  const s = parseCallSignal(content);
  if (!s) return null;
  if (s.type === 'offer') return 'offer';
  if (s.type === 'reaction') return 'reaction';
  return 'never';
}

export const CALL_OFFER_LIMIT = { max: 20, windowMs: 60_000 };
export const CALL_REACTION_LIMIT = { max: 120, windowMs: 60_000 };

/** Clock difference allowed between devices when matching a signal to the call in progress. */
export const SESSION_SKEW_MS = 120_000;

/**
 * L03 (and the age half of B34): whether an end signal can belong to the call in progress. With a
 * call id on both sides, only the same id does. Without one, a signal sent before this call began
 * (less the clock skew) belongs to an earlier call: a hang-up from the previous call, read from
 * history when the chat opens, used to end the new one.
 */
export function belongsToCurrentCall(
  signalSentAtMs: number,
  session: { startedAtMs: number | null; callId?: string | null },
  sig?: Pick<ParsedCallSignal, 'callId'> | null,
): boolean {
  if (session.startedAtMs === null || !Number.isFinite(signalSentAtMs)) return false;
  if (sig?.callId && session.callId) return sig.callId === session.callId;
  return signalSentAtMs >= session.startedAtMs - SESSION_SKEW_MS;
}

/** An end signal older than this never ends a call (the live stream used the same 10 minutes). */
export const CALL_END_SIGNAL_MAX_AGE_MS = 10 * 60_000;
/** How many of the newest chat messages are checked for call signals after each change. */
export const SIGNAL_SCAN_WINDOW = 20;
