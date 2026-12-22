/**
 * The arithmetic of the iPhone Duo section (components/landing/site/DuoFold.tsx), apart from the
 * component so it is tested on its own (test/unit/landing/devices.test.ts).
 */
import { DUO_FOLD } from '@/lib/landing/devices';

export type PostureId = 'closed' | 'half' | 'open';

/**
 * Scroll progress through the section (0 … 1) to fold angle: held closed for the first tenth,
 * held open for the last sixth, and an ease in and out between, so the phone settles at each end.
 */
export function foldAngle(p: number): number {
  const a = Math.min(1, Math.max(0, (p - 0.1) / 0.74));
  return a * a * (3 - 2 * a) * DUO_FOLD.last;
}

/** The posture a reader sees at an angle: closed below 30 degrees, open from 150. */
export function postureOf(angle: number): PostureId {
  return angle < 30 ? 'closed' : angle < 150 ? 'half' : 'open';
}

/**
 * Frame indices from coarse to fine: both ends first, then every 30th, 10th, 4th and 2nd frame,
 * then, on a fast connection only, the rest. Until a frame arrives its nearest neighbour stands in.
 * Each index appears once.
 */
export function loadOrder(n: number, all = true): number[] {
  const out: number[] = [];
  const seen = new Set<number>();
  const add = (i: number) => {
    if (!seen.has(i)) {
      seen.add(i);
      out.push(i);
    }
  };
  for (const step of [Math.max(1, n - 1), 30, 10, 4, 2, ...(all ? [1] : [])]) {
    for (let i = 0; i < n; i += step) add(i);
    add(n - 1);
  }
  return out;
}

/**
 * Frames fetched before the reader scrolls: both ends and one every 30 degrees, the first of loadOrder.
 * The rest (10 MB) wait for the first scroll, touch or key: the section is near the top of the page, and
 * they were competing with the picture and the code of the first screen (22 Dec 2026).
 */
export const EAGER_FRAMES = 7;

/** Whether to fetch every frame: not when the reader asked to save data or the link is slow. */
export function fetchEveryFrame(conn: { saveData?: boolean; effectiveType?: string } | undefined): boolean {
  if (!conn) return true;
  return !conn.saveData && !/(^|-)(2g|3g)$/.test(conn.effectiveType ?? '');
}

/**
 * The frame to show for a fractional frame index `f`: the nearest one that `have(i)` says is there,
 * or -1 if none is. One render, never a blend of two: a crossfade of two renders a few degrees
 * apart shows two phones (9 December 2026), and with one render every degree the steps are finer
 * than the eye follows. On a tie the frame in the direction of travel (`dir`) wins.
 */
export function nearestFrame(f: number, n: number, have: (i: number) => boolean, dir = 0): number {
  if (n <= 0) return -1;
  const x = Math.max(0, Math.min(n - 1, f));
  let best = -1;
  let bestD = Infinity;
  const c = Math.round(x);
  for (let d = 0; d < n; d++) {
    for (const i of d === 0 ? [c] : [c - d, c + d]) {
      if (i < 0 || i >= n || !have(i)) continue;
      const di = Math.abs(i - x);
      if (di < bestD - 1e-9 || (Math.abs(di - bestD) <= 1e-9 && dir !== 0 && Math.sign(i - best) === Math.sign(dir))) {
        best = i;
        bestD = di;
      }
    }
    // Every frame further out is at least d + 0.5 away.
    if (best >= 0 && bestD < d + 0.5) break;
  }
  return best;
}

/**
 * The resolution to decode the frames at (decoded pixels per frame pixel, at most 1): the largest
 * scale at which the stage ever shows the phone, plus a little, so a frame is never enlarged after
 * decoding and never decoded far larger than it is drawn. On a phone screen this keeps the decoded
 * frames (and the memory they hold) at the size of the stage.
 */
export function decodeScale(boxes: readonly Box[], W: number, H: number, fw: number, fh: number): number {
  const n = boxes.length;
  let need = 0;
  for (let i = 0; i < n; i += Math.max(1, Math.floor(n / 36))) need = Math.max(need, stageScale(i, boxes, W, H, fw, fh));
  need = Math.max(need, stageScale(n - 1, boxes, W, H, fw, fh));
  return Math.min(1, need * 1.08);
}

