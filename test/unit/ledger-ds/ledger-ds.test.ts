/**
 * The design standard in code (13 Dec 2026): app/ledger-ds.css, components/ledger-ds, docs/design/NORMA.md.
 * Source-level checks, so they hold on every platform without a browser.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

const css = readFileSync('app/ledger-ds.css', 'utf8');
const tsx = readFileSync('components/ledger-ds/index.tsx', 'utf8');
const norma = readFileSync('docs/design/NORMA.md', 'utf8');
const layout = readFileSync('app/layout.tsx', 'utf8');

const rootBlock = css.slice(css.indexOf(':root {'), css.indexOf('}', css.indexOf(':root {')));
const token = (name: string) => {
  const m = rootBlock.match(new RegExp(`--${name}:\\s*([^;]+);`));
  return m ? m[1].trim() : null;
};

describe('tokens', () => {
  it('carry the values of the norm', () => {
    const expected: Record<string, string> = {
      'ld-ink': '#141900', 'ld-text-2': '#4b4f3b', 'ld-text-3': '#626554', 'ld-line': '#e8e8e6', 'ld-divider': '#e8e8e6', 'ld-lit': '#c8fa00', 'ld-on-lit': '#141900',
      'ld-canvas': '#f9f3ea', 'ld-surface': '#fff9f2', 'ld-subtle': '#f2ede4', 'ld-ok': '#3d6b00', 'ld-warn': '#9a3412',
      'ld-danger': '#b42318', 'ld-gold': '#ddab3d',
    };
    for (const [k, v] of Object.entries(expected)) {
      expect(token(k)).toBe(v);
      expect(norma).toContain(v);
    }
  });
  it('use their own prefix, so the older variables in globals.css keep working', () => {
    const declared = [...css.matchAll(/^\s*--([a-z0-9-]+):/gm)].map((m) => m[1]);
    expect(declared.length).toBeGreaterThan(20);
    expect(declared.every((n) => n.startsWith('ld-'))).toBe(true);
  });
  it('dark is optional: it only applies under the existing chat theme switch', () => {
    expect(css).toMatch(/\[data-chat-theme="dark"\] \{/);
    expect(css).not.toMatch(/prefers-color-scheme/);
  });
  it('the stylesheet is loaded once, right after globals.css', () => {
    expect(layout).toMatch(/import '\.\/globals\.css'\n\/\/[^\n]*\nimport '\.\/ledger-ds\.css'/);
  });
});

describe('motion', () => {
  it('never loops and never lasts more than 200 ms', () => {
    expect(css).not.toMatch(/infinite/);
    const durations = [...css.matchAll(/--ld-dur-[a-z]+:\s*(\d+)ms/g)].map((m) => Number(m[1]));
    expect(durations.length).toBe(4);
    expect(Math.max(...durations)).toBeLessThanOrEqual(200);
    expect(Math.min(...durations)).toBeGreaterThanOrEqual(120);
    expect(css).not.toMatch(/animation:[^;]*\d{3,}ms/);
  });
  it('turns off entirely with reduced motion', () => {
    const block = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'));
    for (const cls of ['.ld-m-rise', '.ld-m-pop', '.ld-m-fade', '.ld-sheet', '.ld-scrim', '.ld-toast']) expect(block).toContain(cls);
    expect(block).toMatch(/animation: none/);
    expect(block).toMatch(/transition: none/);
  });
  it('nothing moves by itself: every animated class is one a component adds in answer to the person', () => {
    const animated = [...css.matchAll(/^\.([a-z-]+(?:__[a-z]+)?)[^{]*\{[^}]*animation:/gm)].map((m) => m[1]);
    expect(animated.sort()).toEqual(['ld-m-fade', 'ld-m-pop', 'ld-m-rise', 'ld-scrim', 'ld-sheet', 'ld-toast'].sort());
  });
});

describe('components', () => {
  it('buttons are real buttons and never submit a form by accident', () => {
    const all = (tsx.match(/<button\s/g) || []).length;
    expect(all).toBeGreaterThan(5);
    expect((tsx.match(/<button type="button"/g) || []).length).toBe(all);
  });
  it('icon-only buttons have a label', () => {
    expect(tsx).toMatch(/className="ld-icon-btn" aria-label=\{backLabel\}/);
    expect(tsx).toMatch(/className="ld-scrim" aria-label=\{t\('Close'\)\}/);
    expect(tsx).toMatch(/role="switch"[^>]*aria-label=\{label\}/);
  });
  it('a status is an icon and a word, and danger is never the primary button', () => {
    expect(tsx).toMatch(/<span className=\{cx\('ld-status', `ld-status--\$\{kind\}`\)\}>\s*<LdIcon/);
    expect(tsx).toMatch(/\(variant === 'secondary' \|\| variant === 'danger'\) && 'ld-btn--secondary'/);
    expect(tsx).not.toMatch(/variant === 'danger' && 'ld-btn--primary'/);
  });
  it('the header carries the screen title as its only h1', () => {
    expect((tsx.match(/<h1\b/g) || []).length).toBe(1);
  });
  it('the sheet closes with Escape and the scrim; the toast leaves after 4 s', () => {
    expect(tsx).toMatch(/e\.key === 'Escape'\) onClose\(\)/);
    expect(tsx).toMatch(/aria-modal="true"/);
    expect(tsx).toMatch(/export const LD_TOAST_MS = 4000;/);
  });
  it('no colour or size outside the tokens inside the components', () => {
    const hex = tsx.match(/#[0-9a-fA-F]{3,6}\b/g) || [];
    expect(hex).toEqual([]);
  });
});

describe('the plan', () => {
  // 14 Dec 2026: the first screens are integrated; the wallet and the ID card are Protected (they
  // keep their own design), and designs that contradict a recorded decision are Blocked by decision.
  it('maps every design to a component, with one of the known statuses, and the wallet protected', () => {
    const map = readFileSync('docs/design/INTEGRATION_MAP.md', 'utf8');
    const rows = map.split('\n').filter((l) => /^\| \d{3} \|/.test(l));
    expect(rows.length).toBe(300);
    // The two «Retirado» states are final states of the plan (docs/plan/PROMPT_INTEGRACION_TOTAL.md §1; decisions in docs/plan/DECISIONES_2026-12-16.md).
    for (const r of rows) expect(r).toMatch(/\| (Diseñado|Base lista|Integrado|Protegido|Bloqueado por decisión|Retirado por decisión|Retirado: fuera de la web) \|$/);
    for (const r of rows.filter((l) => /^\| 2(3[6-9]|[4-7]\d|80) \|/.test(l))) expect(r).toMatch(/\| Protegido \|$/);
    // Decided on 16-12-2026 (docs/plan/DECISIONES_2026-12-16.md): retired, except 181, integrated without figures.
    for (const n of ['005', '006', '104', '105', '159']) expect(rows.find((r) => r.startsWith(`| ${n} |`))).toMatch(/\| Retirado por decisión \|$/);
    expect(rows.find((r) => r.startsWith('| 181 |'))).not.toMatch(/\| Bloqueado por decisión \|$/);
  });
});
