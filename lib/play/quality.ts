/**
 * How much of the screen's own resolution the box of Overlap is drawn at.
 *
 * The whole box is cleared and painted every frame, so this number squared is what a weak phone actually pays — a
 * profile of the real page spends 86 % of its time outside JavaScript, in painting, and almost nothing in the drawing
 * code. Lowering it is therefore the one change that helps a phone that cannot keep up.
 *
 * Nothing here is allowed to flap: each direction needs many frames in a row to agree, a change is followed by a pause,
 * and the two thresholds leave a wide gap between them, because every change throws away the cached drawings.
 */

/** Below this the edges of the bubbles start to show. */
export const QUALITY_MIN = 0.5;
export const QUALITY_MAX = 1;
/**
 * A frame slower than this is late on a 60 Hz screen. The other number has to sit ABOVE the 16.7 ms that a screen
 * locked at 60 Hz delivers, or a phone that is doing perfectly well would never be seen to have room to spare and
 * would never get its resolution back.
 */
export const LATE_S = 0.023;
export const EASY_S = 0.0175;
/** Frames in a row before each decision: quick to help, slow to ask for more. */
export const LATE_RUN = 45;
export const EASY_RUN = 240;
export const COOLDOWN_S = 2;

export interface Tuner { quality: number; slow: number; fast: number; cooldown: number }
export const freshTuner = (): Tuner => ({ quality: QUALITY_MAX, slow: 0, fast: 0, cooldown: 0 });

/** One frame of the decision. Returns true when the quality changed and the box has to be sized again. */
export function tune(t: Tuner, dt: number): boolean {
  if (t.cooldown > 0) { t.cooldown -= dt; t.slow = 0; t.fast = 0; return false; }
  if (dt > LATE_S) { t.slow++; t.fast = 0; } else if (dt < EASY_S) { t.fast++; t.slow = 0; } else { t.slow = 0; t.fast = 0; }
  let next = t.quality;
  if (t.slow >= LATE_RUN) next = Math.max(QUALITY_MIN, t.quality - 0.2);
  else if (t.fast >= EASY_RUN) next = Math.min(QUALITY_MAX, t.quality + 0.1);
  if (next === t.quality) return false;
  t.quality = next; t.cooldown = COOLDOWN_S; t.slow = 0; t.fast = 0;
  return true;
}
