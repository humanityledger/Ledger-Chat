/**
 * The dashboard's visual rules (third version, 1 Dec 2026, in the landing's language): ink and
 * greys with one gold for identity; display serif titles on white cards; hover changes only and
 * none with reduce motion; no icons, spinners or skeletons; one light theme; tap sizes.
 * components/dashboard/dashboard.module.css says the same at its top.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const DIR = 'components/dashboard';
const strip = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const CSS = strip(fs.readFileSync(path.join(DIR, 'dashboard.module.css'), 'utf8'));
const TSX = fs
  .readdirSync(DIR)
  .filter((f) => f.endsWith('.tsx'))
  .map((f) => ({ f, src: strip(fs.readFileSync(path.join(DIR, f), 'utf8')) }));

function rules(css: string): { sel: string; body: string }[] {
  const out: { sel: string; body: string }[] = [];
  for (const m of css.replace(/@media[^{]+\{/g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)) out.push({ sel: m[1].trim(), body: m[2] });
  return out;
}

describe('dashboard visual rules', () => {
  it('has the files to check', () => {
    expect(TSX.length).toBeGreaterThanOrEqual(5);
    expect(rules(CSS).length).toBeGreaterThan(40);
  });

  it('motion is a short hover change only, and none with reduce motion', () => {
    expect(CSS).not.toMatch(/@keyframes|animation\s*:|scroll-behavior:\s*smooth|will-change/);
    for (const m of CSS.matchAll(/transition\s*:\s*([^;}]+)/g)) expect(m[1], m[0]).toMatch(/^(none|[\w-]+ 0\.1\d?s [^,]+(, [\w-]+ 0\.1\d?s [^,]+)*)$/);
    expect(CSS).toMatch(/@media \(prefers-reduced-motion: reduce\)/);
    for (const { f, src } of TSX) {
      expect(src, f).not.toMatch(/\banimation\b|framer-motion|react-spring|behavior:\s*['"]smooth['"]/);
    }
  });

  it("speaks the landing's language: display serif titles, white cards on a quiet page", () => {
    expect(CSS).toMatch(/--display: var\(--font-display\)/);
    expect(CSS).toMatch(/\.head \.h1 \{ font-family: var\(--display\)/);
    expect(CSS).toMatch(/\.h2 \{ font-family: var\(--display\)/);
    expect(CSS).toMatch(/--page: #f9f3ea;/);
    expect(CSS).toMatch(/\.balances, \.attention, \.scrollX, \.viewport, \.state \{[^}]*border-radius: var\(--radius\)/);
    for (const m of CSS.matchAll(/border-radius\s*:\s*([^;}]+)/g)) {
      for (const v of m[1].trim().split(/\s+/)) expect(v === '0' || v === 'inherit' || v === 'var(--radius)' || /^(\d+)px$/.test(v), m[0]).toBe(true);
    }
  });

  it("the brand's ink, greys and lime, plus one gold for identity; nothing else", () => {
    const allowedHue = new Set(['141900', '292e17', 'c8fa00', 'faffe6', 'f6e3a1', 'c9a24a', 'b98320', 'fff4cc']);
    for (const c of CSS.matchAll(/#([0-9a-fA-F]{6})\b/g)) {
      const h = c[1].toLowerCase();
      if (allowedHue.has(h)) continue;
      const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
      expect(Math.max(r, g, b) - Math.min(r, g, b) <= 26, c[0]).toBe(true);
    }
    expect(CSS).not.toMatch(/hsla?\(/);
    for (const { f, src } of TSX) {
      expect(src, f).not.toMatch(/#[0-9a-fA-F]{3,8}\b(?![-\w])|rgba?\(|hsla?\(/);
      expect(src, f).not.toMatch(/style=\{\{[^}]*\b(color|background|border)\s*:/);
    }
  });

  it('no icon library, glyph markers or emoji', () => {
    for (const { f, src } of TSX) {
      expect(src, f).not.toMatch(/from ['"](lucide-react|react-icons[^'"]*|@heroicons[^'"]*|@radix-ui\/react-icons)['"]/);
      expect(src, f).not.toMatch(/\p{Extended_Pictographic}|[✓✔✗✕→←↗↘⚠]/u);
      expect(src, f).not.toMatch(/<svg|<img/);
    }
  });

  it('no spinner, skeleton or pulse: waiting states are words', () => {
    expect(CSS).not.toMatch(/spinner|shimmer|skeleton|pulse/i);
    for (const { f, src } of TSX) expect(src, f).not.toMatch(/spinner|shimmer|skeleton|pulse|Loader2|<progress/i);
  });

  it('one light theme: no dark mode switch', () => {
    expect(CSS).not.toMatch(/data-theme|prefers-color-scheme/);
    for (const { f, src } of TSX) expect(src, f).not.toMatch(/data-theme|prefers-color-scheme|toggleTheme|'dark'/);
  });

  it('controls are big enough to tap', () => {
    const want: Record<string, number> = { '.btn': 40, '.tab': 44, '.row': 44, '.textBtn': 32, '.toggle button': 32, '.select, .search': 36 };
    const all = rules(CSS);
    for (const [sel, min] of Object.entries(want)) {
      const r = all.find((x) => x.sel === sel);
      expect(r, sel).toBeTruthy();
      const h = /min-height:\s*(\d+)px/.exec(r!.body);
      expect(h && Number(h[1]) >= min, `${sel} min-height ≥ ${min}px`).toBe(true);
    }
  });

  it('phones get 16 px inputs (no zoom on focus in iOS Safari)', () => {
    expect(CSS).toMatch(/@media \(max-width: 640px\) \{ \.search, \.select \{ font-size: 16px; \} \}/);
  });

  it('beats .site a specificity on links and button links, omits zero-moved tokens in PeopleView, and never tags XMTP as public chain', () => {
    expect(CSS).toMatch(/\.dash a\[href\]/);
    expect(CSS).toMatch(/\.dash a\.btn\b/);
    expect(CSS).not.toMatch(/:where\(\.dash\) a\b/);
    const views = TSX.find((x) => x.f === 'Views.tsx')?.src ?? '';
    expect(views).toMatch(/v\[pick\]\s*>\s*0n/);
    expect(views).not.toMatch(/id="mg-net"\s+src=\{\['public'\]\}/);
  });
});
