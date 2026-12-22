/**
 * The phone dock (17 Dec 2026), on the glass tabs of the whole app since 22 Dec 2026, and its drawing in
 * while the list scrolls. The drop itself: test/unit/ui/liquid.test.ts and glass-tabs.dom.test.ts.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { drawnIn, MINI_AFTER_PX, MINI_TOP_PX } from '@/components/chat/CrystalNavBar';

const nav = fs.readFileSync('components/chat/CrystalNavBar.tsx', 'utf8');
const css = fs.readFileSync('app/liquid-glass.css', 'utf8');

describe('the dock', () => {
  it('its three tabs are glass tabs, and Communities stays an orb beside them', () => {
    expect(nav).toMatch(/<GlassTabs className="lg-dock [^"]*" role="tablist"/);
    expect(nav).toContain("aria-label={t('Communities')}");
  });
  it('one tab is always reachable from the keyboard, also on Communities', () => {
    expect(nav).toContain('tabIndex={active || (commActive && id === TABS[0].id) ? 0 : -1}');
  });
});

describe('it draws in while the list scrolls down', () => {
  const d = MINI_AFTER_PX + 1;
  it('down draws it in, up brings it back, a tremble changes nothing', () => {
    expect(drawnIn(false, 200, 200 + d)).toBe(true);
    expect(drawnIn(true, 200, 200 - d)).toBe(false);
    expect(drawnIn(true, 200, 205)).toBe(true);
    expect(drawnIn(false, 200, 205)).toBe(false);
  });
  it('near the top it is always whole', () => { expect(drawnIn(true, 0, MINI_TOP_PX - 1)).toBe(false); });
  it('one transform, one read per frame, still with reduced motion, and a touch brings it back', () => {
    expect(css).toMatch(/\[data-hl-dock\]\[data-mini\] > div \{ transform:/);
    expect(css).toMatch(/prefers-reduced-motion: reduce\) \{\s*\.lg-tabs__lens[^}]*\}\s*\[data-hl-dock\] > div \{ transition: none; \}\s*\[data-hl-dock\]\[data-mini\] > div \{ transform: none; \}/);
    expect(nav).toContain('if (!frame) frame = requestAnimationFrame(read);');
    expect(nav).toContain("el?.addEventListener('pointerdown', whole, { passive: true });");
  });
});