/** The phone in a frame, without its shadow: left, top, right, bottom, as fractions of the frame. */
export type Box = readonly [number, number, number, number];

/** The phone's box at a fractional frame index, between renders. */
export function boxAt(at: number, boxes: readonly Box[]): Box {
  const n = boxes.length;
  const i = Math.max(0, Math.min(n - 1, Math.floor(at)));
  const j = Math.min(n - 1, i + 1);
  const t = Math.min(1, Math.max(0, at - i));
  const a = boxes[i];
  const b = boxes[j];
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, a[3] + (b[3] - a[3]) * t];
}

/** The largest scale (stage pixels per frame pixel) at which a box fills `fill` of a W x H stage. */
export function fitScale(b: Box, W: number, H: number, fw: number, fh: number, fill: number): number {
  return Math.min((W * fill) / ((b[2] - b[0]) * fw), (H * fill) / ((b[3] - b[1]) * fh));
}

/**
 * The scale of the phone on the stage at a fractional frame index. It moves smoothly from the size
 * that fits the closed half of the fold (including the moment the near half points at the camera
 * and looks largest) to the size that fits the open phone, and never beyond what fits the frame
 * at hand: on a tall phone screen the closed phone is shown large and the open one fits the width;
 * on a wide screen the phone hardly changes size.
 */
export function stageScale(at: number, boxes: readonly Box[], W: number, H: number, fw: number, fh: number, fill = 0.88): number {
  const n = boxes.length;
  let closed = Infinity;
  for (let i = 0; i <= Math.floor((n - 1) / 2); i++) closed = Math.min(closed, fitScale(boxes[i], W, H, fw, fh, fill));
  const open = fitScale(boxes[n - 1], W, H, fw, fh, fill);
  const t = Math.min(1, Math.max(0, at / (n - 1)));
  const e = t * t * (3 - 2 * t);
  return Math.min(closed + (open - closed) * e, fitScale(boxAt(at, boxes), W, H, fw, fh, fill));
}

/**
 * The fold shown on screen eases towards the fold the scroll asks for, so a jump of the wheel or a
 * flick on a touch screen still turns the phone through every render in between instead of
 * skipping. `dt` in seconds; a time constant of 90 ms, and the angle lands exactly once it is
 * within a twentieth of a degree.
 */
export function glide(shown: number, target: number, dt: number, tau = 0.09): number {
  const d = target - shown;
  if (Math.abs(d) < 0.05 || !(dt > 0)) return target;
  return shown + d * (1 - Math.exp(-Math.min(dt, 0.1) / tau));
}

/**
 * How many decoded frames to keep: about `cap` bytes of pixels (240 MB, or 120 MB on iPhone, iPad
 * and devices with little memory: see `memoryCap`), never fewer than 12 (two degrees of slack around
 * the fold on screen) nor more than 60.
 */
export function decodeBudget(w: number, h: number, cap = 240e6): number {
  const bytes = Math.max(1, w * h * 4);
  return Math.max(12, Math.min(60, Math.floor(cap / bytes)));
}

/**
 * The pixel memory the section may hold: half on iOS and iPadOS (WebKit ends a tab that holds too
 * many decoded images) and on devices that report 4 GB or less.
 */
export function memoryCap(nav: { userAgent?: string; maxTouchPoints?: number; deviceMemory?: number } | undefined): number {
  if (!nav) return 240e6;
  const ua = nav.userAgent ?? '';
  const ios = /iP(hone|ad|od)/.test(ua) || (/Macintosh/.test(ua) && (nav.maxTouchPoints ?? 0) > 1);
  const small = typeof nav.deviceMemory === 'number' && nav.deviceMemory <= 4;
  return ios || small ? 120e6 : 240e6;
}

/** How many frames to fetch at once: six on a good link (HTTP/2 carries them together), three on a slow one. */
export function fetchLanes(all: boolean): number {
  return all ? 6 : 3;
}
