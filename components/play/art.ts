/**
 * components/play/art.ts: how everything in Overlap (/play) is drawn — pixel art, on a grid, with no images on disk.
 *
 * Every piece is first drawn small, one block to one pixel, and then blown up with the smoothing turned off and by a
 * whole number of screen pixels a block, so a block is always a square with hard edges and every block is the same
 * size. A block is the same size on every piece too: the little ones are eight blocks across and the biggest is
 * fifty-eight, which is what makes eleven different things look like one scene instead of eleven drawings.
 *
 * There are no faces. Each piece is the thing it stands for in a conversation — dots, a tick, a heart, a voice note,
 * a photo, a sticker, a call, a video call, a group, a community, and the two bubbles of the logo crossing.
 */
import { RADIUS, TOP, type Kind } from '@/lib/play/engine';
import type { Skin } from '@/lib/play/progress';

export const INK = '#141900';
export const GOLD = '#f2b83a';
const TAU = Math.PI * 2;

/** Game units to a block. Four puts the smallest piece at eight blocks across and the biggest at fifty-eight. */
export const PIXEL = 4;

/** Eleven colours a skin, apart enough to tell the sizes at a glance. */
export const SKIN_COLORS: Readonly<Record<Skin, readonly string[]>> = {
  classic: ['#f1ede2', '#8fd6bd', '#ff9d94', '#ffb867', '#7fb8ff', '#c9a2f5', '#5fc983', '#ff7a55', '#5a80f0', '#8d54db', '#141900'],
  candy: ['#fff4fa', '#a8f0dc', '#ffb3d1', '#ffd98a', '#a6d8ff', '#e2bcff', '#a4eda0', '#ff94a8', '#8fa8ff', '#d58bff', '#4a1f4e'],
  glass: ['#ffffff', '#a4e6d2', '#ffb4ad', '#ffcb91', '#a3ccff', '#d9bcfa', '#8fdcaa', '#ff9d82', '#89a5f7', '#ac80ea', '#3a3f4c'],
  ink: ['#fbfaf6', '#23262e', '#e9e6dc', '#3a3f4b', '#d6d2c4', '#4f5666', '#c2bdab', '#262932', '#efece3', '#33363f', '#0b0c0f'],
  neon: ['#eafff9', '#00e5a0', '#ff4f8b', '#ffb300', '#1fb6ff', '#b56bff', '#5cf23c', '#ff5a36', '#3d63ff', '#a11dff', '#0b0713'],
  gold: ['#fff7df', '#f8e3a8', '#f0c96a', '#ffe9b5', '#e0ab3e', '#fbd98a', '#c98f28', '#f4cf7a', '#b0781c', '#e8bb52', '#241a06'],
};

