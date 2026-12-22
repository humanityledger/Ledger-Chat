/**
 * components/play/art.ts: how everything in Overlap (/play) is drawn. Canvas only, no images: eleven
 * bubbles with a face, one for each thing a conversation is made of, the spam, the gold tick, and the gold
 * crossing of the logo when two bubbles become one.
 */
import { RADIUS, TOP, type Kind } from '@/lib/play/engine';
import type { Skin } from '@/lib/play/progress';

export const INK = '#15171c';
export const GOLD = '#f2b83a';
const PORCELAIN = '#f5f4f0';
const TAU = Math.PI * 2;

/** Eleven colours a skin, apart enough to tell the sizes at a glance. */
export const SKIN_COLORS: Readonly<Record<Skin, readonly string[]>> = {
  classic: ['#f1ede2', '#8fd6bd', '#ff9d94', '#ffb867', '#7fb8ff', '#c9a2f5', '#5fc983', '#ff7a55', '#5a80f0', '#8d54db', '#15171c'],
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
const disc = (c: C, x: number, y: number, r: number): void => { c.beginPath(); c.arc(x, y, r, 0, TAU); };

/** The outline: a disc with the small tail of a speech bubble, inside the radius the physics uses. */
function outline(c: C, r: number): void {
  const R = r * 0.985;
  c.beginPath();
  c.arc(0, 0, R, 2.62, 2.08 + TAU, false);
  // The tail, down and to the left.
  c.quadraticCurveTo(-R * 0.62, R * 0.93, -R * 0.82, R * 0.92);
  c.quadraticCurveTo(-R * 0.79, R * 0.74, -R * 0.868, R * 0.497);
  c.closePath();
}

/** The body of a bubble, without its face. Drawn once per size and kept as an image. */
function body(c: C, r: number, color: string, skin: Skin, top: boolean): void {
  outline(c, r);
  const g = c.createRadialGradient(-r * 0.35, -r * 0.45, r * 0.1, 0, 0, r * 1.15);
  if (skin === 'glass') {
    g.addColorStop(0, 'rgba(255,255,255,.9)'); g.addColorStop(0.55, `${color}b8`); g.addColorStop(1, `${color}f2`);
  } else if (skin === 'neon' && !top) {
    g.addColorStop(0, shade(color, -0.72)); g.addColorStop(0.72, shade(color, -0.6)); g.addColorStop(1, shade(color, -0.2));
  } else if (skin === 'gold') {
    g.addColorStop(0, shade(color, 0.55)); g.addColorStop(0.5, color); g.addColorStop(1, shade(color, -0.24));
  } else {
    g.addColorStop(0, shade(color, top ? 0.16 : 0.3)); g.addColorStop(0.55, color); g.addColorStop(1, shade(color, -0.12));
  }
  c.fillStyle = g; c.fill();
  c.save(); c.clip();
  // Light from above, and a darker foot.
  c.lineWidth = Math.max(1.5, r * 0.07);
  c.strokeStyle = 'rgba(255,255,255,.45)'; c.beginPath(); c.arc(0, r * 0.05, r * 0.97, 2.78, 1.9 + TAU); c.stroke(); // open where the tail is
  c.fillStyle = 'rgba(0,0,0,.07)'; c.beginPath(); c.arc(0, 0, r * 1.2, 0, TAU); c.arc(0, -r * 0.16, r, 0, TAU, true); c.fill();
  c.restore();
  c.save(); c.rotate(-0.62); c.fillStyle = 'rgba(255,255,255,.62)'; c.beginPath(); c.ellipse(0, -r * 0.76, r * 0.22, r * 0.075, 0, 0, TAU); c.fill(); c.restore();
  if (skin === 'neon') { c.lineWidth = Math.max(2, r * 0.07); c.strokeStyle = top ? GOLD : color; outline(c, r * 0.96); c.stroke(); }
  if (top) { c.lineWidth = r * 0.05; c.strokeStyle = GOLD; outline(c, r * 0.97); c.stroke(); }
}

const cache = new Map<string, HTMLCanvasElement>();
/** Forget the images when the size of the screen changes. */
export const clearArt = (): void => cache.clear();
function sprite(key: string, r: number, scale: number, draw: (c: C) => void): HTMLCanvasElement {
  const k = `${key}@${scale.toFixed(3)}`;
  let el = cache.get(k);
  if (!el) {
    const half = Math.ceil((r * 1.1 + 2) * scale);
    el = document.createElement('canvas'); el.width = el.height = half * 2;
    const c = el.getContext('2d')!;
    c.translate(half, half); c.scale(scale, scale); draw(c);
    cache.set(k, el);
  }
  return el;
}

export interface Look {
  /** Where the eyes look, -1 to 1. */
  lx: number; ly: number;
  /** 0 open, 1 shut. */
  blink: number;
  /** 0 calm, 1 terrified. */
  fear: number;
  /** 1 just born, down to 0. */
  joy: number;
  /** Seconds, for what moves by itself. */
  t: number;
}

function eyes(c: C, r: number, gap: number, y: number, s: number, ink: string, l: Look): void {
  const open = Math.max(0.08, 1 - l.blink);
  for (const k of [-1, 1]) {
    const x = k * gap * r, yy = y * r;
    if (l.joy > 0.25) { // happy eyes: two arcs
      c.lineWidth = r * 0.075; c.strokeStyle = ink; c.lineCap = 'round'; c.beginPath(); c.arc(x, yy + s * r * 0.45, s * r, Math.PI * 1.12, Math.PI * 1.88); c.stroke();
      continue;
    }
    c.fillStyle = ink; c.beginPath(); c.ellipse(x + l.lx * r * 0.05, yy + l.ly * r * 0.04, s * r * (1 + l.fear * 0.25), s * r * 1.2 * open * (1 + l.fear * 0.3), 0, 0, TAU); c.fill();
    if (open > 0.5) { c.fillStyle = ink === '#fff' ? INK : '#fff'; disc(c, x + l.lx * r * 0.05 - s * r * 0.3, yy + l.ly * r * 0.04 - s * r * 0.42, s * r * 0.34); c.fill(); }
  }
}
function mouth(c: C, r: number, y: number, w: number, ink: string, l: Look): void {
  c.lineCap = 'round'; c.lineWidth = r * 0.075; c.strokeStyle = ink; c.fillStyle = ink;
  const yy = y * r;
  if (l.fear > 0.35) { c.beginPath(); c.ellipse(0, yy + r * 0.05, w * r * 0.42, w * r * 0.55, 0, 0, TAU); c.fill(); return; }
  if (l.joy > 0.25) { c.beginPath(); c.arc(0, yy - r * 0.04, w * r, 0.06 * Math.PI, 0.94 * Math.PI); c.closePath(); c.fill(); return; }
  c.beginPath(); c.arc(0, yy - w * r * 0.6, w * r, 0.22 * Math.PI, 0.78 * Math.PI); c.stroke();
}
const cheeks = (c: C, r: number, y: number, gap: number): void => { c.fillStyle = 'rgba(255,70,90,.2)'; for (const k of [-1, 1]) { c.beginPath(); c.ellipse(k * gap * r, y * r, r * 0.12, r * 0.075, 0, 0, TAU); c.fill(); } };
function star(c: C, x: number, y: number, r: number): void {
  c.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, k = i % 2 ? r * 0.48 : r; c.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k); }
  c.closePath();
}
function heart(c: C, x: number, y: number, s: number): void {
  c.beginPath(); c.moveTo(x, y + s * 0.9);
  c.bezierCurveTo(x - s * 1.5, y - s * 0.2, x - s * 0.75, y - s * 1.15, x, y - s * 0.35);
  c.bezierCurveTo(x + s * 0.75, y - s * 1.15, x + s * 1.5, y - s * 0.2, x, y + s * 0.9); c.closePath();
}
const tick = (c: C, x: number, y: number, s: number): void => { c.beginPath(); c.moveTo(x - s, y); c.lineTo(x - s * 0.25, y + s * 0.7); c.lineTo(x + s, y - s * 0.75); };

