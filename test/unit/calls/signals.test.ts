/**
 * L02, L03, L15, L23, L24, L27 (prompt "100 errores nuevos", 18 Dec 2026): one reader of call signals.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import {
  SESSION_SKEW_MS,
  belongsToCurrentCall,
  callSignalBucket,
  isCallSignalText,
  isEndSignal,
  parseCallSignal,
  signalAgeMs,
} from '@/lib/calls/signals';
import { deriveCallLog } from '@/lib/chat/callLog';
import { stopsRingHere } from '@/lib/calls/ring-guard';

describe('parseCallSignal reads every shape the same way (L15)', () => {
  const rows: Array<[string, Record<string, unknown> | null]> = [
    ['__CALL_OFFER__:ledger0123456789:video', { type: 'offer', peerId: 'ledger0123456789', kind: 'video', version: 'legacy' }],
    ['__CALL_OFFER__:ledger0123456789-r2:audio', { type: 'offer', peerId: 'ledger0123456789-r2', kind: 'audio' }],
    ['__CALL_OFFER__:ledger0123456789', { type: 'offer', kind: 'audio' }],
    ['__CALL_OFFER__:ledger0123456789:video:call_abcdef12', { type: 'offer', kind: 'video', callId: 'call_abcdef12', version: 'callid' }],
    ['__CALL_OFFER__:v2:call_abcdef12:1800000000000:ledger0123456789:video', { type: 'offer', kind: 'video', callId: 'call_abcdef12', createdAtMs: 1800000000000, version: 'v2' }],
    ['__CALL_ANSWER__:ledger0123456789', { type: 'answer', peerId: 'ledger0123456789' }],
    ['__CALL_ANSWER__:ledger0123456789:call_abcdef12', { type: 'answer', callId: 'call_abcdef12' }],
    ['__CALL_DECLINE__', { type: 'decline', version: 'legacy' }],
    ['__CALL_DECLINE__:call_abcdef12', { type: 'decline', callId: 'call_abcdef12' }],
    ['__CALL_HANGUP__', { type: 'hangup' }],
    ['__CALL_HANGUP__:v2:call_abcdef12:1800000000000', { type: 'hangup', callId: 'call_abcdef12', createdAtMs: 1800000000000 }],
    ['__CALL_REACTION__:👍', { type: 'reaction', emoji: '👍' }],
    // Malformed: never rings, never dialled (L27).
    ['__CALL_OFFER__:ledger0123456789:foo', null],
    ['__CALL_OFFER__:bad id!:video', null],
    ['__CALL_OFFER__:', null],
    ['__CALL_OFFER__:v2:short:1:ledger0123456789:video', null],
    ['__CALL_HANGUP__:has spaces', null],
    ['__CALL_SOMETHING__', null],
    ['__CALL_LOG__{"id":"x"}', null],
    ['hello', null],
  ];
  for (const [text, want] of rows) {
    it(text, () => {
      const got = parseCallSignal(text);
      if (want === null) expect(got).toBeNull();
      else expect(got).toMatchObject(want);
    });
  }

  it('the call log keeps the media of an offer with a call id at the end', () => {
    const T = 1_800_000_000_000;
    const [e] = deriveCallLog([
      { id: 'o', content: '__CALL_OFFER__:ledger0123456789:video:call_abcdef12', sentAtMs: T, fromMe: true },
      { id: 'a', content: '__CALL_ANSWER__:ledger9876543210:call_abcdef12', sentAtMs: T + 3000, fromMe: false },
      { id: 'h', content: '__CALL_HANGUP__:call_abcdef12', sentAtMs: T + 63000, fromMe: false },
    ], T + 100_000);
    expect(e).toMatchObject({ kind: 'video', status: 'answered', durationSec: 60 });
  });

  it('a new offer closes the call before it, even without its end signal (L14)', () => {
    const T = 1_800_000_000_000;
    const log = deriveCallLog([
      { id: 'o1', content: '__CALL_OFFER__:ledger0123456789:audio', sentAtMs: T, fromMe: true },
      { id: 'a1', content: '__CALL_ANSWER__:ledger9876543210', sentAtMs: T + 2000, fromMe: false },
      // No hang-up ever arrived for the first call.
      { id: 'o2', content: '__CALL_OFFER__:ledger0123456789:video', sentAtMs: T + 600_000, fromMe: true },
      { id: 'o3', content: '__CALL_OFFER__:ledger0123456789:audio', sentAtMs: T + 900_000, fromMe: true },
    ], T + 905_000);
    expect(log).toHaveLength(3);
    expect(log[0]).toMatchObject({ id: 'o1', status: 'answered', endedAtMs: T + 600_000 });
    expect(log[1]).toMatchObject({ id: 'o2', status: 'missed', endedAtMs: T + 900_000 });
    expect(log[2]).toMatchObject({ id: 'o3', status: 'ringing' });
    expect(log.filter((e) => e.status === 'ongoing')).toHaveLength(0);
  });

  it('a decline with a call id still stops the ring on our other device', () => {
    expect(stopsRingHere({ signal: '__CALL_DECLINE__:call_abcdef12', signalAgeMs: 1000, state: 'ringing', signalPeer: '0xabc', ringingPeer: '0xabc', openPeer: null })).toBe(true);
  });

  it('end signals: decline, hang-up, failed and busy', () => {
    for (const s of ['__CALL_DECLINE__', '__CALL_HANGUP__', '__CALL_FAILED__', '__CALL_BUSY__:call_abcdef12']) expect(isEndSignal(s)).toBe(true);
    for (const s of ['__CALL_OFFER__:ledger0123456789:audio', '__CALL_ANSWER__:x', '__CALL_REACTION__:👍']) expect(isEndSignal(s)).toBe(false);
  });

  it('only real signals count as call signals', () => {
    expect(isCallSignalText('__CALL_HANGUP__')).toBe(true);
    expect(isCallSignalText('__CALL_LOG__{}')).toBe(false);
    expect(isCallSignalText('a __CALL_HANGUP__')).toBe(false);
  });
});

describe('which call a signal belongs to (L03)', () => {
  const started = 1_800_000_000_000;
  it('no call in progress: nothing belongs to it', () => {
    expect(belongsToCurrentCall(started, { startedAtMs: null })).toBe(false);
  });
  it('a hang-up sent before this call began (less the skew) is from an earlier call', () => {
    expect(belongsToCurrentCall(started - 60 * 60_000, { startedAtMs: started })).toBe(false);
    expect(belongsToCurrentCall(started - SESSION_SKEW_MS - 1, { startedAtMs: started })).toBe(false);
  });
  it('a hang-up sent during this call, or within the skew, is of this call', () => {
    expect(belongsToCurrentCall(started + 30_000, { startedAtMs: started })).toBe(true);
    expect(belongsToCurrentCall(started - SESSION_SKEW_MS + 1, { startedAtMs: started })).toBe(true);
  });
  it('with call ids on both sides, only the same id', () => {
    expect(belongsToCurrentCall(started + 1, { startedAtMs: started, callId: 'call_aaaaaaaa' }, { callId: 'call_bbbbbbbb' })).toBe(false);
    expect(belongsToCurrentCall(started - 10 * 60_000, { startedAtMs: started, callId: 'call_aaaaaaaa' }, { callId: 'call_aaaaaaaa' })).toBe(true);
  });
  it('a v2 signal published late is old by its own creation time (L18)', () => {
    expect(signalAgeMs({ createdAtMs: 1000 }, 301_000, 302_000)).toBe(301_000);
    expect(signalAgeMs(null, 301_000, 302_000)).toBe(1_000);
  });
});

describe('the send limiter (L24)', () => {
  it('answer, decline and hang-up are never held back; offers and reactions have their own buckets', () => {
    expect(callSignalBucket('__CALL_HANGUP__')).toBe('never');
    expect(callSignalBucket('__CALL_DECLINE__')).toBe('never');
    expect(callSignalBucket('__CALL_ANSWER__:ledger0123456789')).toBe('never');
    expect(callSignalBucket('__CALL_OFFER__:ledger0123456789:audio')).toBe('offer');
    expect(callSignalBucket('__CALL_REACTION__:👍')).toBe('reaction');
    expect(callSignalBucket('hello')).toBeNull();
  });
});

describe('the chat wiring', () => {
  const chat = fs.readFileSync('components/terminal/LedgerChatV2.tsx', 'utf8');
  it('a call signal without a recipient is not sent (L23)', () => {
    expect(chat).toMatch(/if \(isCallSig && !opts\.to\) \{/);
  });
  it('call signals skip the chat limiter (L24)', () => {
    expect(chat).toMatch(/\} else if \(!isCallSig && !checkRateLimit\(address \|\| 'anon', 60, 60000\)\) \{/);
  });
  it('the history effect reads every new signal and checks which call it belongs to (L02, L03)', () => {
    expect(chat).toMatch(/for \(let i = Math\.max\(0, messages\.length - SIGNAL_SCAN_WINDOW\); i < messages\.length; i\+\+\)/);
    expect(chat).not.toMatch(/const lastMsg = messages\[messages\.length - 1\];\n\s+if \(!lastMsg\?\.content/);
    // After rebasing on main (B34): one rule with the live stream, main's signalBelongsToCall.
    expect(chat).toMatch(/const ofThisCall = signalBelongsToCall\(sentAtMs, callBeganAtRef\.current, isCallerRef\.current \? SIGNAL_SKEW_CROSS_DEVICE_MS : SIGNAL_SKEW_SAME_CLOCK_MS\)/);
  });
  it('the stream ends a call only with an end signal of this call (L03, L15)', () => {
    expect(chat).toMatch(/if \(typeof content === 'string' && isEndSignal\(content\)\) \{/);
    expect(chat).not.toMatch(/content === '__CALL_HANGUP__' \|\| content === '__CALL_DECLINE__'/);
  });
  it('an offer is parsed and its PeerJS id taken only once it rings (L27, B05)', () => {
    expect(chat).toMatch(/const offer = parseCallSignal\(content\);\n\s+if \(!offer \|\| offer\.type !== 'offer' \|\| !offer\.peerId\) return;/);
    // B05 (main's version): the id is written only in the branches where this offer rings, never
    // before the freshness and duplicate checks.
    const ring = chat.slice(chat.indexOf('const ringForOffer = ('), chat.indexOf('const ringForOffer = (') + 9000);
    expect(ring.indexOf('remotePeerIdRef.current = callerPeerId')).toBeGreaterThan(ring.indexOf('processedCallOfferIds.current.add(offerId)'));
  });
  it('a signal does not wipe the draft of the chat it goes to', () => {
    expect(chat).toMatch(/if \(address && !isSignal\) \{\n\s+localStorage\.removeItem\(`ledger_draft_/);
  });
});
