// What this side sends when the network does not hold it all (lib/calls/adapt.ts).
import { describe, expect, it } from 'vitest';
import { RETRY_MS, UP_AFTER_MS, callAdaptOn, createSendController, sendReading, type SendLevel, type SendReading } from '@/lib/calls/adapt';
import { tuneSenders } from '@/lib/calls/media';
import { callQualityFromStats } from '@/lib/calls/metrics';
import { encodeControl, parseControl } from '@/lib/calls/control';

/** A call second by second. The other side reports every other second. */
function call() {
  const c = createSendController(0); let now = 0; const seen: SendLevel[] = ['full'];
  return {
    c, seen, now: () => now,
    run(seconds: number, r: Partial<SendReading>) {
      for (let i = 0; i < seconds; i++) { now += 1000; seen.push(c.read(now, { estimateKbps: null, voiceLoss: 0, videoLoss: 0, ...r, reportAt: Math.floor(now / 2000) })); }
      return c.level();
    },
    changes: () => seen.filter((x, i) => i > 0 && x !== seen[i - 1]).length,
  };
}
// Read in two real browsers through scripts/ui/slow-link.mjs, one line per network.
const GOOD_4G = { estimateKbps: 2286, voiceLoss: 0.01, videoLoss: 0.01 };
const GOOD_3G = { estimateKbps: 440, voiceLoss: 0.02, videoLoss: 0.03 };
const BAD_3G = { estimateKbps: 101, voiceLoss: 0.07, videoLoss: 0.11 };
const BAD_3G_LIGHT = { estimateKbps: 134, voiceLoss: 0.08, videoLoss: 0.07 };
const EDGE = { estimateKbps: 47, voiceLoss: 0.6, videoLoss: 0.83 };
const EDGE_VOICE = { estimateKbps: 30, voiceLoss: 0.1, videoLoss: null };

describe('how much is sent', () => {
  it('on 4G and on a good 3G the browser is left alone', () => {
    for (const n of [GOOD_4G, GOOD_3G]) { const k = call(); expect(k.run(120, n)).toBe('full'); expect(k.changes()).toBe(0); }
  });
  it('the estimate of the first seconds, low in every call, does not count', () => {
    const k = call(); expect(k.run(5, { estimateKbps: 120 })).toBe('full'); expect(k.run(30, GOOD_4G)).toBe('full'); expect(k.changes()).toBe(0);
  });
  it('on a bad 3G the picture gets small, and stays small', () => {
    const k = call(); expect(k.run(10, BAD_3G)).toBe('light'); expect(k.run(120, BAD_3G_LIGHT)).toBe('light'); expect(k.changes()).toBe(1);
  });
  it('an estimate that falls to nothing stops the picture in 2 s, before any loss is reported', () => {
    const k = call(); k.run(20, GOOD_4G); k.run(1, { ...GOOD_4G, estimateKbps: 111 }); expect(k.run(2, { estimateKbps: 35, voiceLoss: 0, videoLoss: 0 })).toBe('voice');
  });
  it('at the edge of coverage the picture stops within 4 s, and is not tried again while it lasts', () => {
    const k = call(); expect(k.run(4, EDGE)).toBe('voice'); expect(k.run(180, EDGE_VOICE)).toBe('voice'); expect(k.changes()).toBe(1);
  });
  it('comes back by itself, step by step, when the network does', () => {
    const k = call(); k.run(4, EDGE); k.run(20, EDGE_VOICE);
    const quiet = { estimateKbps: 59, voiceLoss: 0.01, videoLoss: null }; // a good 4G as it reads with only voice on it
    k.run(5, quiet); expect(k.c.level()).toBe('voice');
    k.run(9, quiet); expect(k.c.level()).toBe('light');
    k.run(12, { estimateKbps: 400, voiceLoss: 0, videoLoss: 0 }); expect(k.c.level()).toBe('full');
  });
  it('comes back on a good network though the estimate stays low, because only voice is on it', () => {
    const k = call(); k.run(4, EDGE); k.run(15, EDGE_VOICE); expect(k.run(10, { estimateKbps: 38, rttMs: 70, voiceLoss: 0, videoLoss: null })).toBe('light');
    // Still low for a moment: that is not a failed try. Then it climbs with the picture on it.
    expect(k.run(5, { estimateKbps: 40, rttMs: 70 })).toBe('light'); expect(k.run(8, { estimateKbps: 120, rttMs: 70 })).toBe('light'); expect(k.changes()).toBe(2);
    const far = call(); far.run(4, EDGE); expect(far.run(60, { estimateKbps: 38, rttMs: 900, voiceLoss: 0.02, videoLoss: null })).toBe('voice'); // slow and narrow: not tried
  });
  it('a try that fails waits longer each time: never more than 4 changes in a minute', () => {
    const k = call();
    for (let i = 0; i < 600; i++) k.run(1, k.c.level() === 'voice' ? { estimateKbps: 70, voiceLoss: 0.02 } : EDGE);
    for (let m = 0; m + 60 <= k.seen.length; m += 10) { const w = k.seen.slice(m, m + 60); expect(w.filter((x, i) => i > 0 && x !== w[i - 1]).length).toBeLessThanOrEqual(4); }
    const lastMinutes = k.seen.slice(-240); expect(lastMinutes.filter((x, i) => i > 0 && x !== lastMinutes[i - 1]).length).toBeLessThanOrEqual(3);
    expect(RETRY_MS.at(-1)).toBeGreaterThan(UP_AFTER_MS);
  });
  it('one bad report is not a bad network, and the same report counts once', () => {
    const k = call(); k.run(20, GOOD_4G);
    k.c.read(20_500, { ...GOOD_4G, voiceLoss: 0.3, reportAt: 998 }); k.c.read(20_800, { ...GOOD_4G, reportAt: 997 });
    k.c.read(21_000, { ...GOOD_4G, voiceLoss: 0.15, reportAt: 999 }); k.c.read(22_000, { ...GOOD_4G, voiceLoss: 0.15, reportAt: 999 }); k.c.read(23_000, { ...GOOD_4G, voiceLoss: 0.15, reportAt: 999 });
    expect(k.c.level()).toBe('full');
  });
  it('with the camera off the low estimate says nothing, and turning it on shows the picture', () => {
    const c = createSendController(0); let t = 0; const levels = new Set<SendLevel>();
    const run = (n: number, r: Partial<SendReading>, camera: boolean) => { for (let i = 0; i < n; i++) { t += 1000; levels.add(c.read(t, { estimateKbps: null, voiceLoss: 0, videoLoss: null, ...r, reportAt: Math.floor(t / 2000) }, camera)); } };
    run(20, GOOD_4G, true); run(60, { estimateKbps: 35 }, false); run(5, { estimateKbps: 38 }, true); run(20, GOOD_4G, true);
    expect([...levels]).toEqual(['full']);
    run(8, { estimateKbps: 35, voiceLoss: 0.3 }, false); expect(c.level()).toBe('voice'); // the loss still counts
  });
  it('works with the loss alone, where the browser gives no estimate', () => {
    const k = call(); expect(k.run(6, { ...EDGE, estimateKbps: null })).toBe('voice');
  });
  it('after a path that was lost it starts with the small picture, and goes back up by itself', () => {
    const k = call(); k.run(20, GOOD_4G); expect(k.c.moved(k.now(), true)).toBe('light'); expect(k.run(9, GOOD_4G)).toBe('light'); expect(k.run(4, GOOD_4G)).toBe('full');
    const v = call(); v.run(20, GOOD_4G); expect(v.c.moved(v.now())).toBe('full'); // voice became video: nothing was lost
  });
  it('a new connection does not go up on what it does not know yet', () => {
    const k = call(); k.run(4, EDGE); k.run(4, { voiceLoss: 0 }); k.c.moved(k.now()); k.run(5, { voiceLoss: 0 }); expect(k.c.level()).toBe('voice');
  });
});

