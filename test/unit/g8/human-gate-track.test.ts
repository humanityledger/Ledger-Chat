/** What the page sends of a movement (lib/g8/humanGateTrack.ts): only what the server accepts, and all that it needs. */
import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { analyzeOrbit, evalTargetAt, HG_HALO, HG_HOLD_MS, HG_MIN_SAMPLES, HG_SUSTAIN_MS, leadingZeroBits, pathParams, seededRandom, type Sample } from '@/lib/g8/humanGateMath';
import { HUMAN_GATE_TTL_SEC, issueChallenge, verifyHumanGateSubmission } from '@/lib/g8/humanGate';
import { asSent, checkIsOld, movementToSend } from '@/lib/g8/humanGateTrack';

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-only-secret-for-humangate-0123456789';
const r = seededRandom('51de'.repeat(16));
const hex = () => Array.from({ length: 64 }, () => '0123456789abcdef'[Math.floor(r() * 16)]).join('');
const gauss = () => Math.sqrt(-2 * Math.log(r() || 1e-9)) * Math.cos(2 * Math.PI * r());

/** Somebody who sees the lit square late, goes after it, overshoots and shakes; and the bar of the page, frame by frame. */
function attempt(seed: string, choose: (samples: Sample[], from: number) => Sample[] | null): { sent: Sample[] | null; atMs: number } {
  const p = pathParams(seed), delay = 130 + r() * 170, k = 4 + r() * 8, noise = 0.05 + r() * 0.25, begin = 500 + r() * 1200, dt = 8;
  const samples: Sample[] = []; let x = 0.5 + gauss() * 0.3, y = 0.5 + gauss() * 0.3, vx = 0, vy = 0, bar = 0, from: number | null = null;
  for (let t = dt; t < 60_000; t += dt) {
    if (t < begin) continue;
    const q = evalTargetAt(p, Math.max(0, t - delay)), s = dt / 1000;
    vx += (k * (q.x - x) - vx) * 14 * s + gauss() * noise * Math.sqrt(s) * 3; vy += (k * (q.y - y) - vy) * 14 * s + gauss() * noise * Math.sqrt(s) * 3;
    x = Math.min(1.05, Math.max(-0.05, x + vx * s)); y = Math.min(1.05, Math.max(-0.05, y + vy * s));
    samples.push({ tMs: t + r() * 0.8, x, y });
    let on = false; for (let L = 0; L <= 400 && !on; L += 80) { const g = evalTargetAt(p, t - L); on = Math.hypot(x - g.x, y - g.y) <= HG_HALO * 1.1; }
    if (on) { from ??= samples.length - 1; bar = Math.min(HG_HOLD_MS, bar + dt); } else { bar = Math.max(0, bar - dt * 1.4); if (!bar) from = null; }
    if (bar < HG_HOLD_MS || from === null || samples.length - from < HG_MIN_SAMPLES || t - samples[from].tMs < HG_SUSTAIN_MS + 40 || t % 120 > dt) continue;
    const sent = choose(samples, from); if (sent) return { sent, atMs: t };
  }
  return { sent: null, atMs: 60_000 };
}

describe('the movement that is sent', () => {
  it('imperfect people get in at the first try; sending when the bar is full left some of them outside', () => {
    let before = 0, now = 0; const people = 120;
    for (let i = 0; i < people; i++) {
      const seed = hex(), p = pathParams(seed);
      if (analyzeOrbit(p, attempt(seed, (s, from) => s.slice(Math.max(0, from - 20)).slice(-1800)).sent).ok) before++;
      const { sent } = attempt(seed, (s, from) => movementToSend(p, s, from));
      if (sent && analyzeOrbit(p, sent).ok) now++;
    }
    expect(now).toBe(people);
    expect(before).toBeLessThan(people * 0.95);
  }, 60_000);

  it('the server accepts exactly what is sent', async () => {
    const t0 = Date.now(), { token, payload } = issueChallenge('orbit', undefined, t0), p = pathParams(payload.seedHex);
    const { sent, atMs } = attempt(payload.seedHex, (s, from) => movementToSend(p, s, from));
    let powNonce = 0; while (leadingZeroBits(createHash('sha256').update(`${payload.seedHex}:${powNonce}`).digest()) < payload.difficulty) powNonce++;
    const v = await verifyHumanGateSubmission({ challengeToken: token, mode: 'orbit', powNonce: String(powNonce), samples: JSON.parse(JSON.stringify(sent)), trustedRatio: 1 }, { now: t0 + atMs + 200, redis: null });
    expect(v).toMatchObject({ ok: true });
  });

  it('never sends what the server refuses: a still pointer, another board, a perfect line, too little', () => {
    const seed = 'a3f1'.repeat(16), p = pathParams(seed), other = pathParams('9d'.repeat(32));
    const at = (f: (t: number) => { x: number; y: number }, n = 400) => Array.from({ length: n }, (_, i) => ({ tMs: 1000 + i * 8 + (i % 5) * 0.3, ...f(1000 + i * 8) }));
    expect(movementToSend(p, at(() => ({ x: 0.5, y: 0.5 })), 0)).toBeNull();
    expect(movementToSend(p, at((t) => evalTargetAt(p, t - 200)), 0)).toBeNull();
    expect(movementToSend(p, at((t) => { const q = evalTargetAt(other, t - 200); return { x: q.x + (t % 7) * 0.003, y: q.y - (t % 5) * 0.003 }; }), 0)).toBeNull();
    expect(movementToSend(p, [], 0)).toBeNull();
  });

  it('judges the numbers as they travel, and stays under what the server reads', () => {
    expect(asSent([{ tMs: 1.26, x: 0.123456, y: 0.99999 }])).toEqual([{ tMs: 1.3, x: 0.1235, y: 1 }]);
  });

  it('a check that the server is about to forget is changed before anybody uses it', () => {
    expect(checkIsOld(60_000, HUMAN_GATE_TTL_SEC)).toBe(false);
    expect(checkIsOld(HUMAN_GATE_TTL_SEC * 1000 - 10_000, HUMAN_GATE_TTL_SEC)).toBe(true);
  });
});