const B1 = 'M27 14.5H51A12 12 0 0 1 63 26.5V40.5A12 12 0 0 1 51 52.5H39.5L26.27 62.2Q24.5 63.5 25.25 61.43L28.5 52.5H27A12 12 0 0 1 15 40.5V26.5A12 12 0 0 1 27 14.5Z';
const B2 = 'M49 36.5H73A12 12 0 0 1 85 48.5V62.5A12 12 0 0 1 73 74.5H71.5L74.75 83.43Q75.5 85.5 73.73 84.2L60.5 74.5H49A12 12 0 0 1 37 62.5V48.5A12 12 0 0 1 49 36.5Z';
/** The logo, centred, `s` units tall. */
export function logo(c: C, s: number, a = PORCELAIN, b = '#c9ccd4'): void {
  c.save(); c.scale(s / 76, s / 76); c.translate(-50, -50);
  const p1 = new Path2D(B1), p2 = new Path2D(B2);
  c.fillStyle = b; c.fill(p2); c.fillStyle = a; c.fill(p1);
  c.clip(p1);
  const g = c.createLinearGradient(37, 36, 63, 62); g.addColorStop(0, '#f5d57f'); g.addColorStop(0.5, '#ddab3d'); g.addColorStop(1, '#b27e1b');
  c.fillStyle = g; c.fill(p2); c.restore();
}

