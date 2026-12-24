// Noticing sooner that a call lost its way, and taking the new one only when it works (lib/calls/network.ts).
import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { CHANGE_WINDOW_MS, STALL_AFTER_CHANGE_MS, STALL_MS, arrivals, createSilenceMeter, onNetworkChange, signallingToken, stallLimit, whenUp } from '@/lib/calls/network';
import { CALLEE_RESUME_AFTER_MS, shouldDialResume } from '@/lib/calls/resume';

describe('silence on the path', () => {
  it('counts from the last thing that arrived, media or the answer to a check', () => {
    const stats = (bytes: number, responses: number) => [{ type: 'candidate-pair', bytesReceived: bytes, responsesReceived: responses }, { type: 'inbound-rtp', bytesReceived: 999 }];
    expect(arrivals(stats(100, 2) as any)).toBe(102);
    const m = createSilenceMeter();
    expect(m.read(0, arrivals(stats(100, 2) as any))).toBe(0);
    expect(m.read(500, 102)).toBe(500);
    expect(m.read(1000, arrivals(stats(100, 3) as any))).toBe(0);
    for (let t = 1500; t <= 3500; t += 500) expect(m.read(t, 103)).toBe(t - 1000);
  });
  it('a page that was frozen does not take its own sleep for silence', () => {
    const m = createSilenceMeter();
    m.read(0, 5); m.read(500, 5);
    expect(m.read(60_000, 5)).toBe(0);
    expect(m.read(60_500, 5)).toBe(500);
  });
  it('is judged sooner just after a change of network', () => {
    expect(stallLimit(5_000, 0)).toBe(STALL_MS);
    expect(stallLimit(5_000, 4_000)).toBe(STALL_AFTER_CHANGE_MS);
    expect(stallLimit(4_000 + CHANGE_WINDOW_MS, 4_000)).toBe(STALL_MS);
    // Longer than the pause between two checks of the path (2.5 s): a quiet call is not a lost one.
    expect(STALL_MS).toBeGreaterThan(2_500);
  });
});

describe('the new connection', () => {
  const pc = (ice: string) => {
    const f: Record<string, Set<() => void>> = {};
    return { iceConnectionState: ice, connectionState: 'new', addEventListener: (e: string, c: any) => (f[e] ||= new Set()).add(c), removeEventListener: (e: string, c: any) => { f[e]?.delete(c); }, go(s: string) { this.iceConnectionState = s; f.iceconnectionstatechange?.forEach((c) => c()); }, left: () => Object.values(f).reduce((n, x) => n + x.size, 0) } as any;
  };
  it('is taken when it has a path, once', () => {
    const p = pc('new'); const take = vi.fn(); whenUp(p, take);
    p.go('checking'); expect(take).not.toHaveBeenCalled();
    p.go('connected'); p.go('completed'); expect(take).toHaveBeenCalledTimes(1); expect(p.left()).toBe(0);
  });
  it('is never taken if it closes first', () => {
    const p = pc('checking'); const take = vi.fn(); whenUp(p, take)(); p.go('connected');
    expect(take).not.toHaveBeenCalled(); expect(p.left()).toBe(0);
  });
  it('the person called dials too, after leaving the caller time to do it', () => {
    const callee = { isCaller: false, myId: 'b', myIdAtStart: 'b' };
    expect(shouldDialResume({ ...callee, waitedMs: CALLEE_RESUME_AFTER_MS - 1 })).toBe(false);
    expect(shouldDialResume({ ...callee, waitedMs: CALLEE_RESUME_AFTER_MS })).toBe(true);
    expect(shouldDialResume({ ...callee, isCaller: true, waitedMs: 0 })).toBe(true);
  });
});

describe('the network of the device', () => {
  it('a change of kind counts, a change of speed or no network does not', () => {
    const c: any = new EventTarget(); c.type = 'wifi';
    const w: any = new EventTarget(); w.navigator = { connection: c };
    const cb = vi.fn(); const off = onNetworkChange(cb, w);
    c.dispatchEvent(new Event('change')); expect(cb).toHaveBeenCalledTimes(0);
    c.type = 'none'; c.dispatchEvent(new Event('change')); expect(cb).toHaveBeenCalledTimes(0);
    c.type = 'cellular'; c.dispatchEvent(new Event('change')); expect(cb).toHaveBeenCalledTimes(1);
    w.dispatchEvent(new Event('online')); expect(cb).toHaveBeenCalledTimes(2);
    off(); w.dispatchEvent(new Event('online')); expect(cb).toHaveBeenCalledTimes(2);
  });
  it('the token is random, and short enough for the server', () => {
    expect(signallingToken()).toMatch(/^[0-9a-f]{24}$/); expect(signallingToken()).not.toBe(signallingToken());
  });
});

describe('our signalling server', () => {
  it('gives an id back to the same page and refuses another', async () => {
    const { PeerHub } = await import('../../../relay/src/signalling.mjs') as any;
    const hub = new PeerHub({ key: 'k', expireMs: 1000, aliveMs: 1000, maxClients: 9 });
    const sock = () => ({ sent: [] as string[], send(x: string) { this.sent.push(x); }, close: vi.fn() });
    const id = 'ledger0123456789'; const a = sock(); const b = sock(); const c = sock();
    expect(hub.connect(a, { key: 'k', id, token: 't1' })).toBe(true);
    expect(hub.connect(b, { key: 'k', id, token: 't1' })).toBe(true); // came back before the server noticed it had left
    expect(a.close).toHaveBeenCalled();
    expect(hub.connect(c, { key: 'k', id, token: 'other' })).toBe(false);
  });
});

describe('in the chat', () => {
  const chat = readFileSync('components/terminal/LedgerChatV2.tsx', 'utf8');
  const between = (a: string, b: string) => { const i = chat.indexOf(a); expect(i, a).toBeGreaterThan(-1); return chat.slice(i, chat.indexOf(b, i)); };
  it('the microphone is still the first thing asked for after the tap (iPhone needs it to come from the tap)', () => {
    const start = between('const startCall = async (', '// ─── answerCall: Receiver accepts');
    const first = start.indexOf('await ');
    expect(start.slice(first, first + 60)).toContain('await navigator.mediaDevices.getUserMedia(');
    expect(start.indexOf('setCallPreparing(prep)')).toBeLessThan(first);
    expect(start).toMatch(/finally \{ prepared\(\); \}/);
  });
  it('cancelling before it is dialled sends nothing', () => {
    expect(between('const cancelPreparing = () => {', '\n  };')).not.toMatch(/executeSend|sendDirectHangup/);
  });
  it('a suffix on our id only while someone else holds it', () => {
    expect(chat).toMatch(/const suffixed = peerIdTakenRef\.current;\s*const stablePeerId = suffixed \? `\$\{basePeerId\}-r\$\{thisKey\}` : basePeerId;\s*peerIdTakenRef\.current = false;/);
    expect(chat).toMatch(/token: \(signallingTokenRef\.current \|\|= signallingToken\(\)\),/);
  });
  it('a hang-up closes the connections that were on their way, and their close ends nothing else', () => {
    expect(between('const performEndCall = useCallback', 'setLocalStream(null);')).toMatch(/for \(const c of \[\.\.\.resumingRef\.current\.keys\(\)\]\) \{ overRef\.current\.add\(c\); try \{ c\.close\(\); \} catch \{\} \}/);
  });
});
