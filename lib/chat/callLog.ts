/**
 * lib/chat/callLog.ts
 *
 * Turns the call signals already sent through a conversation into call-log
 * entries, the "Missed voice call" / "Outgoing video call · 2:31" lines both
 * people see in the chat.
 *
 * No new messages are needed: __CALL_OFFER__, __CALL_ANSWER__, __CALL_HANGUP__
 * and __CALL_DECLINE__ already travel over the same end-to-end encrypted XMTP
 * conversation, so both sides (and every device of each side) hold the same
 * signals and derive the same log, including for calls made before this
 * existed. The chat used to drop those signals and show nothing.
 *
 * Pure and deterministic given `now`, so it is unit-tested.
 */

import { parseCallSignal } from '@/lib/calls/signals';

export type CallKind = 'audio' | 'video';
export type CallStatus = 'ringing' | 'ongoing' | 'answered' | 'missed' | 'declined' | 'cancelled';

/** A caller who hangs up before this, unanswered, cancelled the call; the caller's own no-answer timer fires at 45 s. */
export const CANCEL_BEFORE_MS = 40_000;
/** Two offers this close, one from each person, are the two of them calling at once. */
export const CROSSED_MS = 3_000;

export interface CallSignal {
  id: string;
  content: string;
  /** Milliseconds since epoch. */
  sentAtMs: number;
  /** True when sent by this account (from any of its devices). */
  fromMe: boolean;
  senderInboxId?: string;
}

export interface CallEntry {
  /** Stable id: the offer's message id, so updates replace the same bubble. */
  id: string;
  callerIsMe: boolean;
  callerInboxId?: string;
  kind: CallKind;
  status: CallStatus;
  startedAtMs: number;
  answeredAtMs?: number;
  endedAtMs?: number;
  durationSec?: number;
}

export const CALL_LOG_PREFIX = '__CALL_LOG__';
/** An unanswered offer older than this counts as missed (callers give up at 45 s). */
export const RING_TIMEOUT_MS = 60_000;
/** An answered call with no hang-up older than this is treated as finished. */
const ONGOING_LIMIT_MS = 4 * 60 * 60 * 1000;

export function isCallSignal(content: unknown): content is string {
  return typeof content === 'string' && content.startsWith('__CALL_') && !content.startsWith(CALL_LOG_PREFIX);
}

/** The media of an offer, whatever its shape (lib/calls/signals.ts; L15). */
function kindOf(offer: string): CallKind {
  return parseCallSignal(offer)?.kind === 'video' ? 'video' : 'audio';
}

/**
 * Build the call log from a conversation's signals. Signals may come in any
 * order and may repeat (stream + history); they are sorted and de-duplicated.
 */
export function deriveCallLog(signals: CallSignal[], now = Date.now()): CallEntry[] {
  const seen = new Set<string>();
  const sorted = signals
    .filter(s => isCallSignal(s.content) && !seen.has(s.id) && (seen.add(s.id), true))
    .sort((a, b) => a.sentAtMs - b.sentAtMs || a.id.localeCompare(b.id));

  const entries: CallEntry[] = [];
  let open: CallEntry | null = null;
  let crossed = false;

  const close = (e: CallEntry) => {
    if (e.status === 'ringing' || e.status === 'ongoing') {
      // Re-judge with the clock: a session that never got its end signal.
      if (e.answeredAtMs != null) {
        e.status = now - e.answeredAtMs < ONGOING_LIMIT_MS ? 'ongoing' : 'answered';
      } else {
        e.status = now - e.startedAtMs < RING_TIMEOUT_MS ? 'ringing' : 'missed';
      }
    }
    entries.push(e);
  };

  const supersede = (e: CallEntry, at: number) => {
    if (e.status === 'ringing' || e.status === 'ongoing') {
      e.status = e.answeredAtMs != null ? 'answered' : 'missed';
      e.endedAtMs = at;
    }
    entries.push(e);
  };

  for (const s of sorted) {
    const c = s.content;
    // One reader for every shape of signal (L15): a call id or a version at the end changes nothing.
    const t = parseCallSignal(c)?.type;
    if (t === 'offer') {
      // Both called at the same moment: one call, not a missed one and another (26 Dec 2026).
      if (open && open.status === 'ringing' && open.callerIsMe !== s.fromMe && s.sentAtMs - open.startedAtMs < CROSSED_MS && !crossed) { crossed = true; continue; }
      crossed = false;
      // L14: a new offer means the previous call is over, even if its end signal never arrived.
      // Left to close() it stayed "Call in progress" for four hours, next to the new call.
      if (open) supersede(open, s.sentAtMs);
      open = {
        id: s.id,
        callerIsMe: s.fromMe,
        callerInboxId: s.senderInboxId,
        kind: kindOf(c),
        status: 'ringing',
        startedAtMs: s.sentAtMs,
      };
      continue;
    }
    if (!open) continue; // a signal with no call to belong to

    if (t === 'answer') {
      // Only the callee answers; the first answer wins (another device may answer too).
      if ((crossed || s.fromMe !== open.callerIsMe) && open.answeredAtMs == null && open.status === 'ringing') {
        open.answeredAtMs = s.sentAtMs;
        open.status = 'ongoing';
      }
    } else if (t === 'decline') {
      if (open.answeredAtMs == null) {
        open.status = 'declined';
        open.endedAtMs = s.sentAtMs;
        entries.push(open);
        open = null;
      }
    } else if (t === 'hangup' || t === 'failed' || t === 'busy') {
      open.endedAtMs = s.sentAtMs;
      if (open.answeredAtMs != null) {
        open.status = 'answered';
        open.durationSec = Math.max(0, Math.round((s.sentAtMs - open.answeredAtMs) / 1000));
      } else if (open.callerIsMe && s.fromMe && s.sentAtMs - open.startedAtMs < CANCEL_BEFORE_MS) {
        // B15 (18 Dec 2026): you hung up before they could answer. It used to read "no answer". On
        // their side it stays a missed call.
        open.status = 'cancelled';
      } else {
        open.status = 'missed';
      }
      entries.push(open);
      open = null;
    }
  }
  if (open) close(open);
  return entries;
}