const rgb = (hex: string): [number, number, number] => { const n = parseInt(hex.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
/** Towards white (k > 0) or black (k < 0). */
export function shade(hex: string, k: number): string {
  const t = k > 0 ? 255 : 0, a = Math.abs(k);
  return `rgb(${rgb(hex).map((c) => Math.round(c + (t - c) * a)).join(',')})`;
}
const isDark = (hex: string): boolean => { const [r, g, b] = rgb(hex); return r * 0.3 + g * 0.59 + b * 0.11 < 110; };
export const faceInk = (skin: Skin, size: number): string => (isDark(SKIN_COLORS[skin][size]) ? '#fff' : INK);

type C = CanvasRenderingContext2D;

/**
 * Where the eyes look and how the piece feels. Kept because the game hands it over every frame; the pixel pieces have
 * no faces, so only `joy` is used, for the glint that runs over a piece just born.
 */
export interface Look {
  lx: number; ly: number;
  blink: number;
  fear: number;
  /** 1 just born, down to 0. */
  joy: number;
  /** Seconds, for what moves by itself. */
  t: number;
}

/* ---------------------------------------------------------------------------------------------- the pixel grid */

/** A small canvas where one unit is one block. Everything below draws into one of these and nothing else. */
class Pix {
  readonly el: HTMLCanvasElement;
  private readonly c: C;
  constructor(readonly w: number, readonly h: number) {
    this.el = document.createElement('canvas');
    this.el.width = w; this.el.height = h;
    this.c = this.el.getContext('2d')!;
  }
  set(x: number, y: number, color: string): void {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    this.c.fillStyle = color; this.c.fillRect(x | 0, y | 0, 1, 1);
  }
  rect(x: number, y: number, w: number, h: number, color: string): void {
    this.c.fillStyle = color; this.c.fillRect(x | 0, y | 0, Math.max(0, w | 0), Math.max(0, h | 0));
  }
  /** A filled circle on the grid, the way a sprite is drawn by hand: whole blocks, nothing half in. */
  disc(cx: number, cy: number, r: number, color: string): void {
    for (let y = Math.floor(cy - r); y <= cy + r; y++) {
      const dy = y + 0.5 - cy, d = r * r - dy * dy;
      if (d < 0) continue;
      const half = Math.sqrt(d);
      this.rect(Math.round(cx - half), y, Math.round(half * 2), 1, color);
    }
  }
  /** The blocks a disc of radius r has and one of radius r-1 has not: its outline, one block thick. */
  ring(cx: number, cy: number, r: number, color: string): void {
    for (let y = Math.floor(cy - r); y <= cy + r; y++) {
      for (let x = Math.floor(cx - r); x <= cx + r; x++) {
        const dx = x + 0.5 - cx, dy = y + 0.5 - cy, d = Math.hypot(dx, dy);
        if (d <= r && d > r - 1) this.set(x, y, color);
      }
    }
  }
  line(x0: number, y0: number, x1: number, y1: number, color: string): void {
    const dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let err = dx - dy, x = x0, y = y0;
    for (;;) {
      this.set(x, y, color);
      if (x === x1 && y === y1) return;
      const e = 2 * err;
      if (e > -dy) { err -= dy; x += sx; }
      if (e < dx) { err += dx; y += sy; }
    }
  }
  /** Every other block, which is how a sprite shades without a third colour. */
  dither(x0: number, y0: number, x1: number, y1: number, color: string, inside: (x: number, y: number) => boolean): void {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if ((x + y) % 2 === 0 && inside(x, y)) this.set(x, y, color);
  }
}

/* ------------------------------------------------------------------------------------------- the eleven pieces */

/** Four steps of one colour: a sprite that uses more than this stops looking drawn and starts looking rendered. */
interface Ramp { lit: string; base: string; dim: string; line: string }
const ramp = (hex: string): Ramp => ({
  lit: shade(hex, isDark(hex) ? 0.42 : 0.3),
  base: hex,
  dim: shade(hex, -0.3),
  line: isDark(hex) ? shade(hex, -0.55) : INK,
});

/** The body every piece shares: a round bubble with its tail, lit from the top left. */
function bubble(p: Pix, cx: number, cy: number, r: number, k: Ramp): void {
  const within = (x: number, y: number): boolean => Math.hypot(x + 0.5 - cx, y + 0.5 - cy) <= r - 1;
  p.disc(cx, cy, r, k.base);
  // The light, the shade and the band of single blocks that joins them.
  p.dither(Math.floor(cx - r), Math.floor(cy - r), Math.ceil(cx + r), Math.ceil(cy), k.lit, (x, y) => within(x, y) && Math.hypot(x + 0.5 - (cx - r * 0.3), y + 0.5 - (cy - r * 0.35)) < r * 0.6);
  p.disc(cx - r * 0.34, cy - r * 0.38, Math.max(1, r * 0.4), k.lit);
  p.dither(Math.floor(cx - r), Math.floor(cy), Math.ceil(cx + r), Math.ceil(cy + r), k.dim, (x, y) => within(x, y) && Math.hypot(x + 0.5 - (cx + r * 0.25), y + 0.5 - (cy + r * 0.3)) > r * 0.66);
  if (r >= 7) p.disc(cx + r * 0.33, cy + r * 0.46, Math.max(1, r * 0.3), k.dim);
  p.ring(cx, cy, r, k.line);
  // The tail, down and to the left, drawn block by block so it keeps the grid.
  if (r >= 5) {
    const tx = Math.round(cx - r * 0.62), ty = Math.round(cy + r * 0.62), n = Math.max(2, Math.round(r * 0.3));
    for (let i = 0; i < n; i++) {
      const w = n - i;
      p.rect(tx - i, ty + i, w, 1, k.dim);
      p.set(tx - i - 1, ty + i, k.line);
      p.set(tx - i + w, ty + i, k.line);
    }
    p.rect(tx - n, ty + n, 1, 1, k.line);
  }
  // One white block, the oldest trick for saying "this is round and shiny".
  if (r >= 4) { p.set(Math.round(cx - r * 0.45), Math.round(cy - r * 0.5), '#fff'); if (r >= 9) p.set(Math.round(cx - r * 0.45) + 1, Math.round(cy - r * 0.5), '#fff'); }
}

/**
 * The mark inside each piece: what that bubble is in a conversation. Each one is drawn block by block, the way a
 * sprite is, and then stamped at a whole number of blocks each, so it stays a drawing and never becomes a shrunk
 * picture of one. `.` leaves the bubble showing, `#` is the ink, `o` the hole a screen or a frame makes, `g` gold.
 * Exported so a test can hold them to their shape: square, one per size, and never wider than the piece they go in.
 */
export const EMBLEM: readonly (readonly string[])[] = [
  // 0 Typing
  ['.....', '.....', '#.#.#', '.....', '.....'],
  // 1 Sent: a tick
  ['....#', '...#.', '#.#..', '.#...', '.....'],
  // 2 Reaction: a heart
  ['.##.##.', '#######', '#######', '#######', '.#####.', '..###..', '...#...'],
  // 3 Voice note: three bars of a waveform
  ['...#...', '.#.#...', '.#.#.#.', '.#.#.#.', '.#.#.#.', '.#.#...', '...#...'],
  // 4 Photo: a frame with a sun and a hill
  ['#######', '#.....#', '#.o...#', '#.....#', '#..#..#', '#.###.#', '#######'],
  // 5 Sticker: a star
  ['...#...', '...#...', '#######', '.#####.', '..###..', '..#.#..', '.##.##.'],
  // 6 Call: a phone, with its earpiece and its button
  ['.#####.', '.#####.', '.#...#.', '.#...#.', '.#...#.', '.#.#.#.', '.#####.'],
  // 7 Video call: the camera
  ['...........', '...........', '.#######...', '.#ooooo#.#.', '.#ooooo###.', '.#ooooo####',
   '.#ooooo###.', '.#######.#.', '...........', '...........', '...........'],
  // 8 Group: two bubbles, one answering the other
  ['...........', '.#####.....', '.#...#.....', '.#...#.....', '.#####.....', '..#...#####',
   '......#...#', '......#...#', '......#####', '.......#...', '...........'],
  // 9 Community: a few of us talking at once
  ['...........', '.####.####.', '.#..#.#..#.', '.####.####.', '..#....#...', '...........',
   '...####....', '...#..#....', '...####....', '....#......', '...........'],
  // 10 Ledger Chat: the two bubbles of the logo, crossing
  ['...........', '.#####.....', '.#...#.....', '.#...ggggg.', '.#####ggggg', '..#..ggggg.',
   '.....ggggg.', '.....ggggg.', '.......gg..', '...........', '...........'],
];

/** Stamp one of those maps inside a piece, as large as it goes in whole blocks and never past the outline. */
function emblem(p: Pix, size: number, cx: number, cy: number, r: number, k: Ramp, ink: string): void {
  const map = EMBLEM[size], n = map.length;
  // A square inside a circle: the mark takes about six tenths of the width, in whole blocks, and never fewer than two
  // a cell — below that the drawing stops being readable and turns into a smudge.
  const step = Math.max(1, Math.round((r * 1.2) / n));
  const x0 = Math.round(cx - (n * step) / 2), y0 = Math.round(cy - (n * step) / 2);
  const hole = shade(k.base, isDark(k.base) ? 0.45 : -0.12);
  for (let y = 0; y < n; y++) {
    const row = map[y];
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      if (ch === '.') continue;
      p.rect(x0 + x * step, y0 + y * step, step, step, ch === '#' ? ink : ch === 'o' ? hole : GOLD);
    }
  }
}


/* --------------------------------------------------------------------------------------------- what gets drawn */

const cache = new Map<string, Pix>();
/** Forget the sprites. They do not depend on the size of the screen, so this is only for a change of skin or style. */
export const clearArt = (): void => cache.clear();

function tile(skin: Skin, size: number): Pix {
  const key = `${skin}:${size}`;
  let p = cache.get(key);
  if (!p) {
    const r = Math.max(4, Math.round(RADIUS[size] / PIXEL));
    const pad = 2, w = (r + pad) * 2;
    p = new Pix(w, w);
    const k = ramp(SKIN_COLORS[skin][size]);
    bubble(p, w / 2, w / 2, r, k);
    emblem(p, size, w / 2, w / 2, r, k, faceInk(skin, size));
    if (size === TOP) p.ring(w / 2, w / 2, r - 1, GOLD);
    cache.set(key, p);
  }
  return p;
}

function special(key: 'gold' | 'spam'): Pix {
  let p = cache.get(key);
  if (!p) {
    const r = 5, w = (r + 2) * 2;
    p = new Pix(w, w);
    if (key === 'gold') {
      const k: Ramp = { lit: '#fff0bf', base: GOLD, dim: '#b47d18', line: INK };
      p.disc(w / 2, w / 2, r, k.base); p.disc(w / 2 - 1, w / 2 - 1, r * 0.55, k.lit);
      p.dither(0, w / 2, w, w, k.dim, (x, y) => Math.hypot(x + 0.5 - w / 2, y + 0.5 - w / 2) <= r - 1);
      p.ring(w / 2, w / 2, r, k.line);
      p.line(w / 2 - 2, w / 2, w / 2 - 1, w / 2 + 1, INK); p.line(w / 2 - 1, w / 2 + 1, w / 2 + 2, w / 2 - 2, INK);
    } else {
      const k: Ramp = { lit: '#ff7b7f', base: '#e5383b', dim: '#8f1f22', line: INK };
      p.disc(w / 2, w / 2, r, k.base);
      for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; p.set(Math.round(w / 2 + Math.cos(a) * (r + 0.5)), Math.round(w / 2 + Math.sin(a) * (r + 0.5)), k.base); }
      p.disc(w / 2 - 1, w / 2 - 1, r * 0.5, k.lit);
      p.ring(w / 2, w / 2, r, k.line);
      p.line(w / 2 - 2, w / 2 - 2, w / 2 + 2, w / 2 + 2, '#fff'); p.line(w / 2 + 2, w / 2 - 2, w / 2 - 2, w / 2 + 2, '#fff');
    }
    cache.set(key, p);
  }
  return p;
}

