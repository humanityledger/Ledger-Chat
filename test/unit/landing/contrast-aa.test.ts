/**
 * Deep pass 21 Dec 2026, Stage 4: text colours meet WCAG AA (4.5:1) on the surfaces they sit on, computed from the CSS
 * itself so a later edit cannot drift below the line unnoticed.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';

const lum = (h: string) => {
  const n = parseInt(h.slice(1), 16);
  return [16, 8, 0]
    .map((s) => ((n >> s) & 255) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
    .reduce((a, c, i) => a + c * [0.2126, 0.7152, 0.0722][i], 0);
};
const ratio = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

const tokens = fs.readFileSync('app/ledger-tokens.css', 'utf8');
const site = fs.readFileSync('components/landing/site/site.module.css', 'utf8');
const im = fs.readFileSync('components/landing/site/immersive.module.css', 'utf8');
const pick = (src: string, re: RegExp) => { const m = src.match(re); if (!m) throw new Error(`not found: ${re}`); return m[1]; };

describe('AA contrast', () => {
  it('--hl-ink-3 on white, wash and the app grey', () => {
    const ink3 = pick(tokens, /--hl-ink-3:\s*(#[0-9a-f]{6})/i);
    for (const bg of ['#ffffff', '#f7f8fa', '#eff1f4']) expect(ratio(ink3, bg), bg).toBeGreaterThanOrEqual(4.5);
  });
  it('landing --ink-3, used by the search hint and the composer field', () => {
    const ink3 = pick(site, /--ink-3:\s*(#[0-9a-f]{6})/i);
    for (const bg of ['#ffffff', '#f7f8fa', '#f2f4f7']) expect(ratio(ink3, bg), bg).toBeGreaterThanOrEqual(4.5);
    expect(site).toMatch(/\.search \{[^}]*color: var\(--ink-3\);/);
    expect(site).toMatch(/\.cField \{[^}]*color: var\(--ink-3\);/);
  });
  it('the done step number and the gold level label', () => {
    expect(ratio(pick(im, /\.step\[data-done='true'\] \.stepNum \{ background: #e9f8ef; color: (#[0-9a-f]{6})/i), '#e9f8ef')).toBeGreaterThanOrEqual(4.5);
    expect(ratio(pick(im, /\.lv\[data-gold='true'\] small \{ color: (#[0-9a-f]{6})/i), '#f3f4f7')).toBeGreaterThanOrEqual(4.5);
  });
  it('the verified tick is a non-text mark with at least 3:1', () => {
    expect(ratio(pick(site, /\.verifiedLine svg \{ color: (#[0-9a-f]{6})/i), '#ffffff')).toBeGreaterThanOrEqual(3);
  });
  it('focus is visible on the dark closing panel and keeps the element shape', () => {
    expect(site).toMatch(/\.site :focus-visible \{ outline: 2px solid var\(--violet\); outline-offset: 3px; \}/);
    expect(site).toMatch(/\.closing :focus-visible \{ outline-color: #fff; \}/);
  });
  it('mono text uses the loaded IBM Plex Mono first', () => {
    expect(tokens).toMatch(/--hl-font-mono:\s*var\(--font-aztec-mono\),/);
  });
});
