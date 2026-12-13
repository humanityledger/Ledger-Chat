/**
 * Dashboard, fourth version (13 Dec 2026): a header card with a gold band and the live line inside
 * it; the overview as a grid (the balance beside the account facts, four figures, then full-width
 * cards); every section a card with its title and source inside.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';

const app = fs.readFileSync('components/dashboard/DashboardApp.tsx', 'utf8');
const views = fs.readFileSync('components/dashboard/Views.tsx', 'utf8');
const css = fs.readFileSync('components/dashboard/dashboard.module.css', 'utf8');

describe('dashboard layout v4', () => {
  it('the header is one card: eyebrow, title, account, pill tools and the live line', () => {
    expect(app).toMatch(/<header className=\{s\.head\}>[\s\S]*?className=\{s\.eyebrow\}[\s\S]*?className=\{s\.h1\}[\s\S]*?className=\{s\.headTools\}[\s\S]*?<LiveLine [^>]*\/>\s*<\/header>/);
    expect(app).not.toMatch(/className=\{s\.textBtn\} onClick=\{toggleHidden\}/);
    expect(css).toMatch(/\.head::before \{[\s\S]*?linear-gradient\(90deg, var\(--gold-3\)/);
  });

  it('the overview is a grid: hero balance, side facts, four figures, wide cards, a footer line', () => {
    expect(views).toMatch(/<div className=\{s\.overview\}>/);
    expect(views).toMatch(/<section aria-labelledby="ov-bal" className=\{s\.hero\}>/);
    expect(views).toMatch(/<aside aria-label=\{t\('Summary'\)\} className=\{s\.side\}>/);
    expect((views.match(/<Kpi label=/g) ?? []).length).toBe(4);
    expect(views).toMatch(/<footer className=\{s\.meta\}>/);
    expect(css).toMatch(/\.overview \{ display: grid; grid-template-columns: repeat\(12, minmax\(0, 1fr\)\)/);
  });

  it('every section is a card with its title inside; phones get one column', () => {
    expect(css).toMatch(/\.panel section, \.panel aside:not\(\.detail\) \{/);
    expect(css).toMatch(/@media \(max-width: 960px\) \{\n  \.overview > \.hero, \.overview > \.side \{ grid-column: 1 \/ -1; \}/);
  });

  it('the token mark appears only for USDC and cUSDC, through the shared TokenLogo', () => {
    expect(views).toMatch(/import \{ TokenLogo, hasUsdcMark \} from '@\/components\/tokens\/TokenLogo';/);
    for (const m of views.matchAll(/<TokenLogo symbol=\{([^}]+)\}/g)) expect(views).toContain(`hasUsdcMark(${m[1]}) ? <TokenLogo symbol={${m[1]}}`);
  });
});