/** The face and what makes each size itself, at radius r around 0,0. */
function face(c: C, size: number, r: number, ink: string, l: Look, colors: readonly string[]): void {
  c.lineJoin = 'round';
  switch (size) {
    case 0: // Typing: three dots that wait their turn; the outer two are the eyes
      for (let i = 0; i < 3; i++) {
        const up = Math.max(0, Math.sin(l.t * 5 - i * 0.9)) * r * 0.16 * (1 - l.fear);
        c.fillStyle = ink; c.beginPath(); c.ellipse((i - 1) * r * 0.42 + l.lx * r * 0.06, -up + r * 0.02, r * 0.14, r * 0.14 * (i === 1 ? 1 : Math.max(0.2, 1 - l.blink)), 0, 0, TAU); c.fill();
      }
      return;
    case 1: // Sent: it smiles with a tick
      eyes(c, r, 0.34, -0.18, 0.115, ink, l);
      if (l.fear > 0.35) { mouth(c, r, 0.3, 0.2, ink, l); return; }
      c.strokeStyle = ink; c.lineWidth = r * 0.12; c.lineCap = 'round'; tick(c, 0, r * 0.3, r * 0.24); c.stroke();
      return;
    case 2: // Reaction: hearts for eyes
      c.fillStyle = '#e02447';
      for (const k of [-1, 1]) { const b = 1 + Math.sin(l.t * 6) * 0.07; heart(c, k * r * 0.33, -r * 0.14, r * 0.19 * b * (1 - l.blink * 0.5)); c.fill(); }
      mouth(c, r, 0.34, 0.2, ink, l);
      return;
    case 3: { // Voice note: the mouth is the sound wave
      eyes(c, r, 0.34, -0.26, 0.105, ink, l);
      c.fillStyle = ink;
      for (let i = -3; i <= 3; i++) { const h = r * (0.09 + 0.17 * Math.abs(Math.sin(l.t * 7 + i * 1.3)) * (1 - Math.abs(i) * 0.16)); c.beginPath(); c.roundRect(i * r * 0.15 - r * 0.04, r * 0.24 - h, r * 0.08, h * 2, r * 0.04); c.fill(); }
      return;
    }
    case 4: { // Photo: a camera with one big eye
      c.fillStyle = 'rgba(255,255,255,.95)'; disc(c, 0, -r * 0.08, r * 0.42); c.fill();
      c.fillStyle = shade(colors[4], -0.45); disc(c, l.lx * r * 0.09, -r * 0.08 + l.ly * r * 0.08, r * 0.27); c.fill();
      c.fillStyle = INK; disc(c, l.lx * r * 0.12, -r * 0.08 + l.ly * r * 0.1, r * (0.15 + l.fear * 0.05)); c.fill();
      c.fillStyle = '#fff'; disc(c, l.lx * r * 0.12 - r * 0.09, -r * 0.2 + l.ly * r * 0.1, r * 0.06); c.fill();
      if (l.blink > 0.3 || l.joy > 0.25) { c.save(); disc(c, 0, -r * 0.08, r * 0.43); c.clip(); c.fillStyle = colors[4]; c.fillRect(-r, -r * 0.52, r * 2, r * 0.88 * Math.max(l.blink, l.joy > 0.25 ? 0.42 : 0)); c.restore(); }
      c.fillStyle = GOLD; disc(c, r * 0.52, -r * 0.55, r * 0.09); c.fill();
      mouth(c, r, 0.56, 0.16, ink, l);
      return;
    }
    case 5: // Sticker: star glasses
      c.fillStyle = GOLD; c.strokeStyle = INK; c.lineWidth = r * 0.055;
      for (const k of [-1, 1]) { star(c, k * r * 0.34, -r * 0.14, r * 0.32); c.fill(); c.stroke(); }
      c.beginPath(); c.moveTo(-r * 0.07, -r * 0.16); c.lineTo(r * 0.07, -r * 0.16); c.stroke();
      c.fillStyle = 'rgba(255,255,255,.75)'; for (const k of [-1, 1]) { disc(c, k * r * 0.34 - r * 0.07 + l.lx * r * 0.04, -r * 0.2, r * 0.05); c.fill(); }
      mouth(c, r, 0.36, 0.22, ink, l);
      return;
    case 6: // Call: a headset
      c.strokeStyle = ink; c.lineWidth = r * 0.1; c.lineCap = 'round'; c.beginPath(); c.arc(0, -r * 0.06, r * 0.74, Math.PI * 1.06, Math.PI * 1.94); c.stroke();
      c.fillStyle = ink; for (const k of [-1, 1]) { c.beginPath(); c.roundRect(k * r * 0.76 - r * 0.12, -r * 0.24, r * 0.24, r * 0.42, r * 0.11); c.fill(); }
      c.lineWidth = r * 0.055; c.beginPath(); c.moveTo(r * 0.74, r * 0.16); c.quadraticCurveTo(r * 0.68, r * 0.5, r * 0.3, r * 0.5); c.stroke(); c.fillStyle = GOLD; disc(c, r * 0.28, r * 0.5, r * 0.075); c.fill();
      eyes(c, r, 0.28, -0.12, 0.1, ink, l); cheeks(c, r, 0.1, 0.44); mouth(c, r, 0.26, 0.19, ink, l);
      return;
    case 7: { // Video call: in the frame, recording
      c.strokeStyle = 'rgba(255,255,255,.9)'; c.lineWidth = r * 0.055; c.lineCap = 'round';
      for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { c.beginPath(); c.moveTo(sx * r * 0.62, sy * r * 0.34); c.lineTo(sx * r * 0.62, sy * r * 0.54); c.lineTo(sx * r * 0.42, sy * r * 0.54); c.stroke(); }
      if (l.t % 1.4 < 0.9) { c.fillStyle = '#fff'; disc(c, 0, -r * 0.66, r * 0.07); c.fill(); }
      eyes(c, r, 0.25, -0.1, 0.095, ink, l); cheeks(c, r, 0.1, 0.4); mouth(c, r, 0.25, 0.18, ink, l);
      return;
    }
    case 8: // Group: three heads in one bubble
      for (const [x, y, s, k] of [[-0.42, 0.06, 0.34, 2], [0.42, 0.06, 0.34, 3], [0, -0.14, 0.42, 0]] as const) {
        c.save(); c.translate(x * r, y * r); c.fillStyle = colors[k]; disc(c, 0, 0, s * r); c.fill(); c.lineWidth = r * 0.03; c.strokeStyle = 'rgba(0,0,0,.18)'; c.stroke();
        eyes(c, s * r, 0.32, -0.08, 0.13, INK, { ...l, t: l.t + x }); mouth(c, s * r, 0.36, 0.24, INK, l); c.restore();
      }
      return;
    case 9: { // Community: a crowd around one face
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * TAU, hop = Math.max(0, Math.sin(l.t * 5 + i * 2.1)) * r * 0.035;
        c.fillStyle = colors[i % 8]; disc(c, Math.cos(a) * (r * 0.78 - hop), Math.sin(a) * (r * 0.78 - hop), r * 0.12); c.fill();
        c.fillStyle = INK; for (const k of [-1, 1]) { disc(c, Math.cos(a) * (r * 0.78 - hop) + k * r * 0.04, Math.sin(a) * (r * 0.78 - hop) - r * 0.01, r * 0.016); c.fill(); }
      }
      c.fillStyle = GOLD; c.beginPath(); c.moveTo(-r * 0.26, -r * 0.3); c.lineTo(-r * 0.3, -r * 0.55); c.lineTo(-r * 0.13, -r * 0.42); c.lineTo(0, -r * 0.6); c.lineTo(r * 0.13, -r * 0.42); c.lineTo(r * 0.3, -r * 0.55); c.lineTo(r * 0.26, -r * 0.3); c.closePath(); c.fill();
      eyes(c, r, 0.24, -0.08, 0.09, ink, l); cheeks(c, r, 0.1, 0.38); mouth(c, r, 0.24, 0.18, ink, l);
      return;
    }
    default: // Ledger Chat
      logo(c, r * 1.12);
      for (const [x, y] of [[-0.3, -0.42], [0.2, 0.12]]) { c.save(); c.translate(x * r + (x < 0 ? r * 0.08 : r * 0.06), y * r + (x < 0 ? 0.08 : 0.05) * r); eyes(c, r * 0.42, 0.32, 0, 0.12, INK, l); c.restore(); }
  }
}

