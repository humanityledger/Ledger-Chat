import { describe, expect, it } from 'vitest';
import { readFileSync, statSync } from 'node:fs';
import { applyTo } from '@/scripts/brand/apply.mjs';
import { problems, run } from '@/scripts/brand/check.mjs';
import { ACCENT, GREENS, INK, LIME, NEUTRALS, PAPER, TONES, contrast, neutral, turn } from '@/scripts/brand/palette.mjs';
import { fontFaceIds } from './faces';

const css = readFileSync('app/ledger-tokens.css', 'utf8');
const token = (name: string) => css.match(new RegExp(`--${name}:\\s*(#[0-9a-f]{6})`))![1];

describe('the brand (docs/design/BRAND.md)', () => {
  it('has the published values', () => {
    expect([token('paper'), token('ink'), token('lime'), token('lime-tint')]).toEqual(['#fff9f2', '#141900', '#c8fa00', '#faffe6']);
    expect([50, 100, 200, 300].map((n) => token(`grey-${n}`))).toEqual(['#e8e8e6', '#b6b8b0', '#93958a', '#626554']);
    expect([PAPER, INK, LIME]).toEqual([token('paper'), token('ink'), token('lime')]);
  });
  it('can be read: words reach 4.5 on every surface, and lime is only a ground', () => {
    for (const bg of [token('paper'), token('hl-bg-subtle'), token('hl-bg-muted')])
      for (const ink of ['hl-ink', 'hl-ink-2', 'hl-ink-3', 'hl-success', 'hl-warning', 'hl-danger']) expect(contrast(token(ink), bg), `${ink} on ${bg}`).toBeGreaterThanOrEqual(4.5);
    expect(contrast(INK, LIME)).toBeGreaterThan(14);
    expect(contrast(LIME, PAPER)).toBeLessThan(1.3); // the reason for rule 3
  });
  it('an old grey keeps its contrast, and never falls under the line it was over', () => {
    for (let r = 1.1; r < 19; r += 0.1) {
      const now = contrast(PAPER, neutral(r));
      if (r >= 4.5) expect(now).toBeGreaterThanOrEqual(4.5);
    }
  });
  it('turning colours twice is turning them once', () => {
    for (const c of [...Object.values(TONES), ...Object.values(NEUTRALS), ...Object.values(ACCENT), ...Object.values(GREENS)] as string[]) expect(turn(c), c).toBe(c);
    const once = applyTo("a{color:#15171c;background:rgba(37, 99, 235, 0.2);border-color:#e4e7ec}");
    expect(once).toBe('a{color:#141900;background:rgba(20, 25, 0, 0.2);border-color:#e8e8e6}');
    expect(applyTo(once)).toBe(once);
  });
  it('what says something keeps its colour', () => {
    for (const c of ['#c0362c', '#ddab3d', '#2775ca', '#627eea', '#25d366']) expect(turn(c)).toBe(c);
  });
  it('the check sees what it is there for', () => {
    expect(problems('x.tsx', "<p className=\"text-[#15171c]\">")).toHaveLength(1);
    expect(problems('x.css', '.a { color: var(--lime); }')).toHaveLength(1);
    expect(problems('x.css', '.a { background: var(--lime); }')).toHaveLength(0);
    expect(problems('x.css', '.a { font-family: Inter, sans-serif; }')).toHaveLength(1);
    expect(problems('x.css', '.a { font-family: ui-monospace, Menlo; }')).toHaveLength(1);
    expect(problems('x.css', '.a { font-family: var(--font-code); }')).toHaveLength(0);
    expect(problems('x.tsx', '<p className="text-[#ffb3cf]">')).toHaveLength(1);
    expect(problems('x.tsx', '<p className="text-[#c0362c]">')).toHaveLength(0);
    expect(problems('x.ts', "import { Inter } from 'next/font/google';")).toHaveLength(1);
  });
  it('the whole repository follows it', () => { expect(run()).toEqual([]); }, 60_000);
  it('the typefaces are ours to serve, few and small', () => {
    const files = fontFaceIds();
    expect(files.length).toBe(8);
    expect(files.reduce((n, f) => n + statSync(f).size, 0)).toBeLessThan(320_000);
    expect(readFileSync('app/fonts/LICENSES.txt', 'utf8')).toMatch(/SIL OPEN FONT LICENSE/i);
    expect(readFileSync('app/layout.tsx', 'utf8')).not.toMatch(/next\/font\/google|fonts\.googleapis/);
  });
  it('the texture is light and says nothing readable by accident', () => {
    for (const k of ['paper', 'ink', 'lime']) {
      const svg = readFileSync(`public/brand/ledger-chat/cipher-${k}.svg`, 'utf8');
      expect(svg.length).toBeLessThan(8_000);
      expect(svg).not.toMatch(/<script|href=/);
    }
  });
});
