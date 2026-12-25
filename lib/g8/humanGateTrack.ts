/**
 * lib/g8/humanGateTrack.ts (browser): which part of the movement is sent to the server.
 *
 * The page used to send the attempt when its own bar was full, and the bar asks for less than the server does: it forgives any
 * delay up to 400 ms at every moment, and the server looks for one delay, turns that match and 1.4 s held. People who followed
 * the light were told "We could not confirm it" and had to begin again, because each check is good for one try. In production,
 * from 18 to 25 Dec 2026, 36 of the 56 tries with the moving square were refused, and some people left after three or four.
 *
 * Now the page asks the server's own question first (analyzeOrbit, the same code) and goes on following the light until the
 * answer is yes. The server decides as before, with the same limits: this only saves a person from sending what it would refuse.
 */
import { analyzeOrbit, HG_MIN_SAMPLES, type PathParams, type Sample } from '@/lib/g8/humanGateMath';

/** As they travel: the server judges the rounded numbers, so the page does too. */
export const asSent = (samples: readonly Sample[]): Sample[] =>
  samples.map((s) => ({ tMs: Math.round(s.tMs * 10) / 10, x: Math.round(s.x * 1e4) / 1e4, y: Math.round(s.y * 1e4) / 1e4 }));

/** Under HG_MAX_SAMPLES of the server. */
const MOST = 1800;
/** Before the first moment on the light: how it got there is part of the movement. */
const LEAD = 20;
/** The last seconds, when the start of the movement spoils the whole: somebody who lost the light for a moment does not begin again. */
const LAST_MS = [1700, 2200, 3000, 4500];

/** The samples to send, or null while the server would refuse them. `from`: the first sample on the light. */
export function movementToSend(p: PathParams, samples: readonly Sample[], from: number): Sample[] | null {
  const n = samples.length;
  if (n < HG_MIN_SAMPLES) return null;
  const end = samples[n - 1].tMs;
  const starts = [Math.max(0, from - LEAD), ...LAST_MS.map((ms) => samples.findIndex((s) => s.tMs >= end - ms))];
  for (const start of new Set(starts.map((i) => Math.max(i, n - MOST)))) {
    const part = asSent(samples.slice(start));
    if (analyzeOrbit(p, part).ok) return part;
  }
  return null;
}

/** A check lasts three minutes on the server. Whoever reads the page first, or comes back to the tab, gets a new one before trying. */
export const RENEW_BEFORE_MS = 30_000;
export const checkIsOld = (ageMs: number, ttlSec: number): boolean => ageMs > ttlSec * 1000 - RENEW_BEFORE_MS;
