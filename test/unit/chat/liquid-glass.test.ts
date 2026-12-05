import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

/** 5 Dec 2026: liquid glass, live layer (app/liquid-glass.css, components/ui/LiquidGlassFx.tsx). */
const css = readFileSync('app/liquid-glass.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const fx = readFileSync('components/ui/LiquidGlassFx.tsx', 'utf8');
const glass = readFileSync('app/glassmorphism.css', 'utf8');
const layout = readFileSync('app/layout.tsx', 'utf8');
const LIST = '.lg-orb, .lg-pill, .lg-tile, .lg-ink, .lg-recessed, .lg-smoke, .lg-swipe-gem';

describe('liquid glass', () => {
  it('is loaded once for every page, after the materials', () => {
    expect(layout.indexOf("import './liquid-glass.css'")).toBeGreaterThan(layout.indexOf("import './glassmorphism.css'"));
    expect(layout).toContain('<LiquidGlassFx />');
  });

  it('the stylesheet and the listener agree on which controls are glass', () => {
    expect(fx).toContain(LIST);
    expect(css.split(LIST).length - 1).toBeGreaterThanOrEqual(4);
  });

  it('animates transform and opacity only, and presses never replace a control translate', () => {
    const animated = css.match(/@keyframes[^{]+\{[^}]*\}[^}]*\}/g) ?? [];
    expect(animated.length).toBeGreaterThan(0);
    for (const k of animated) expect(k).not.toMatch(/(width|height|top|left|margin|padding|filter)\s*:/);
    expect(glass).not.toContain('transform: scale(');
    expect(css).not.toContain('will-change');
  });

  it('one listener, passive, one write per frame, cleaned up', () => {
    expect(fx).toContain('requestAnimationFrame(paint)');
    expect(fx).toContain("addEventListener('pointermove', onMove, { passive: true })");
    expect(fx).toContain("removeEventListener('pointermove', onMove)");
  });

  it('the lens only where it is cheap, and quiet when asked', () => {
    expect(css).toContain('(not (-webkit-touch-callout: none)) and (not (-moz-appearance: none))');
    expect(css).toContain('(hover: hover) and (pointer: fine)');
    expect(fx).toContain('id="lg-refract"');
    expect(css).toContain('@media (prefers-reduced-motion: reduce)');
    expect(css).toContain('@media (prefers-reduced-transparency: reduce)');
    expect(css).toContain('@media (forced-colors: active)');
  });
});
