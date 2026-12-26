/** The life of a sealed call, with two sides joined by a channel, and someone in the middle. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ANSWER_CHECK_MS, CallSeal, HOLD_MS, OLD_APP_MS, WORKS_MS } from '@/lib/calls/seal/session';
import { decodeAnswerSeal, decodeOfferSeal } from '@/lib/calls/seal/agreement';

const fp = () => crypto.getRandomValues(new Uint8Array(32));
const line = (b: Uint8Array) => `v=0\r\na=fingerprint:sha-256 ${[...b].map((x) => x.toString(16).toUpperCase().padStart(2, '0')).join(':')}\r\n`;
class Pc extends EventTarget { connectionState = 'new'; iceConnectionState = 'new'; currentRemoteDescription; constructor(seen: Uint8Array) { super(); this.currentRemoteDescription = { sdp: line(seen) }; } up() { this.connectionState = 'connected'; this.dispatchEvent(new Event('connectionstatechange')); } }
function link(seenByA: Uint8Array, seenByB: Uint8Array) {
  const make = (seen: Uint8Array) => ({ peerConnection: new Pc(seen), closed: false, close() { this.closed = true; }, on() {}, options: {}, dataChannel: { readyState: 'open', out: [] as string[], send(t: string) { this.out.push(t); } } });
  return { a: make(seenByA), b: make(seenByB) };
}
const sealer = () => { const s = { can: true, passes: true, log: [] as string[], got: null as any, onSealed: () => {}, onShut: (_: string) => {}, onTrouble: () => {}, saw: () => s.passes, give: () => { s.log.push('give'); }, letGo: () => { s.log.push('let go'); }, attach: () => { s.log.push('attach'); return s.can; }, keys: async (send: Uint8Array, recv: Uint8Array) => { s.got = { send: [...send], recv: [...recv] }; s.log.push('keys'); }, mode: (m: string) => { s.log.push(m); }, strict: () => { s.log.push('strict'); }, close: () => { s.log.push('close'); } }; return s; };
const side = () => { const seen = { status: [] as string[], refused: [] as string[] }; return { seen, on: { status: (s: string) => { seen.status.push(s); }, refused: (w: string) => { seen.refused.push(w); } } }; };
/** Until `done`, or 60 ms with nothing expected: the keys are made by the real WebCrypto, in its own time. */
const settle = async (done?: () => boolean) => { const end = performance.now() + (done ? 5_000 : 60); while (performance.now() < end && !done?.()) await new Promise((r) => setImmediate(r)); };

async function two(o: { aMedia?: boolean; bMedia?: boolean; aSees?: Uint8Array; bSees?: Uint8Array } = {}) {
  const fa = fp(); const fb = fp(); const A = side(); const B = side();
  const sa = o.aMedia === false ? null : sealer(); const sb = o.bMedia === false ? null : sealer();
  const a = await CallSeal.startCaller({ certificate: {} as any, fingerprint: fa }, sa as any, A.on as any);
  const b = await CallSeal.startCallee(a.callId, decodeOfferSeal(a.offerField())!, { certificate: {} as any, fingerprint: fb }, sb as any, B.on as any);
  const l = link(o.aSees ?? fb, o.bSees ?? fa);
  const carry = async () => {
    for (const t of l.b.dataChannel.out.splice(0)) a.heard(l.a, t);
    await settle(() => l.a.dataChannel.out.length > 0 || A.seen.refused.length > 0);
    for (const t of l.a.dataChannel.out.splice(0)) b.heard(l.b, t);
  };
  return { a, b, l, A: A.seen, B: B.seen, sa, sb, fa, fb, carry };
}

beforeEach(() => { vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] }); });
afterEach(() => { vi.useRealTimers(); });

