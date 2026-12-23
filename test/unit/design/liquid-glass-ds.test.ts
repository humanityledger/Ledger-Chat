/**
 * The operator, 14 Dec 2026: keep the liquid glass. The designs give each screen its structure; the ld-*
 * pieces they are built from wear the app's glass materials (app/glassmorphism.css, loaded after
 * app/ledger-ds.css), with the same fallbacks as every other glass surface.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

const glass = readFileSync('app/glassmorphism.css', 'utf8');
const layout = readFileSync('app/layout.tsx', 'utf8');
const rule = (sel: string) => {
  const i = glass.indexOf(`\n${sel} {`);
  return i < 0 ? '' : glass.slice(i, glass.indexOf('}', i));
};

describe('the design standard in liquid glass', () => {
  it('glass is loaded after the design standard, so it wins', () => {
    expect(layout.indexOf("import './ledger-ds.css'")).toBeGreaterThan(0);
    expect(layout.indexOf("import './glassmorphism.css'")).toBeGreaterThan(layout.indexOf("import './ledger-ds.css'"));
  });
  it('headers and bars are frost, sheets crystal, cards static glass, the primary action obsidian ink', () => {
    expect(glass).toMatch(/\.ld-header,\n\.ld-bar \{[^}]*backdrop-filter: var\(--lg-blur-bar\)/);
    expect(rule('.ld-sheet')).toContain('backdrop-filter: var(--lg-blur-sheet)');
    expect(rule('.ld-card')).toContain('var(--lg-bevel)');
    expect(rule('.ld-card')).not.toContain('backdrop-filter');
    expect(glass).toMatch(/\.ld-btn--primary \{ background: var\(--lg-ink-glass\)/);
  });
  it('the same fallbacks as the rest of the glass: iOS, no backdrop-filter, reduced transparency and motion', () => {
    const tail = glass.slice(glass.indexOf('Liquid glass for the design standard'));
    expect(tail).toContain('@supports (-webkit-touch-callout: none)');
    expect(tail).toContain('@supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px)))');
    expect(tail).toMatch(/@media \(prefers-reduced-transparency: reduce\) \{[^@]*\.ld-header/);
    expect(tail).toContain('@media (prefers-reduced-motion: reduce)');
  });
});
