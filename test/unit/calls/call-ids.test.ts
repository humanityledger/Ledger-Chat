/** Which call a message belongs to (lib/calls/call-ids.ts). */
import { describe, expect, it } from 'vitest';
import { EndedCalls, newCallId, newerCallRings } from '@/lib/calls/call-ids';
import { CALL_ID, callAnswerText, callEndText, callOfferText, isDeclineSignal, isHangupSignal, parseCallSignal } from '@/lib/calls/signals';

const ANA = '0x' + 'A1'.repeat(20);
describe('a call has a name', () => {
  it('in its offer, its answer and its end; the readers installed since 18 Dec understand them', () => {
    const id = newCallId(); expect(CALL_ID.test(id)).toBe(true); expect(newCallId()).not.toBe(id);
    expect(parseCallSignal(callOfferText({ peerId: 'ledger0123456789-r2', kind: 'video', callId: id }))).toEqual({ type: 'offer', peerId: 'ledger0123456789-r2', kind: 'video', callId: id, version: 'callid' });
    expect(parseCallSignal(callAnswerText({ peerId: 'ledger0123456789', callId: id }))).toMatchObject({ type: 'answer', callId: id });
    expect(isHangupSignal(callEndText('hangup', id)) && isDeclineSignal(callEndText('decline', id))).toBe(true);
    expect(parseCallSignal(callEndText('hangup', id))?.callId).toBe(id);
  });
  it('without a name, exactly what was always sent', () => {
    expect([callOfferText({ peerId: 'p1', kind: 'audio' }), callAnswerText({ peerId: 'p1', callId: '' }), callEndText('hangup', ''), callEndText('decline')]).toEqual(['__CALL_OFFER__:p1:audio', '__CALL_ANSWER__:p1', '__CALL_HANGUP__', '__CALL_DECLINE__']);
    expect(callEndText('hangup', 'no:good')).toBe('__CALL_HANGUP__');
  });
});

describe('what belongs to an earlier call does not touch this one', () => {
  const end = (callId?: string) => ({ callId });
  it('with names, the name decides', () => {
    const e = new EndedCalls(); e.ended({ peer: ANA, callId: 'first-call', directly: true, now: 1000 });
    const ask = (sig: string | undefined, callId: string) => e.isOfEarlierCall({ sig: end(sig), messageId: 'm' + sig, peer: ANA, callIds: [callId, ''], now: 1500 });
    expect(ask('first-call', 'second-call')).toBe(true);
    expect(ask('second-call', 'second-call')).toBe(false);
    expect(ask('unknown-call', 'second-call'), 'the end of some other call').toBe(true);
    expect(ask('first-call', '')).toBe(true);
    expect(e.isOfEarlierCall({ sig: end('their-name'), messageId: 'm9', peer: ANA, callIds: ['my-name', 'their-name'], now: 1500 }), 'both called at once').toBe(false);
    expect(e.offerIsOver({ peer: ANA, callId: 'first-call', now: 1500 })).toBe(true);
    expect(e.offerIsOver({ peer: ANA, callId: 'second-call', now: 1500 })).toBe(false);
  });
  it('the call in progress is never an earlier one, even if another ring had taken its place for a moment', () => {
    const e = new EndedCalls(); const id = 'the-call-that-came-back';
    e.ended({ peer: null, callId: id, directly: false, now: 0 });
    const heard = (callIds: string[]) => e.isOfEarlierCall({ sig: { callId: id }, messageId: 'm', peer: ANA, callIds, now: 1 });
    expect([heard([id, '']), heard(['another-call', id]), heard(['another-call', ''])]).toEqual([false, false, true]);
  });
  it('without names, a hang-up heard directly is owed one message, for a while', () => {
    const e = new EndedCalls(); const ask = (messageId: string, now: number) => e.isOfEarlierCall({ sig: end(), messageId, peer: ANA.toLowerCase(), callIds: ['', ''], now });
    expect(ask('m0', 0)).toBe(false);
    e.ended({ peer: ANA, callId: '', directly: true, now: 1000 });
    expect([ask('m1', 1500), ask('m1', 1600), ask('m2', 1700)], 'the late one, the same one read again, the end of the new call').toEqual([true, true, false]);
    e.ended({ peer: ANA, callId: '', directly: true, now: 2000 }); expect(ask('m3', 22_001), 'too late to be that one').toBe(false);
    e.ended({ peer: ANA, callId: '', directly: false, now: 70_000 }); expect(ask('m4', 70_100), 'it ended by its message: nothing is owed').toBe(false);
  });
  it('we give names and their app does not: their late decline does not end our next call', () => {
    const e = new EndedCalls(); e.ended({ peer: ANA, callId: 'my-first-call', directly: true, now: 1000 });
    const ask = (messageId: string) => e.isOfEarlierCall({ sig: end(), messageId, peer: ANA, callIds: ['my-second-call', ''], now: 2000 });
    expect([ask('late'), ask('real')]).toEqual([true, false]);
  });
  it('without names, a call that rang directly is owed one offer; the next offer rings, whatever the clocks say', () => {
    const e = new EndedCalls(); e.ended({ peer: ANA, callId: '', directly: true, offerOwed: true, now: 10_000 });
    expect([1, 2].map(() => e.offerIsOver({ peer: ANA, now: 11_000 }))).toEqual([true, false]);
    e.ended({ peer: ANA, callId: '', directly: true, offerOwed: false, now: 12_000 }); expect(e.offerIsOver({ peer: ANA, now: 12_500 }), 'its offer had come').toBe(false);
  });
  it('remembers a few calls, not all', () => { const e = new EndedCalls(); for (let i = 0; i < 80; i++) e.ended({ peer: ANA, callId: `call-number-${i}`, directly: false, now: i }); expect([e.offerIsOver({ peer: ANA, callId: 'call-number-0', now: 80 }), e.offerIsOver({ peer: ANA, callId: 'call-number-79', now: 80 })]).toEqual([false, true]); });
});

describe('they call again while the first call still rings', () => {
  const ring = { ringingId: 'first-call', ringingOfferAt: 1000 };
  it('a direct dial takes its place; a message only when it is later than the offer that rings', () => {
    expect(newerCallRings({ ...ring, id: 'second-call', sentAt: null })).toBe(true);
    expect(newerCallRings({ ...ring, id: 'second-call', sentAt: 2000 })).toBe(true);
    expect(newerCallRings({ ...ring, id: 'cancelled-call', sentAt: 500 })).toBe(false);
    expect(newerCallRings({ ...ring, ringingOfferAt: 0, id: 'cancelled-call', sentAt: 500 }), 'nobody knows which was first').toBe(false);
    expect(newerCallRings({ ...ring, id: 'first-call', sentAt: null })).toBe(false);
    expect(newerCallRings({ ...ring, id: '', sentAt: null })).toBe(false);
  });
});
