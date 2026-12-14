/** Design 293 (14 Dec 2026): install as a light card; on iPhone, "How" opens the three steps. */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';

const b = fs.readFileSync('components/mobile/PWAInstallBanner.tsx', 'utf8');

describe('PWAInstallBanner (293)', () => {
  it('uses the norm\'s card, not the dark banner with the off-palette purple', () => {
    expect(b).toContain('data-testid="pwa-install"');
    expect(b).not.toMatch(/#5200ff/i);
  });
  it('on iPhone opens the steps; elsewhere calls the browser\'s install prompt', () => {
    expect(b).toContain('onClick={() => setSteps(true)}');
    expect(b).toContain('data-testid="pwa-install-steps"');
    expect(b).toMatch(/onClick=\{handleInstallClick\}/);
  });
});
