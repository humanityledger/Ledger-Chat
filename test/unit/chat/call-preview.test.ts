/**
 * "It says incoming call and when I open the chat there is nothing" (17 Dec 2026).
 *
 * The chat list wrote "Incoming call..." for any chat whose newest kept signal was a call offer: the
 * answer and hang-up after it were dropped, so the line stayed for hours after the call, in English,
 * and could count as unread. Now the list line is the call's own line, the same words as its bubble
 * in the chat, translated and judged again with the clock.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import {
  CALL_ENTRY_LABELS,
  RING_TIMEOUT_MS,
  callEntryAt,
  callEntryLabel,
  decodeCallEntry,
  encodeCallEntry,
  latestCall,
  type CallEntry,
  type CallSignal,
} from '@/lib/chat/callLog';

const T0 = 1_766_000_000_000;
const sig = (id: string, content: string, s: number, fromMe: boolean): CallSignal => ({ id, content, sentAtMs: T0 + s * 1000, fromMe });

describe('the newest call of a chat', () => {
  it('an answered and ended call reads as answered, not as an incoming call', () => {
    const e = latestCall([
      sig('o', '__CALL_OFFER__:peer:video', 0, false),
      sig('a', '__CALL_ANSWER__:x', 5, true),
      sig('h', '__CALL_HANGUP__', 85, false),
    ], T0 + 3_600_000)!;
    expect(e.status).toBe('answered');
    expect(callEntryLabel(e)).toBe('Incoming video call');
    expect(e.durationSec).toBe(80);
  });
  it('an offer nobody answered is missed once the ring is over', () => {
    const e = latestCall([sig('o', '__CALL_OFFER__:peer:audio', 0, false)], T0 + RING_TIMEOUT_MS + 1)!;
    expect(callEntryLabel(e)).toBe('Missed voice call');
  });
  it('my own call reads from my side', () => {
    // The caller's own no-answer timer hangs up at 45 s; hanging up sooner is a cancel (18 Dec 2026, B15).
    const e = latestCall([sig('o', '__CALL_OFFER__:me:video', 0, true), sig('h', '__CALL_HANGUP__', 45, true)], T0 + 60_000)!;
    expect(callEntryLabel(e)).toBe('Video call, no answer');
    const c = latestCall([sig('o', '__CALL_OFFER__:me:video', 0, true), sig('h', '__CALL_HANGUP__', 20, true)], T0 + 60_000)!;
    expect(callEntryLabel(c)).toBe('Cancelled video call');
  });
  it('no call, no line', () => {
    expect(latestCall([], T0)).toBeNull();
  });
});

describe('a stored line is judged again with the clock', () => {
  const ringing: CallEntry = { id: 'x', callerIsMe: false, kind: 'video', status: 'ringing', startedAtMs: T0 };
  it('ringing while the ring lasts, missed after', () => {
    expect(callEntryLabel(callEntryAt(ringing, T0 + 10_000))).toBe('Incoming video call…');
    expect(callEntryLabel(callEntryAt(ringing, T0 + RING_TIMEOUT_MS))).toBe('Missed video call');
  });
  it('in progress past the limit is finished', () => {
    const ongoing: CallEntry = { ...ringing, status: 'ongoing', answeredAtMs: T0 };
    expect(callEntryAt(ongoing, T0 + 60_000).status).toBe('ongoing');
    expect(callEntryAt(ongoing, T0 + 5 * 3_600_000).status).toBe('answered');
  });
  it('round-trips through the stored list line', () => {
    expect(decodeCallEntry(encodeCallEntry(ringing))).toEqual(ringing);
  });
});

describe('every call line is translated', () => {
  const all = new Set<string>();
  for (const kind of ['audio', 'video'] as const)
    for (const callerIsMe of [true, false])
      for (const status of ['ringing', 'ongoing', 'answered', 'missed', 'declined', 'cancelled'] as const)
        all.add(callEntryLabel({ id: 'x', kind, callerIsMe, status, startedAtMs: T0 }));
  it('the list of labels is complete', () => {
    expect([...all].sort()).toEqual([...CALL_ENTRY_LABELS].sort());
  });
  for (const lang of ['es', 'de', 'ru', 'zh']) {
    it(`in ${lang}`, () => {
      const d = JSON.parse(fs.readFileSync(`lib/i18n/messages/${lang}.json`, 'utf8'));
      const missing = [...all, 'Phone call', 'Earlier messages did not load here'].filter((k) => !d[k]);
      expect(missing).toEqual([]);
    });
  }
});

describe('wiring in the chat', () => {
  const src = fs.readFileSync('components/terminal/LedgerChatV2.tsx', 'utf8');
  it('no list line is set to "Incoming call..." any more', () => {
    expect(src).not.toMatch(/lastMessage: 'Incoming call\.\.\.'/);
    expect(src).not.toMatch(/\? 'Incoming call\.\.\.'/);
  });
  it('the list row shows the call line translated and re-judged', () => {
    expect(src).toMatch(/tr\(callEntryLabel\(callEntryAt\(callLine\)\)\)/);
    expect(src).toMatch(/conv\.lastMessage === 'Incoming call\.\.\.' \? tr\("Phone call"\)/);
  });
  it('the list line comes from all the call signals, answer and hang-up included', () => {
    expect(src).toMatch(/const lastCall = latestCall\(entry\.messages/);
  });
  it('an empty chat the list knows about does not say "Send the first message"', () => {
    expect(src).toMatch(/data-testid="history-not-here"/);
  });
});