describe('reading and sending', () => {
  it('takes the estimate of the path in use, and the loss the other side reports', () => {
    expect(sendReading([
      { type: 'transport', selectedCandidatePairId: 'b' }, { type: 'candidate-pair', id: 'a', nominated: true, availableOutgoingBitrate: 9e6 }, { type: 'candidate-pair', id: 'b', availableOutgoingBitrate: 101_000, currentRoundTripTime: 0.25 },
      { type: 'remote-inbound-rtp', kind: 'audio', fractionLost: 0.07, timestamp: 5 }, { type: 'remote-inbound-rtp', kind: 'video', fractionLost: 0.11, timestamp: 7 },
    ] as any)).toEqual({ rttMs: 250, estimateKbps: 101, voiceLoss: 0.07, videoLoss: 0.11, reportAt: 7 });
    expect(sendReading(null)).toEqual({ estimateKbps: null, voiceLoss: null, videoLoss: null, reportAt: 0 });
  });
  it.each([
    ['full', { active: true, maxBitrate: 2_500_000, scaleResolutionDownBy: 1 }, 32_000],
    ['light', { active: true, maxBitrate: 100_000, maxFramerate: 12, scaleResolutionDownBy: 4 }, 24_000],
    ['voice', { active: false }, 16_000],
  ] as const)('%s', async (level, picture, voice) => {
    const sent: any = {};
    const sender = (kind: string) => ({ track: { kind, getSettings: () => ({ width: 720, height: 1280 }) }, getParameters: () => ({ encodings: [{}] }), setParameters: async (p: any) => { sent[kind] = p.encodings[0]; } });
    await tuneSenders({ getSenders: () => [sender('audio'), sender('video')] }, { level });
    expect(sent.video).toMatchObject(picture); expect(sent.audio.maxBitrate).toBe(voice);
  });
  it('a camera already small is not made larger', async () => {
    let e: any; await tuneSenders({ getSenders: () => [{ track: { kind: 'video', getSettings: () => ({ width: 160, height: 120 }) }, getParameters: () => ({}), setParameters: async (p: any) => { e = p.encodings[0]; } }] }, { level: 'light' });
    expect(e.scaleResolutionDownBy).toBe(1);
  });
  it('the other side is told that the picture is paused, not that the camera is off', () => {
    expect(parseControl(encodeControl({ t: 'state', mic: true, cam: false, hold: true }))).toEqual({ t: 'state', mic: true, cam: false, hold: true });
    expect(parseControl('{"hl":1,"t":"state","mic":true,"cam":true,"hold":true}')).toEqual({ t: 'state', mic: true, cam: true });
  });
  it('the call is not «good» when the other side hears badly', () => {
    const stats = (loss: number) => [{ type: 'inbound-rtp', id: 'a', packetsLost: 0, packetsReceived: 100 }, { type: 'remote-inbound-rtp', fractionLost: loss }] as any;
    expect(callQualityFromStats(stats(0.02), new Map()).poor).toBe(false);
    expect(callQualityFromStats(stats(0.2), new Map()).poor).toBe(true);
  });
  it('is on unless it is taken away', () => {
    expect(callAdaptOn('0xabc', undefined)).toBe(true); expect(callAdaptOn('0xabc', '')).toBe(true); expect(callAdaptOn('0xabc', '0')).toBe(false); expect(callAdaptOn(null, '20%')).toBe(false);
  });
});
