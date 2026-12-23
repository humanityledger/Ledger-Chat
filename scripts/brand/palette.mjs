/**
 * scripts/brand/palette.mjs: the colours of Ledger Chat since 23 December 2026, and how an older colour becomes one of
 * them (docs/design/BRAND.md).
 *
 * Paper, Ink, Lime, Lime tint and the four greys are the published palette of Aztec Network (https://aztec.network/media,
 * read on 23 December 2026). Everything else here is derived from it: a grey is a point of the line that goes from Ink to
 * Paper through those four greys, chosen so its contrast on Paper is the one the old grey had on white. That is why
 * nothing that could be read before is harder to read now.
 */
export const PAPER = '#fff9f2', INK = '#141900', LIME = '#c8fa00', LIME_TINT = '#faffe6';
export const GREY = { 50: '#e8e8e6', 100: '#b6b8b0', 200: '#93958a', 300: '#626554' };
/** Derived. Lime on Ink reads 14:1; lime on Paper does not read, so words and signs on Paper use these. */
export const LIME_SOFT = '#ecffa8', OK = '#3d6b00', OK_LIT = '#6f9400';

export const rgb = (h) => { let s = h.replace('#', ''); if (s.length <= 4) s = [...s].map((c) => c + c).join(''); return [0, 2, 4].map((i) => parseInt(s.slice(i, i + 2), 16)); };
export const hex = (c) => '#' + c.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('');
const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
export const lum = (c) => { const [r, g, b] = (typeof c === 'string' ? rgb(c) : c).map(lin); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
/** OKLCH: lightness 0-1, chroma, hue in degrees. */
export function lch(c) {
  const [r, g, b] = (typeof c === 'string' ? rgb(c) : c).map(lin), l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [L, Math.hypot(A, B), ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360];
}
/** The twelve tones of the line from Paper to Ink. The five between the greys are derived; nothing else is grey here. */
export const TONES = { paper: PAPER, canvas: '#f9f3ea', subtle: '#f2ede4', line: GREY[50], edge: '#d3d4ce', 100: GREY[100], 200: GREY[200], hint: '#757869', 300: GREY[300], 2: '#4b4f3b', hover: '#292e17', ink: INK };
const LADDER = Object.values(TONES).map((c) => ({ c, r: contrast(PAPER, c) }));
/** The tone with this contrast on Paper, and never one that falls under 4.5 or 3 when the old one did not. */
export function neutral(ratio) {
  const best = LADDER.map((t) => ({ ...t, d: Math.abs(Math.log(t.r / ratio)) })).sort((p, q) => p.d - q.d), floor = ratio >= 4.5 ? 4.5 : ratio >= 3 ? Math.min(ratio, 3) - 0.12 : 0;
  return best.find((t) => t.r >= floor).c;
}
/** Colours that are somebody else's, or that mean one thing everywhere, and stay as they are. */
export const KEEP = new Set(['#2775ca', '#627eea', '#0052ff', '#d4ff28', '#25d366', '#c8fa00', '#efb543', '#ddab3d']);
const OURS = new Set([...Object.values(TONES), LIME, LIME_TINT, LIME_SOFT, OK, OK_LIT, '#5b6f00', '#3f4d00', '#1c220a', '#333922']);

/** An old colour, as the new one. Reds, oranges, golds and pinks say things and stay. */
export function turn(c) {
  const h = c.toLowerCase(), full = hex(rgb(h)); if (KEEP.has(full) || OURS.has(full)) return full;
  const [L, C, H] = lch(full), ratio = contrast('#ffffff', full);
  if (L > 0.93 && C > 0.0095 && H >= 125 && H <= 325) return LIME_TINT; // the faint blues and greens behind things
  if (C < 0.036 || (C < 0.05 && L < 0.45 && H > 200 && H < 320)) { if (C > 0.007 && (H < 130 || H > 330)) return full; return neutral(ratio); }
  if (H >= 215 && H <= 325) return L > 0.86 ? LIME_TINT : L > 0.62 ? GREY[100] : L > 0.56 ? GREY[300] : INK; // blues and violets
  if (H >= 125 && H < 215) return L > 0.9 ? LIME_TINT : L > 0.8 ? LIME_SOFT : L > 0.62 ? OK_LIT : L > 0.3 ? OK : INK; // greens and teals
  return full;
}
/** The ramps of Tailwind, by its own steps. */
const steps = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950], ramp = (...v) => Object.fromEntries(steps.map((s, i) => [s, v[i]]));
export const NEUTRALS = ramp(TONES.canvas, TONES.subtle, TONES.line, TONES.edge, GREY[200], TONES.hint, GREY[300], TONES[2], TONES.hover, INK, INK);
export const ACCENT = ramp(LIME_TINT, '#f4ffcc', LIME_SOFT, '#dcfd5c', LIME, '#5b6f00', '#3f4d00', '#2e3800', '#222a00', INK, INK);
export const GREENS = ramp(LIME_TINT, '#f4ffcc', LIME_SOFT, '#cdee5a', '#9cc21a', OK_LIT, OK, '#335a00', '#284700', '#1e3500', INK);
for (const r of [NEUTRALS, ACCENT, GREENS]) for (const c of Object.values(r)) OURS.add(c); // a step of a ramp is already ours
