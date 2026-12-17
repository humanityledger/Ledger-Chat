/**
 * The phone dock's lens (17 Dec 2026, after the iOS 26 tab bar): one drop of glass that rests on the
 * open tab, lifts and follows a drag, and springs into the nearest tab.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { LENS_DRAG_PX, LENS_LIFT, nearestTab } from '@/components/chat/CrystalNavBar';

const nav = fs.readFileSync('components/chat/CrystalNavBar.tsx', 'utf8');
const css = fs.readFileSync('app/liquid-glass.css', 'utf8');

describe('where the lens lands', () => {
  it('the nearest tab to the lens, never outside the dock', () => {
    expect(nearestTab(0, 92, 3)).toBe(0);
    expect(nearestTab(40, 92, 3)).toBe(0);
    expect(nearestTab(50, 92, 3)).toBe(1);
    expect(nearestTab(150, 92, 3)).toBe(2);
    expect(nearestTab(999, 92, 3)).toBe(2);
    expect(nearestTab(-50, 92, 3)).toBe(0);
    expect(nearestTab(10, 0, 3)).toBe(0);
  });
});

describe('a tap stays a tap, a drag moves the lens', () => {
  it('a press becomes a drag only after a few pixels, and only then takes the pointer', () => {
    expect(LENS_DRAG_PX).toBeGreaterThanOrEqual(6);
    expect(nav).toMatch(/if \(Math\.abs\(e\.clientX - d\.px\) < LENS_DRAG_PX\) return;\s*d\.on = true;/);
    expect(nav).toMatch(/setPointerCapture\(e\.pointerId\)/);
  });
  it('the click that ends a drag does not open a second tab', () => {
    expect(nav).toMatch(/if \(skipClick\.current\) \{ skipClick\.current = false; return; \}/);
  });
  it('vertical scrolling stays with the page', () => {
    expect(nav).toContain('touch-pan-y');
  });
  it('arrow keys, Home and End move between tabs; only the open tab is in the tab order', () => {
    expect(nav).toMatch(/e\.key === 'ArrowRight'/);
    expect(nav).toMatch(/e\.key === 'Home' \? 0 : e\.key === 'End'/);
    expect(nav).toMatch(/tabIndex=\{active \? 0 : -1\}/);
  });
});

describe('motion and material', () => {
  it('lifts a little and swells the icon under it; nothing with reduced motion', () => {
    expect(LENS_LIFT.scaleX).toBeGreaterThan(1);
    expect(LENS_LIFT.scaleY).toBeLessThan(1.25);
    expect(LENS_LIFT.swell).toBeLessThanOrEqual(0.2);
    expect(nav).toContain('still ? INSTANT : SPRING.glide');
    expect(nav).toMatch(/if \(still\) \{ lift\.set\(0\); return; \}/);
  });
  it('only transform and opacity move; the held material is a CSS transition on the lens', () => {
    expect(nav).toMatch(/style=\{\{ left: PAD, top: PAD, bottom: PAD, width: w, x, scaleX, scaleY/);
    expect(css).toMatch(/\.lg-dock-lens\[data-held\] \{/);
    expect(css).toMatch(/\.lg-dock-lens \{\s*transition: background-color 240ms ease, box-shadow 240ms ease;/);
    expect(css).not.toMatch(/\.lg-dock-lens[^{]*\{[^}]*backdrop-filter/);
  });
  it('quiet modes', () => {
    expect(css).toMatch(/prefers-reduced-transparency: reduce\) \{\s*\.lg-dock-lens\[data-held\] \{ background-color: #e9eaec; \}/);
    expect(css).toMatch(/forced-colors: active\) \{\s*\.lg-dock-lens \{ border: 2px solid Highlight; \}/);
  });
});
