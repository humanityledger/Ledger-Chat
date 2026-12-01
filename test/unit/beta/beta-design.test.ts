/**
 * /beta in the landing's language with ZKPassport (1 December 2026): two white cards, the beta
 * pass with the ZKPassport status, ink actions and gold for identity. Nothing pulses or loops.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';

const css = fs.readFileSync('components/beta/BetaGateView.module.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const view = fs.readFileSync('components/beta/BetaGateView.tsx', 'utf8');
const form = fs.readFileSync('components/beta/BetaRequestForm.tsx', 'utf8');

describe('/beta design', () => {
  it('has no pulsing dot, spinner, shimmer or drifting light', () => {
    expect(css).not.toMatch(/infinite|@keyframes (pulse|spin|shimmer|drift)/);
    for (const src of [view, form]) {
      expect(src).not.toMatch(/animate-(pulse|ping|spin)|s\.(pulse|spinner|shimmer|orb)/);
    }
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)/);
  });

  it('shows the ZKPassport status on the pass and offers verification', () => {
    expect(view).toContain("fetch('/api/personhood/status'");
    expect(view).toContain('data-testid="beta-pass"');
    expect(view).toContain('data-testid="beta-human"');
    expect(view).toContain("const VERIFY = '/connect?verify=1&redirect=%2Fbeta';");
    expect(view).toContain('/brand/zkpassport-logo.png');
  });

  it('uses the landing palette: ink actions, gold for identity, no corporate blue or green', () => {
    expect(css).toMatch(/--ink: #0b0d12;/);
    expect(css).toMatch(/\.primary \{[^}]*height: 54px;[^}]*background: var\(--ink\)/);
    expect(css).toMatch(/conic-gradient\(from 210deg, var\(--gold-1\)/);
    for (const src of [view, form, css]) expect(src).not.toMatch(/#2754D6|#10B981|#047857/i);
  });
});
