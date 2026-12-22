/**
 * lib/ui/liquid.ts: the physics and the optics of the glass drop (22 Dec 2026), without the DOM.
 *
 * components/ui/GlassTabs.tsx draws one drop under the open tab of every tab bar in Ledger Chat. Here is
 * how it moves (a damped spring, stretched along its way by its own speed), where it lands, and how it
 * bends what is under it. Pure, so all of it is unit-tested (test/unit/ui/liquid.test.ts).
 */

export interface Spring { x: number; v: number }

/** Things that travel (the same "glide" as lib/ui/springs.ts), and the tighter one that follows a finger. */
export const GLIDE = { k: 460, c: 27 } as const;
export const FOLLOW = { k: 1500, c: 62 } as const;

const STEP = 1 / 240;
/** A tab in the background comes back with a long gap: the drop goes on from where it was, never flies off. */
const MAX_DT = 1 / 20;

/** Moves the spring by dt seconds, in small fixed steps: the same path at 30, 60 or 120 frames a second. */
export function advance(s: Spring, target: number, dt: number, { k, c }: { k: number; c: number } = GLIDE): void {
  let left = Math.min(Math.max(dt, 0), MAX_DT);
  while (left > 1e-6) {
    const h = Math.min(STEP, left);
    s.v += (k * (target - s.x) - c * s.v) * h;
    s.x += s.v * h;
    left -= h;
  }
}

/** Close enough to stop drawing: a tenth of a pixel, and slower than two pixels a second. */
export const settled = (s: Spring, target: number, eps = 0.1): boolean => Math.abs(s.x - target) < eps && Math.abs(s.v) < eps * 20;

/** How much a drop stretches along its way and thins across it at a speed in px/s. Its area barely changes. */
export const MAX_STRETCH = 0.2;
export function stretch(speed: number): { along: number; across: number } {
  const a = MAX_STRETCH * (1 - Math.exp(-Math.abs(speed) / 1400));
  return { along: 1 + a, across: 1 - a * 0.6 };
}

export interface Box { x: number; y: number; w: number; h: number }
export type Axis = 'x' | 'y';

const mid = (b: Box, axis: Axis) => (axis === 'x' ? b.x + b.w / 2 : b.y + b.h / 2);

/** The tab whose middle is nearest to a point along the bar; -1 when there are none. */
export function nearest(boxes: readonly Box[], at: number, axis: Axis = 'x'): number {
  let best = -1;
  let d = Infinity;
  boxes.forEach((b, i) => { const e = Math.abs(mid(b, axis) - at); if (e < d) { d = e; best = i; } });
  return best;
}

/** The drop with its middle at a point along the bar: between two tabs it takes a size between theirs. */
export function boxAlong(boxes: readonly Box[], at: number, axis: Axis = 'x'): Box | null {
  if (!boxes.length) return null;
  const list = [...boxes].sort((a, b) => mid(a, axis) - mid(b, axis));
  const c = Math.min(Math.max(at, mid(list[0], axis)), mid(list[list.length - 1], axis));
  let i = 0;
  while (i < list.length - 2 && mid(list[i + 1], axis) < c) i++;
  const a = list[i];
  const b = list[i + 1] ?? a;
  const span = mid(b, axis) - mid(a, axis);
  const t = span > 0 ? (c - mid(a, axis)) / span : 0;
  const mix = (p: number, q: number) => p + (q - p) * t;
  const w = mix(a.w, b.w);
  const h = mix(a.h, b.h);
  return axis === 'x' ? { x: c - w / 2, y: mix(a.y, b.y), w, h } : { x: mix(a.x, b.x), y: c - h / 2, w, h };
}

/** The copy of the bar inside the drop, enlarged m times about the drop's middle. */
export function magnifier(b: Box, m: number): string {
  const x = b.w / 2 - (b.x + b.w / 2) * m;
  const y = b.h / 2 - (b.y + b.h / 2) * m;
  return `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) scale(${m.toFixed(4)})`;
}

/** Signed distance from a point to the edge of a rounded box centred on 0 (negative inside). */
export function edgeDistance(px: number, py: number, hw: number, hh: number, r: number): number {
  const qx = Math.abs(px) - hw + r;
  const qy = Math.abs(py) - hh + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
}

export interface LensMap { width: number; height: number; scale: number; data: Uint8ClampedArray }

/**
 * Where each pixel of the lens looks, for an SVG feDisplacementMap: red moves the look sideways, green
 * up and down, 128 is "straight on". The middle enlarges by `zoom`; in the last `bezel` pixels the
 * glass curves and bends the light in more and more, as at the edge of a drop.
 */
export function lensMap(width: number, height: number, radius: number, { zoom = 1.14, bezel = 14, bend = 6 }: { zoom?: number; bezel?: number; bend?: number } = {}): LensMap {
  const w = Math.max(2, Math.round(width));
  const h = Math.max(2, Math.round(height));
  const hw = w / 2;
  const hh = h / 2;
  const r = Math.min(radius, hw, hh);
  const pull = 1 / zoom - 1;
  const off = new Float32Array(w * h * 2);
  let max = 1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const px = x + 0.5 - hw;
      const py = y + 0.5 - hh;
      let dx = px * pull;
      let dy = py * pull;
      const d = edgeDistance(px, py, hw, hh, r);
      if (d > -bezel && d < 1) {
        const t = Math.min(1, 1 + d / bezel);
        // Nothing where the bezel begins, all of it at the rim. Never steeper than one pixel per pixel (bend
        // under half the bezel), or the picture would tear.
        const f = Math.min(bend, bezel / 2) * t * t;
        const nx = edgeDistance(px + 0.5, py, hw, hh, r) - edgeDistance(px - 0.5, py, hw, hh, r);
        const ny = edgeDistance(px, py + 0.5, hw, hh, r) - edgeDistance(px, py - 0.5, hw, hh, r);
        const n = Math.hypot(nx, ny) || 1;
        dx -= (nx / n) * f;
        dy -= (ny / n) * f;
      }
      const i = (y * w + x) * 2;
      off[i] = dx;
      off[i + 1] = dy;
      max = Math.max(max, Math.abs(dx), Math.abs(dy));
    }
  }
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0, o = 0; i < off.length; i += 2, o += 4) {
    data[o] = 127.5 + (off[i] / max) * 127.5;
    data[o + 1] = 127.5 + (off[i + 1] / max) * 127.5;
    data[o + 2] = 128;
    data[o + 3] = 255;
  }
  return { width: w, height: h, scale: max * 2, data };
}