/** One bubble at x, y. sx and sy squash it. */
export function drawBubble(c: C, kind: Kind, size: number, x: number, y: number, r: number, a: number, scale: number, skin: Skin, l: Look, sx = 1, sy = 1): void {
  const colors = SKIN_COLORS[skin];
  c.save(); c.translate(x, y); c.scale(sx, sy); c.rotate(a);
  if (kind === 'spam') {
    const img = sprite('spam', 21, scale, (q) => {
      q.beginPath(); for (let i = 0; i < 24; i++) { const k = i % 2 ? 0.86 : 1.02, t = (i / 24) * TAU; q.lineTo(Math.cos(t) * 21 * k, Math.sin(t) * 21 * k); } q.closePath();
      q.fillStyle = '#e5383b'; q.fill(); q.fillStyle = 'rgba(0,0,0,.14)'; q.beginPath(); q.arc(0, 0, 21, 0.2, Math.PI - 0.2); q.fill();
    });
    const h = img.width / 2 / scale * (r / 21); c.drawImage(img, -h, -h, h * 2, h * 2);
    c.strokeStyle = '#fff'; c.lineWidth = r * 0.13; c.lineCap = 'round'; // cross brows
    c.beginPath(); c.moveTo(-r * 0.52, -r * 0.4); c.lineTo(-r * 0.16, -r * 0.2); c.moveTo(r * 0.52, -r * 0.4); c.lineTo(r * 0.16, -r * 0.2); c.stroke();
    c.fillStyle = '#fff'; for (const k of [-1, 1]) { disc(c, k * r * 0.3 + l.lx * r * 0.06, r * 0.02, r * 0.13); c.fill(); }
    c.beginPath(); c.moveTo(-r * 0.28, r * 0.46); c.lineTo(-r * 0.1, r * 0.34); c.lineTo(r * 0.08, r * 0.46); c.lineTo(r * 0.28, r * 0.34); c.lineWidth = r * 0.1; c.stroke();
    c.restore(); return;
  }
  if (kind === 'gold') {
    const g = c.createRadialGradient(-r * 0.3, -r * 0.4, r * 0.1, 0, 0, r); g.addColorStop(0, '#fff0bf'); g.addColorStop(0.55, '#f0b93e'); g.addColorStop(1, '#b47d18');
    c.fillStyle = g; disc(c, 0, 0, r * 0.98); c.fill(); c.lineWidth = r * 0.1; c.strokeStyle = '#fff3cf'; disc(c, 0, 0, r * 0.88); c.stroke();
    c.strokeStyle = INK; c.lineWidth = r * 0.2; c.lineCap = 'round'; c.lineJoin = 'round'; tick(c, 0, r * 0.02, r * 0.4); c.stroke();
    c.restore(); return;
  }
  const full = RADIUS[size];
  const img = sprite(`${skin}${size}`, full, scale, (q) => body(q, full, colors[size], skin, size === TOP));
  const h = (img.width / 2 / scale) * (r / full);
  c.drawImage(img, -h, -h, h * 2, h * 2);
  face(c, size, r, skin === 'neon' ? '#fff' : faceInk(skin, size), l, colors);
  c.restore();
}

/** Two bubbles becoming one: they cross, and where they cross it is gold. k goes from 0 to 1. */
export function drawCrossing(c: C, from: readonly [number, number, number, number], x: number, y: number, r: number, k: number, color: string): void {
  const e = k * k * (3 - 2 * k), [ax, ay, bx, by] = from;
  const x1 = ax + (x - ax) * e, y1 = ay + (y - ay) * e, x2 = bx + (x - bx) * e, y2 = by + (y - by) * e;
  c.globalAlpha = 1 - Math.max(0, k - 0.6) / 0.4;
  c.fillStyle = color; disc(c, x1, y1, r); c.fill(); disc(c, x2, y2, r); c.fill();
  c.save(); disc(c, x1, y1, r); c.clip(); c.fillStyle = GOLD; disc(c, x2, y2, r); c.fill(); c.restore();
  c.globalAlpha = 1;
}
