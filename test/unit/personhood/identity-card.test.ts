/**
 * Identity card (29 Nov 2026): gold seal, cinematic hover that moves only transform and opacity, a
 * pointer handler that writes CSS variables once per frame, touch sweep and long press, reduced motion,
 * and the limits: not an identity document, no document number, no MRZ, birth date masked by default.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

const tsx = readFileSync('components/personhood/IdentityCard.tsx', 'utf8');
const css = readFileSync('components/personhood/IdentityCard.module.css', 'utf8');

describe('identity card', () => {
  it('draws a gold vector seal', () => {
    expect(tsx).toContain('export function GoldSeal');
    expect(tsx).toMatch(/stopColor="#F4D06A"/);
    expect(tsx).toContain('<GoldSeal size={large ? 54 : compact ? 36 : 44}');
  });

  it('moves the light with the pointer through CSS variables, once per animation frame', () => {
    expect(tsx).toMatch(/requestAnimationFrame\(paint\)/);
    expect(tsx).toMatch(/st\.setProperty\('--rx'/);
    expect(tsx).not.toMatch(/useState\([^)]*\)[\s\S]{0,40}pointer/i);
  });

  it('animates only transform and opacity, with no blend or blur layers', () => {
    for (const m of css.matchAll(/@keyframes [a-z-]+ \{([\s\S]*?)\n\}/g)) {
      for (const p of m[1].matchAll(/([a-z-]+)\s*:/g)) expect(['opacity', 'transform']).toContain(p[1]);
    }
    const rules = css.replace(/\/\*[\s\S]*?\*\//g, "");
    expect(rules).not.toMatch(/mix-blend-mode|backdrop-filter|background-attachment:\s*fixed/);
    expect(css).toMatch(/prefers-reduced-motion: reduce/);
  });

  it('keeps its limits', () => {
    expect(tsx).toContain('Not an identity document');
    expect(tsx).toContain('fmtDate(identity.birthdate, !reveal)');
    expect(tsx).not.toMatch(/document_number|documentNumber|MRZ</);
  });

  it('touch: a tap sweeps the light, a long press reveals', () => {
    expect(tsx).toContain("el.dataset.sweep = 'true'");
    expect(tsx).toMatch(/setTimeout\(\(\) => \{ setReveal/);
  });
});
