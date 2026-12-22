import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

/** 5 Dec 2026: liquid glass, live layer (app/liquid-glass.css, components/ui/LiquidGlassFx.tsx). */
const css = readFileSync('app/liquid-glass.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const fx = readFileSync('components/ui/LiquidGlassFx.tsx', 'utf8');
const glass = readFileSync('app/glassmorphism.css', 'utf8');
const layout = readFileSync('app/layout.tsx', 'utf8');
const shell = readFileSync('components/layout/AppShell.tsx', 'utf8');
const springs = readFileSync('lib/ui/springs.ts', 'utf8');
const LIST = '.lg-orb, .lg-pill, .lg-tile, .lg-ink, .lg-recessed, .lg-smoke, .lg-swipe-gem';

describe('liquid glass', () => {
  it('is loaded once for every page, after the materials', () => {
    expect(layout.indexOf("import './liquid-glass.css'")).toBeGreaterThan(layout.indexOf("import './glassmorphism.css'"));
    expect(layout).toContain('<AppShellLoader cookies={cookies}>');
    expect(shell).toContain('<LiquidGlassFx />');
  });

  it('the stylesheet and the listener agree on which controls are glass', () => {
    expect(fx).toContain(LIST);
    expect(css.split(LIST).length - 1).toBeGreaterThanOrEqual(4);
  });

  it('animates the scale property and opacity only; presses never replace a control translate', () => {
    const frames = css.match(/@keyframes[^{]+\{[^}]*\}[^}]*\}/g) ?? [];
    expect(frames.length).toBe(2);
    for (const k of frames) expect(k).not.toMatch(/(transform|width|height|top|left|margin|padding|filter)\s*:/);
    expect(glass).not.toContain('transform: scale(');
    expect(css).not.toContain('will-change');
    expect(css).not.toContain('url(#');
  });

  it('the light is switched by custom properties, so no selector can outrank it', () => {
    expect(css).toContain('opacity: var(--lg-o, 0)');
    expect(css).toContain('html[data-lg-fx] [data-lg-lit] { --lg-o: 1; --lg-o-ms: 140ms; }');
  });

  it('CSS springs and Framer springs are the same three', () => {
    expect(css).toContain('--lg-dur-bounce: 705ms');
    expect(css).toContain('--lg-dur-glide: 543ms');
    expect(css).toContain('--lg-dur-settle: 405ms');
    expect(springs).toContain("bounce: { type: 'spring', stiffness: 400, damping: 20, mass: 1 }");
    expect(springs).toContain("glide: { type: 'spring', stiffness: 460, damping: 27, mass: 1 }");
    expect(springs).toContain("settle: { type: 'spring', stiffness: 520, damping: 44, mass: 1 }");
    expect(readFileSync('components/chat/CrystalNavBar.tsx', 'utf8')).toContain('still ? INSTANT : SPRING.glide');
    expect(readFileSync('components/zk/wallet/WalletUI.tsx', 'utf8')).toContain('transition={SPRING.settle}');
  });

  it('presses like a native control: a scroll is not a press, a tap is seen, the keyboard works', () => {
    expect(fx).toContain('TOUCH_SLOP_PX');
    expect(fx).toContain('MIN_PRESS_MS');
    expect(fx).toContain('RELEASE_MARGIN_PX');
    expect(fx).toContain("addEventListener('keydown', onKeyDown, opts)");
    expect(fx).toContain("if (e.pointerType === 'mouse') onLeave();");
  });

  it('one listener per event, passive, one write per frame, all cleaned up', () => {
    expect(fx).toContain('requestAnimationFrame(paint)');
    for (const ev of ['pointermove', 'pointerdown', 'pointerup', 'pointercancel', 'keydown', 'keyup', 'contextmenu', 'scroll', 'visibilitychange']) {
      expect(fx).toContain(`addEventListener('${ev}'`);
      expect(fx).toContain(`removeEventListener('${ev}'`);
    }
  });

  it('quiet when asked', () => {
    expect(css).toContain('@media (prefers-reduced-motion: reduce)');
    expect(css).toContain('@media (prefers-reduced-transparency: reduce)');
    expect(css).toContain('@media (forced-colors: active)');
  });
});