describe('a sealed call', () => {
  it('both confirm, both seal, with the same keys the other way round', async () => {
    const c = await two(); c.a.wire(c.l.a); c.b.wire(c.l.b); c.l.a.peerConnection.up(); c.l.b.peerConnection.up();
    c.b.opened(c.l.b); c.a.opened(c.l.a); await c.carry();
    expect([c.A.status, c.B.status, c.A.refused, c.B.refused]).toEqual([['sealed'], ['sealed'], [], []]);
    expect(c.sa!.got.send).toEqual(c.sb!.got.recv); expect(c.sa!.got.recv).toEqual(c.sb!.got.send);
    // The keys are in place before anyone starts sealing.
    for (const s of [c.sa!, c.sb!]) expect(s.log.indexOf('keys')).toBeLessThan(s.log.indexOf('seal'));
    await vi.advanceTimersByTimeAsync(HOLD_MS * 3); expect(c.sa!.log).not.toContain('clear'); expect(c.sb!.log).not.toContain('clear');
  });
  it('one that cannot seal still knows who is there', async () => {
    for (const o of [{ aMedia: false }, { bMedia: false }]) {
      const c = await two(o); c.a.wire(c.l.a); c.b.wire(c.l.b); c.b.opened(c.l.b); await c.carry();
      expect([c.A.status, c.B.status]).toEqual([['confirmed'], ['confirmed']]);
      for (const s of [c.sa, c.sb]) if (s) expect(s.log).not.toContain('seal');
    }
  });
  it('someone in the middle: the call ends on the side that sees it', async () => {
    const m = fp();
    const callee = await two({ bSees: m }); callee.b.wire(callee.l.b); callee.l.b.peerConnection.up();
    expect(callee.B.refused).toHaveLength(1); expect(callee.sb!.log.at(-1)).toBe('close');
    const caller = await two({ aSees: m }); caller.a.wire(caller.l.a); caller.b.opened(caller.l.b); await caller.carry();
    expect(caller.A.refused).toHaveLength(1); expect(caller.A.status).toEqual([]);
  });
  it('an older app: the voice waits for nothing once it speaks, and 1.5 s at most', async () => {
    const c = await two(); c.a.wire(c.l.a); c.l.a.peerConnection.up();
    expect(c.a.heard(c.l.a, '{"hl":1,"t":"state","mic":true,"cam":false}')).toBe(false);
    await vi.advanceTimersByTimeAsync(OLD_APP_MS); expect(c.sa!.log).toEqual(['attach', 'clear']); expect(c.A.status).toEqual([]);
    const quiet = await two(); quiet.a.wire(quiet.l.a); quiet.l.a.peerConnection.up();
    await vi.advanceTimersByTimeAsync(HOLD_MS - 1); expect(quiet.sa!.log).toEqual(['attach']);
    await vi.advanceTimersByTimeAsync(1); expect(quiet.sa!.log).toEqual(['attach', 'clear']);
  });
  it('an agreement that comes late still seals the call', async () => {
    const c = await two(); c.a.wire(c.l.a); c.b.wire(c.l.b); c.l.a.peerConnection.up(); c.l.b.peerConnection.up();
    await vi.advanceTimersByTimeAsync(HOLD_MS); expect([c.sa!.log.at(-1), c.sb!.log.at(-1)]).toEqual(['clear', 'clear']);
    c.b.opened(c.l.b); await c.carry();
    expect([c.sa!.log.at(-1), c.sb!.log.at(-1)]).toEqual(['seal', 'seal']); expect(c.B.status).toEqual(['sealed']);
  });
  it('a broken or foreign message proves nothing, and ends nothing', async () => {
    const c = await two(); c.a.wire(c.l.a); const other = await two(); other.b.opened(other.l.b);
    expect(c.a.heard(c.l.a, other.l.b.dataChannel.out[0])).toBe(true); expect(c.a.heard(c.l.a, '{"hl":1,"t":"seal"}')).toBe(true); await settle();
    expect([c.A.refused, c.A.status]).toEqual([[], []]);
  });
  it('the last message is lost with a change of network: the next connection, or a sealed frame, settles it', async () => {
    const c = await two(); c.a.wire(c.l.a); c.b.wire(c.l.b); c.b.opened(c.l.b);
    c.a.heard(c.l.a, c.l.b.dataChannel.out[0]); await settle(() => c.a.status === 'sealed'); c.l.a.dataChannel.out.length = 0; // lost
    expect([c.a.status, c.b.status]).toEqual(['sealed', 'open']);
    const next = link(c.fb, c.fa); c.a.wire(next.a); c.b.wire(next.b); c.b.opened(next.b);
    c.a.heard(next.a, next.b.dataChannel.out[0]); await settle(() => next.a.dataChannel.out.length > 0); c.b.heard(next.b, next.a.dataChannel.out[0]);
    expect(c.b.status).toBe('sealed');
    const d = await two(); d.b.wire(d.l.b); d.b.opened(d.l.b); d.sb!.onSealed(); expect(d.b.status).toBe('sealed');
  });
  it('nobody else can take over a call that is confirmed, nor end it', async () => {
    const c = await two(); c.a.main(c.l.a); c.b.main(c.l.b); c.a.wire(c.l.a); c.b.wire(c.l.b); c.b.opened(c.l.b); await c.carry();
    const thief = fp(); const dial = (f: Uint8Array) => ({ options: { _payload: { sdp: { sdp: line(f) } } } });
    expect([c.a.allows(dial(thief)), c.a.allows(dial(c.fb)), c.b.allows(dial(thief)), c.b.allows(dial(c.fa))]).toEqual([false, true, false, true]);
    expect(c.a.allows({ options: { _payload: { sdp: { sdp: 'v=0' } } } }), 'an offer without a readable certificate').toBe(false);
    const l = link(thief, thief); c.a.wire(l.a); l.a.peerConnection.up();
    expect([l.a.closed, c.A.refused]).toEqual([true, []]);
  });
  it('a certificate written in any other way is not theirs: SHA-384, two of them, none', async () => {
    const odd = (sdp: string) => ({ sdp });
    const wide = `v=0\r\na=fingerprint:sha-384 ${Array(48).fill('AB').join(':')}\r\n`;
    for (const sdp of [wide, line(fp()) + line(fp()), 'v=0\r\n', line(fp()) + 'a=FINGERPRINT:sha-256 AA\r\n']) {
      const callee = await two(); (callee.l.b.peerConnection as any).currentRemoteDescription = odd(sdp); callee.b.wire(callee.l.b); callee.l.b.peerConnection.up();
      expect(callee.B.refused, sdp.slice(5, 40)).toHaveLength(1);
      const caller = await two(); (caller.l.a.peerConnection as any).currentRemoteDescription = odd(sdp); caller.a.main(caller.l.a); caller.a.wire(caller.l.a); caller.l.a.peerConnection.up();
      caller.a.heard(caller.l.a, '{"hl":1,"t":"state"}'); caller.a.noteAnswer(decodeAnswerSeal(caller.b.answerField())); await vi.advanceTimersByTimeAsync(ANSWER_CHECK_MS);
      expect([caller.A.refused.length, caller.A.status]).toEqual([1, []]);
    }
  });
  it('the certificate itself decides where the browser gives it, whatever the description says', async () => {
    const der = crypto.getRandomValues(new Uint8Array(400)); const real = new Uint8Array(await crypto.subtle.digest('SHA-256', der));
    const c = await two(); (c.l.b.peerConnection as any).sctp = { transport: { getRemoteCertificates: () => [der.buffer] } };
    c.b.main(c.l.b); c.b.wire(c.l.b); c.l.b.peerConnection.up(); await settle(() => c.B.refused.length > 0); expect(c.B.refused).toHaveLength(1);
    const same = await two({ aSees: real }); (same.l.a.peerConnection as any).sctp = { transport: { getRemoteCertificates: () => [der.buffer] } };
    same.a.main(same.l.a); same.a.wire(same.l.a); same.l.a.peerConnection.up(); await settle(); expect(same.A.refused).toEqual([]);
  });
  it('a proof counts for the connection it came by, and not for the one the call runs on', async () => {
    const c = await two(); const somebody = link(fp(), fp()); c.a.main(somebody.a); c.a.wire(somebody.a); c.a.wire(c.l.a); c.b.wire(c.l.b); c.b.opened(c.l.b);
    c.a.heard(c.l.a, c.l.b.dataChannel.out[0]); await settle(); expect([c.A.status, c.sa!.log.includes('keys')]).toEqual([[], false]);
    c.a.main(c.l.a); await settle(() => c.a.status !== 'open'); expect(c.A.status).toEqual(['sealed']); // the call moved there
  });
  it('a dial with another certificate neither joins nor ends the call that is connecting', async () => {
    const c = await two(); c.b.main(c.l.b); c.b.wire(c.l.b); const thief = { options: { _payload: { sdp: { sdp: line(fp()) } } } };
    expect(c.b.allows(thief)).toBe(false);
    const l = link(fp(), fp()); c.b.wire(l.b); l.b.peerConnection.up(); expect([l.b.closed, c.B.refused]).toEqual([true, []]);
  });
  it('one of their devices has an older app and answered too: nothing can be said, and nothing ends', async () => {
    const c = await two({ aSees: fp() }); c.a.main(c.l.a); c.a.wire(c.l.a); c.l.a.peerConnection.up(); c.a.noteAnswer({ flags: 1, fingerprint: fp() }); c.a.noteAnswer(null);
    await vi.advanceTimersByTimeAsync(ANSWER_CHECK_MS * 3); expect([c.A.refused, c.A.status]).toEqual([[], []]);
  });
  it('an answer that comes before the connection is compared once there is one', async () => {
    const c = await two({ aSees: fp() }); (c.l.a.peerConnection as any).currentRemoteDescription = undefined; c.a.main(c.l.a); c.a.wire(c.l.a); c.a.noteAnswer({ flags: 1, fingerprint: fp() });
    await vi.advanceTimersByTimeAsync(ANSWER_CHECK_MS * 3); expect(c.A.refused).toEqual([]);
    (c.l.a.peerConnection as any).currentRemoteDescription = { sdp: line(fp()) }; c.l.a.peerConnection.up(); await vi.advanceTimersByTimeAsync(ANSWER_CHECK_MS); expect(c.A.refused).toHaveLength(1);
  });
  it('an offer with broken keys leaves no worker behind', async () => {
    const c = await two(); const bad = decodeOfferSeal(c.a.offerField())!; bad.pub.fill(9); const s = sealer();
    await expect(CallSeal.startCallee(c.a.callId, bad, { certificate: {} as any, fingerprint: fp() }, s as any, side().on as any)).rejects.toThrow(); expect(s.log).toEqual(['let go', 'close']);
  });
  it('the signed answer finds out a server that pretends the other app is old', async () => {
    const m = fp(); const c = await two({ aSees: m }); c.a.wire(c.l.a); c.l.a.peerConnection.up(); c.a.heard(c.l.a, '{"hl":1,"t":"state"}');
    c.a.noteAnswer(decodeAnswerSeal(c.b.answerField())); await vi.advanceTimersByTimeAsync(ANSWER_CHECK_MS); expect(c.A.refused).toHaveLength(1);
    // Two devices of that person answered; the one on the line is one of them.
    const d = await two(); d.a.wire(d.l.a); d.l.a.peerConnection.up(); d.a.noteAnswer({ flags: 1, fingerprint: fp() }); d.a.noteAnswer(decodeAnswerSeal(d.b.answerField()));
    await vi.advanceTimersByTimeAsync(ANSWER_CHECK_MS); expect([d.A.refused, d.A.status]).toEqual([[], ['confirmed']]);
  });
  it('a browser that refuses to seal a stream: the call goes on without, on both sides', async () => {
    for (const side of ['a', 'b'] as const) {
      const c = await two(); (side === 'a' ? c.sa! : c.sb!).can = false;
      c.a.wire(c.l.a); c.b.wire(c.l.b); c.l.a.peerConnection.up(); c.l.b.peerConnection.up(); c.b.opened(c.l.b); await settle();
      for (const t of c.l.b.dataChannel.out.splice(0)) c.a.heard(c.l.a, t);
      await settle(); await vi.advanceTimersByTimeAsync(HOLD_MS);
      expect([c.sa!.log.at(-1), c.sb!.log.at(-1), c.A.status, c.B.status, c.A.refused, c.B.refused]).toEqual(['clear', 'clear', [], [], [], []]);
    }
  });
  it('sealing a call that is already running does not cut the voice', async () => {
    const c = await two(); c.b.wire(c.l.b, { running: true }); expect(c.sb!.log).toEqual(['keys', 'clear', 'attach']);
    c.b.opened(c.l.b); c.a.wire(c.l.a, { running: true }); await c.carry(); expect([c.sa!.log.at(-1), c.sb!.log.at(-1)]).toEqual(['seal', 'seal']);
  });
  it('the call moves to somebody else while the proof is being checked: nothing is said to be confirmed', async () => {
    const c = await two({ aMedia: false, bMedia: false }); const evil = link(fp(), c.fa).a;
    c.a.main(c.l.a); c.a.wire(c.l.a); c.l.a.peerConnection.up(); c.b.opened(c.l.b);
    c.a.heard(c.l.a, c.l.b.dataChannel.out[0]); c.a.wire(evil); evil.peerConnection.up(); c.a.main(evil);
    await settle(); expect(c.A.status).toEqual([]);
    c.a.noteAnswer(decodeAnswerSeal(c.b.answerField())); await vi.advanceTimersByTimeAsync(ANSWER_CHECK_MS); expect(c.A.refused).toHaveLength(1);
  });
  it('and if it was confirmed before, the call that moves to somebody else ends', async () => {
    const c = await two(); c.a.main(c.l.a); c.a.wire(c.l.a); c.l.a.peerConnection.up(); c.b.opened(c.l.b); await c.carry(); expect(c.A.status).toEqual(['sealed']);
    c.a.main(link(fp(), c.fa).a); expect(c.A.refused).toHaveLength(1);
  });
  it('their new network is ready before the proof of the old one is checked: it is the same person', async () => {
    const c = await two(); const next = link(c.fb, c.fa).a; const told = next.peerConnection.currentRemoteDescription; (next.peerConnection as any).currentRemoteDescription = null;
    c.a.main(c.l.a); c.a.wire(c.l.a); c.l.a.peerConnection.up(); c.b.opened(c.l.b);
    c.a.heard(c.l.a, c.l.b.dataChannel.out[0]); c.a.wire(next); c.a.main(next); await settle(); expect(c.A.status).toEqual([]);
    next.peerConnection.currentRemoteDescription = told; next.peerConnection.up(); await settle(() => c.A.status.length > 0); expect([c.A.status, c.A.refused]).toEqual([['sealed'], []]);
  });
  it('two of their devices answer: the one left behind is let go, and never gets what is sealed for the other', async () => {
    const c = await two(); const f2 = fp(); const S = side();
    const second = await CallSeal.startCallee(c.a.callId, decodeOfferSeal(c.a.offerField())!, { certificate: {} as any, fingerprint: f2 }, sealer() as any, S.on as any);
    const l2 = link(f2, c.fa); second.opened(l2.b);
    c.a.main(c.l.a); c.a.wire(c.l.a); c.l.a.peerConnection.up(); c.a.main(l2.a); c.a.wire(l2.a); l2.a.peerConnection.up();
    c.b.opened(c.l.b); c.a.heard(c.l.a, c.l.b.dataChannel.out[0]); c.a.heard(l2.a, l2.b.dataChannel.out[0]);
    await settle(() => c.A.status.length > 0); expect([c.A.status, c.A.refused, c.l.a.closed, l2.a.closed]).toEqual([['sealed'], [], true, false]);
  });
  it('the certificate is asked for again when there was a path before there was one', async () => {
    const c = await two(); const other = new Uint8Array(80).fill(7); let has: Uint8Array[] = [];
    (c.l.b.peerConnection as any).sctp = { transport: { getRemoteCertificates: () => has } };
    c.b.main(c.l.b); c.b.wire(c.l.b); c.l.b.peerConnection.up(); await settle(); expect(c.B.refused).toEqual([]);
    has = [other]; await vi.advanceTimersByTimeAsync(500); await settle(() => c.B.refused.length > 0); expect(c.B.refused).toHaveLength(1);
  });
  it('a device that first answered without a certificate and names it later is compared', async () => {
    const c = await two({ aSees: fp() }); c.a.main(c.l.a); c.a.wire(c.l.a); c.l.a.peerConnection.up();
    c.a.noteAnswer(null, 'phone'); await vi.advanceTimersByTimeAsync(ANSWER_CHECK_MS); expect(c.A.refused).toEqual([]);
    c.a.noteAnswer(decodeAnswerSeal(c.b.answerField()), 'phone'); await vi.advanceTimersByTimeAsync(ANSWER_CHECK_MS); expect(c.A.refused).toHaveLength(1);
  });
  it('a browser that says it seals and does not: both go on without it, and the person is still confirmed', async () => {
    const c = await two(); c.a.main(c.l.a); c.b.main(c.l.b); c.a.wire(c.l.a); c.b.wire(c.l.b); c.l.a.peerConnection.up(); c.l.b.peerConnection.up(); c.b.opened(c.l.b); await c.carry();
    expect([c.a.status, c.b.status]).toEqual(['sealed', 'sealed']); c.sa!.onShut('audio');
    for (const t of c.l.a.dataChannel.out.splice(0)) c.b.heard(c.l.b, t);
    expect([c.a.status, c.b.status, c.A.refused, c.B.refused]).toEqual(['confirmed', 'confirmed', [], []]);
    for (const s of [c.sa!, c.sb!]) expect(s.log.slice(-2)).toEqual(['clear', 'give']);
    expect(c.l.b.dataChannel.out, 'and it is said once').toEqual([]);
  });
  it('sound that reaches the page and never the worker is noise: it is noticed, and a worker that is slow to start is not blamed', async () => {
    const c = await two(); let n = 0; (c.l.a.peerConnection as any).getStats = async () => new Map([['x', { type: 'inbound-rtp', packetsReceived: n }]]);
    c.sa!.passes = false; c.a.main(c.l.a); c.a.wire(c.l.a); c.b.wire(c.l.b); c.l.a.peerConnection.up(); c.l.b.peerConnection.up(); c.b.opened(c.l.b); await c.carry();
    const pass = async (ms: number) => { for (let t = 0; t < ms; t += 500) { n += 25; await vi.advanceTimersByTimeAsync(500); await settle(); } };
    await settle(); await pass(2000); expect(c.a.status).toBe('sealed'); await pass(1500); expect(c.a.status).toBe('confirmed');
  });
  it('put on a call that is running, the other side is told to seal only when it works here', async () => {
    const c = await two(); c.sb!.passes = false; c.a.wire(c.l.a, { running: true }); c.b.main(c.l.b); c.b.wire(c.l.b, { running: true }); c.b.opened(c.l.b);
    await vi.advanceTimersByTimeAsync(300); expect(c.l.b.dataChannel.out).toEqual([]);
    c.sb!.passes = true; await vi.advanceTimersByTimeAsync(100); expect(c.l.b.dataChannel.out).toHaveLength(1); await c.carry(); expect([c.a.status, c.b.status]).toEqual(['sealed', 'sealed']);
    const d = await two(); d.sb!.passes = false; d.a.wire(d.l.a, { running: true }); d.b.main(d.l.b); d.b.wire(d.l.b, { running: true }); d.b.opened(d.l.b); await vi.advanceTimersByTimeAsync(WORKS_MS + 200);
    expect([d.b.status, d.sb!.log.at(-1), d.B.refused]).toEqual(['confirmed', 'give', []]); expect(d.l.b.dataChannel.out).toHaveLength(1);
    d.a.heard(d.l.a, d.l.b.dataChannel.out[0]); expect([d.a.status, d.sa!.log.at(-1)]).toEqual(['open', 'give']); // she still waits for his signed answer
  });
  it('the end takes the keys with it', async () => {
    const c = await two(); c.a.wire(c.l.a); c.b.opened(c.l.b); await c.carry(); const offer = c.a.offerField();
    c.a.end(); c.b.end(); expect(c.sa!.log.at(-1)).toBe('close');
    expect(c.a.offerField()).not.toBe(offer); expect(c.a.heard(c.l.a, 'x')).toBe(false);
    await vi.advanceTimersByTimeAsync(60_000); expect(c.A.refused).toEqual([]);
  });
});