/**
 * Blow a sprite up by a whole number of screen pixels a block. Letting it land on a half pixel is what turns pixel art
 * into a blurred photograph of pixel art: some blocks come out three pixels wide and the one beside it four.
 */
function blit(c: C, p: Pix, want: number, scale: number): void {
  const block = Math.max(1, Math.round((want * scale) / p.w)) / scale;
  const w = block * p.w;
  c.imageSmoothingEnabled = false;
  c.drawImage(p.el, -w / 2, -w / 2, w, w);
  c.imageSmoothingEnabled = true;
}

export function drawBubble(c: C, kind: Kind, size: number, x: number, y: number, r: number, a: number, scale: number, skin: Skin, l: Look, sx = 1, sy = 1): void {
  c.save();
  c.translate(x, y); c.scale(sx, sy);
  // A quarter turn at a time: any other angle puts the blocks on the diagonal and the grid falls apart.
  c.rotate(Math.round(a / (Math.PI / 2)) * (Math.PI / 2));
  if (kind === 'spam') blit(c, special('spam'), r * 2.2, scale);
  else if (kind === 'gold') blit(c, special('gold'), r * 2.3, scale);
  else {
    const p = tile(skin, size);
    blit(c, p, (r * 2 * p.w) / (p.w - 4), scale);
    // A piece just born catches the light: one bright block that slides across it.
    if (l.joy > 0.02) {
      const u = Math.max(2, (r * 2) / p.w), k = 1 - l.joy;
      c.globalAlpha = Math.min(1, l.joy * 1.6);
      c.fillStyle = '#fff';
      c.fillRect(Math.round((-r * 0.7 + k * r * 1.4) / u) * u, Math.round((-r * 0.5) / u) * u, u, u * 2);
      c.globalAlpha = 1;
    }
  }
  c.restore();
}