export function encodeCallEntry(e: CallEntry): string {
  return CALL_LOG_PREFIX + JSON.stringify(e);
}

export function decodeCallEntry(content: unknown): CallEntry | null {
  if (typeof content !== 'string' || !content.startsWith(CALL_LOG_PREFIX)) return null;
  try {
    const e = JSON.parse(content.slice(CALL_LOG_PREFIX.length));
    return e && typeof e.id === 'string' ? (e as CallEntry) : null;
  } catch {
    return null;
  }
}

export function formatDuration(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
}

/**
 * Design 177 ("Call ended: summary"): what can be said about a finished call from the log alone.
 * Only an answered call with its hang-up has a length; one still ringing or in progress, one nobody
 * answered, and one whose end never arrived get no summary (null). Nothing else is kept after a call:
 * no route, quality or data figures, so the summary does not show them.
 */
export interface CallSummary {
  kind: CallKind;
  callerIsMe: boolean;
  /** When the other person answered (the call's start for both). */
  startedAtMs: number;
  endedAtMs: number;
  durationSec: number;
}

export function callSummaryOf(e: CallEntry | null | undefined): CallSummary | null {
  if (!e || e.status !== 'answered') return null;
  const sec = e.durationSec;
  if (typeof sec !== 'number' || !Number.isFinite(sec) || sec < 0) return null;
  const startedAtMs = e.answeredAtMs ?? e.startedAtMs;
  return {
    kind: e.kind,
    callerIsMe: e.callerIsMe,
    startedAtMs,
    endedAtMs: e.endedAtMs ?? startedAtMs + Math.round(sec) * 1000,
    durationSec: Math.round(sec),
  };
}

/** The line shown in the chat and in the conversation list. */
export function callEntryLabel(e: CallEntry): string {
  const what = e.kind === 'video' ? 'video call' : 'voice call';
  switch (e.status) {
    case 'ringing': return e.callerIsMe ? 'Calling…' : `Incoming ${what}…`;
    case 'ongoing': return 'Call in progress';
    case 'declined': return e.callerIsMe ? `${capital(what)} declined` : `Declined ${what}`;
    case 'missed': return e.callerIsMe ? `${capital(what)}, no answer` : `Missed ${what}`;
    case 'cancelled': return e.callerIsMe ? `Cancelled ${what}` : `Missed ${what}`;
    case 'answered': return `${e.callerIsMe ? 'Outgoing' : 'Incoming'} ${what}`;
  }
}

function capital(s: string) { return s.charAt(0).toUpperCase() + s.slice(1); }

/** Every line callEntryLabel can give, so each has a translation (test/unit/chat/call-preview.test.ts). */
export const CALL_ENTRY_LABELS = [
  'Calling…', 'Call in progress',
  'Incoming video call…', 'Incoming voice call…',
  'Video call declined', 'Voice call declined', 'Declined video call', 'Declined voice call',
  'Video call, no answer', 'Voice call, no answer', 'Missed video call', 'Missed voice call',
  'Outgoing video call', 'Outgoing voice call', 'Incoming video call', 'Incoming voice call',
  'Cancelled video call', 'Cancelled voice call',
] as const;

/** The newest call of a conversation, or null (17 Dec 2026: the chat list line for a call). */
export function latestCall(signals: CallSignal[], now = Date.now()): CallEntry | null {
  const log = deriveCallLog(signals, now);
  return log.length ? log[log.length - 1] : null;
}

/**
 * A stored call line judged again with the clock: one still "ringing" after the ring is over is
 * missed, one "in progress" past the limit is finished. The chat list keeps the line it stored, and
 * without this it said "Incoming call" for hours after the call (17 Dec 2026).
 */
export function callEntryAt(e: CallEntry, now = Date.now()): CallEntry {
  if (e.status === 'ringing' && now - e.startedAtMs >= RING_TIMEOUT_MS) return { ...e, status: 'missed' };
  if (e.status === 'ongoing' && now - (e.answeredAtMs ?? e.startedAtMs) >= ONGOING_LIMIT_MS) return { ...e, status: 'answered' };
  return e;
}

/** Chat messages for a conversation's call log, ready to merge by id. */
export function callLogMessages(
  entries: CallEntry[],
  opts: { conversationId: string; selfInboxId: string; peerInboxId?: string },
) {
  return entries.map(e => ({
    id: `call-${e.id}`,
    senderInboxId: e.callerIsMe ? opts.selfInboxId : (e.callerInboxId || opts.peerInboxId || 'peer'),
    content: encodeCallEntry(e),
    sentAtNs: e.startedAtMs, // milliseconds, like every message in the chat
    conversationId: opts.conversationId,
    isCallLog: true,
  }));
}
