/**
 * Deep pass 21 Dec 2026, Stage 4: the landing's decorative effects are gone and stay gone. Gold marks verified identity
 * only (GoldSeal, .level, .lv[data-gold]); no infinite animation, no conic or holographic gradient, no frame loop
 * behind the page.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';

const css = fs.readFileSync('components/landing/site/immersive.module.css', 'utf8');
const field = fs.readFileSync('components/landing/site/AmbientField.tsx', 'utf8');
const show = fs.readFileSync('components/landing/site/IdentityShowcase.tsx', 'utf8');

describe('quiet landing surfaces', () => {
  it('no infinite animation and no conic gradient in the immersive layer', () => {
    expect(css).not.toMatch(/infinite/);
    expect(css).not.toMatch(/conic-gradient/);
    expect(css).not.toMatch(/@keyframes/);
  });
  it('the template layers are removed from the CSS and the markup', () => {
    for (const cls of ['ambFoil', 'ambLav', 'ambGold', 'stageGlow', 'nfc', 'scan']) {
      expect(css, cls).not.toMatch(new RegExp(`\\.${cls}\\b`));
      expect(show + field, cls).not.toMatch(new RegExp(`m\\.${cls}\\b`));
    }
  });
  it('the active step is ink, not gold', () => {
    expect(css).toMatch(/\.step\[data-on='true'\] \.stepNum \{ background: var\(--ink\); color: #fff9f2; \}/);
  });
  it('the field behind the page runs no frame loop and no listener', () => {
    expect(field).not.toMatch(/use client|requestAnimationFrame|addEventListener|useEffect/);
  });
});