/** Two bubbles running into each other and becoming one: squares, so it belongs to the same drawing. */
export function drawCrossing(c: C, from: readonly [number, number, number, number], x: number, y: number, r: number, k: number, color: string): void {
  const e = k * k * (3 - 2 * k), [ax, ay, bx, by] = from;
  const x1 = ax + (x - ax) * e, y1 = ay + (y - ay) * e, x2 = bx + (x - bx) * e, y2 = by + (y - by) * e;
  const u = Math.max(2, Math.round(r / 6));
  const square = (cx: number, cy: number, s: number, col: string): void => {
    c.fillStyle = col;
    c.fillRect(Math.round((cx - s) / u) * u, Math.round((cy - s) / u) * u, Math.round((s * 2) / u) * u, Math.round((s * 2) / u) * u);
  };
  c.globalAlpha = 1 - Math.max(0, k - 0.6) / 0.4;
  square(x1, y1, r * 0.8, color); square(x2, y2, r * 0.8, color);
  square((x1 + x2) / 2, (y1 + y2) / 2, r * 0.5 * (0.4 + e), GOLD);
  c.globalAlpha = 1;
}

/** The logo, centred, `s` units tall, on the grid like everything else. */
export function logo(c: C, s: number, a = '#fff9f2', b = '#c9ccd4'): void {
  const u = Math.max(1, Math.round(s / 12));
  const box = (x: number, y: number, w: number, h: number, col: string): void => { c.fillStyle = col; c.fillRect(Math.round(x * u), Math.round(y * u), w * u, h * u); };
  box(-5, -5, 7, 6, b); box(-5, 1, 2, 1, b);
  box(-2, -1, 7, 6, a); box(3, 5, 2, 1, a);
  box(-2, -1, 3, 2, GOLD);
}
