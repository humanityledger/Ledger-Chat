// @vitest-environment jsdom
/** What this page remembers of the offers people signed, and what it says of a dial that the signalling server hands over. */
import { afterEach, expect, it, vi } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { OFFER_COMING_MS, useCallSeal } from '@/components/chat/call/useCallSeal';
import { callAnswerText, callOfferText, parseCallSignal } from '@/lib/calls/signals';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
const ANA = '0x' + 'aa'.repeat(20);
const fp = () => crypto.getRandomValues(new Uint8Array(32));
const line = (b: Uint8Array) => `v=0\r\na=fingerprint:sha-256 ${[...b].map((x) => x.toString(16).toUpperCase().padStart(2, '0')).join(':')}\r\n`;
/** A dial as it arrives: the certificate it shows, and the name the server says the call has. */
const dial = (shows: Uint8Array, callId?: string) => ({ peer: 'ledgerA', metadata: { callType: 'audio', from: ANA, callId }, options: { _payload: { sdp: { sdp: line(shows) } } } });
function app(fingerprint: Uint8Array) {
  const refused: string[] = []; let api: any;
  const C = () => { api = useCallSeal('0x' + 'a1'.repeat(20), async () => ({ certificate: {} as any, fingerprint }), (w) => refused.push(w)); return null; };
  act(() => createRoot(document.createElement('div')).render(React.createElement(C)));
  return { get seal() { return api; }, refused };
}
/** Ana calls: her session, and the offer Bruno reads. */
async function calls(a: ReturnType<typeof app>) {
  const s = await a.seal.caller(); const text = callOfferText({ peerId: 'ledgerA', kind: 'audio', callId: s.callId, seal: s.offerField() });
  return { s, offer: parseCallSignal(text)! };
}
afterEach(() => vi.useRealTimers());

it('the server changes the name of the call: the certificate is still looked at, and the signed offer says whom to call back', async () => {
  const fa = fp(); const evil = fp(); const a = app(fa); const b = app(fp()); const one = await calls(a);
  b.seal.noteOffer(ANA, one.offer, 1_000);
  for (const name of ['a-name-that-nobody-signed', '', undefined, one.s.callId]) {
    expect([name, b.seal.stranger(ANA, dial(evil, name)), b.seal.stranger(ANA, dial(fa, name))]).toEqual([name, true, false]);
  }
  expect(await b.seal.callee(ANA, dial(evil, 'a-name-that-nobody-signed'))).toBeNull();
  expect(b.seal.lastOffer(ANA)).toMatchObject({ callId: one.s.callId, peerId: 'ledgerA' });
  const back = await b.seal.callee(ANA, null); expect([back.callId, back.allows(dial(evil)), back.allows(dial(fa))]).toEqual([one.s.callId, false, true]); back.end(); one.s.end();
});

it('an answer that names a call she never made still says which certificate he has', async () => {
  const a = app(fp()); const fb = fp(); const b = app(fb); const one = await calls(a); a.seal.begin(one.s);
  const noted = vi.spyOn(one.s, 'noteAnswer');
  await a.seal.noteAnswer(parseCallSignal(callAnswerText({ peerId: 'ledgerB', callId: 'a-name-that-nobody-signed', seal: await b.seal.answerField() })));
  expect(noted).toHaveBeenCalledWith({ flags: 0, fingerprint: fb }, 'ledgerB'); a.seal.end();
});

it('she loads the page again and calls once more: her new dial is good as soon as its offer comes, and not before', async () => {
  const before = app(fp()); const f2 = fp(); const after = app(f2); const b = app(fp());
  const one = await calls(before); const two = await calls(after); b.seal.noteOffer(ANA, one.offer, 1_000);
  const ring = dial(f2, two.s.callId); expect(b.seal.stranger(ANA, ring)).toBe(true);
  const good = b.seal.accounted(ANA, ring); setTimeout(() => b.seal.noteOffer(ANA, two.offer, 2_000), 150);
  expect(await good).toBe(true); const s = await b.seal.callee(ANA, ring); expect(s.callId).toBe(two.s.callId); s.end();
  // The older offer read again, or late, does not take the place of the newer one.
  b.seal.noteOffer(ANA, one.offer, 1_000); expect(b.seal.lastOffer(ANA).callId).toBe(two.s.callId); one.s.end(); two.s.end();
});

it('the offer never comes: after a moment it is not hers', async () => {
  const a = app(fp()); const b = app(fp()); const one = await calls(a); b.seal.noteOffer(ANA, one.offer, 1_000); vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
  const said = b.seal.accounted(ANA, dial(fp(), 'x'.repeat(22))); await vi.advanceTimersByTimeAsync(OFFER_COMING_MS + 200); expect(await said).toBe(false); one.s.end();
});

it('nothing is said against someone whose app is older, nor of someone who has not called', async () => {
  const a = app(fp()); const b = app(fp()); const one = await calls(a); const ring = dial(fp(), 'x'.repeat(22));
  expect(b.seal.stranger(ANA, ring)).toBe(false);
  b.seal.noteOffer(ANA, one.offer, 1_000); expect(b.seal.stranger(ANA, ring)).toBe(true);
  // She now calls from another device, with an app that names no certificate.
  b.seal.noteOffer(ANA, parseCallSignal(callOfferText({ peerId: 'ledgerA-r2', kind: 'audio', callId: 'x'.repeat(22) })), 2_000);
  expect([b.seal.stranger(ANA, ring), b.seal.lastOffer(ANA)]).toEqual([false, null]); one.s.end();
});
