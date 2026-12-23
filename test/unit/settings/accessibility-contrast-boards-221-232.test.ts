/**
 * Designs 221 (Accessibility) and 232 (More contrast), 23 Dec 2026 (ficha
 * docs/plan/fichas/232-mas-contraste.md). Settings › Chat appearance › Accessibility: text size,
 * more contrast (synced setting high_contrast, ld-contrast-more on <html>) and reduce motion, which
 * follows the device. Captions for voice notes stay out: there is no transcription.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { CONTRAST_CLASS, REDUCED_MOTION_QUERY, applyHighContrast, contrastOn, deviceReducesMotion } from '@/lib/chat/contrast';
import { DEFAULT_PXE_SETTINGS, SYNCED_SETTING_KEYS } from '@/lib/settings/schema';
import { sanitizeSyncedSettings } from '@/lib/settings/sanitize';
import { SETTING_EFFECTS } from '@/lib/settings/effects';

const read = (p: string) => fs.readFileSync(p, 'utf8');
const css = read('app/ledger-ds.css');
const panel = read('components/chat/settings/AccessibilityPanel.tsx');
const settings = read('components/chat/LedgerSettingsFull.tsx');
const engine = read('lib/wallet/SettingsEnginePXE.ts');

function lum(hex: string): number {
  const h = hex.replace('#', '');
  const c = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
const ratio = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
function block(selector: string): Record<string, string> {
  const at = css.indexOf(`${selector} {`);
  expect(at, selector).toBeGreaterThan(-1);
  const body = css.slice(at, css.indexOf('}', at));
  return Object.fromEntries([...body.matchAll(/--([a-z0-9-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
}
const root = block(':root');
const more = block('.ld-contrast-more');
const moreDark = block('.ld-contrast-more [data-chat-theme="dark"]');
const dark = block('[data-chat-theme="dark"]');

describe('More contrast (232): the logic', () => {
  it('only a real true turns it on', () => {
    expect(contrastOn(true)).toBe(true);
    for (const v of [false, undefined, null, 'true', 1, {}, []]) expect(contrastOn(v), String(v)).toBe(false);
  });

  it('adds and removes the class the stylesheet reads, and is idempotent', () => {
    const set = new Set<string>(['ui-compact']);
    const el = { classList: { toggle: (t: string, force?: boolean) => { const on = force ?? !set.has(t); if (on) set.add(t); else set.delete(t); return on; } } };
    applyHighContrast(el, true);
    applyHighContrast(el, true);
    expect([...set].sort()).toEqual([CONTRAST_CLASS, 'ui-compact'].sort());
    applyHighContrast(el, 'yes');
    expect(set.has(CONTRAST_CLASS)).toBe(false);
    expect(set.has('ui-compact')).toBe(true);
    expect(() => applyHighContrast(null, true)).not.toThrow();
    expect(CONTRAST_CLASS).toBe('ld-contrast-more');
  });

  it('is a synced setting, off by default, kept only as a boolean', () => {
    expect(DEFAULT_PXE_SETTINGS.high_contrast).toBe(false);
    expect(SYNCED_SETTING_KEYS.has('high_contrast')).toBe(true);
    expect(sanitizeSyncedSettings({ high_contrast: true })).toEqual({ high_contrast: true });
    expect(sanitizeSyncedSettings({ high_contrast: 'true' })).toEqual({});
    expect(sanitizeSyncedSettings({ high_contrast: 1 })).toEqual({});
  });

  it('takes effect in the settings engine on <html>, as its registry entry says', () => {
    const fx = SETTING_EFFECTS.high_contrast;
    expect(fx && 'effect' in fx ? fx.effect : '').toBe('lib/wallet/SettingsEnginePXE.ts');
    expect(engine).toMatch(/case 'high_contrast':\s*applyHighContrast\(html, value\);\s*break;/);
  });
});

describe('More contrast (232): the stylesheet', () => {
  it('darkens text to at least 10:1 and borders and switch tracks to at least 3:1, in light', () => {
    for (const k of ['ld-text-2', 'ld-text-3']) {
      expect(ratio(more[k], root['ld-surface']), k).toBeGreaterThanOrEqual(10);
      expect(ratio(more[k], root['ld-subtle']), k).toBeGreaterThanOrEqual(9);
      expect(ratio(more[k], root['ld-surface']), k).toBeGreaterThan(ratio(root[k], root['ld-surface']));
    }
    for (const k of ['ld-line', 'ld-control-line']) expect(ratio(more[k], root['ld-surface']), k).toBeGreaterThanOrEqual(3);
    expect(ratio(more['ld-divider'], root['ld-surface'])).toBeGreaterThan(ratio(root['ld-divider'], root['ld-surface']));
  });

  it('does the same on the dark chat theme', () => {
    for (const k of ['ld-text-2', 'ld-text-3']) expect(ratio(moreDark[k], dark['ld-surface']), k).toBeGreaterThanOrEqual(10);
    for (const k of ['ld-line', 'ld-control-line']) expect(ratio(moreDark[k], dark['ld-surface']), k).toBeGreaterThanOrEqual(3);
  });

  it('never changes ink, surfaces, the status colours or gold', () => {
    const touched = new Set([...Object.keys(more), ...Object.keys(moreDark)]);
    expect([...touched].sort()).toEqual(['ld-control-line', 'ld-divider', 'ld-line', 'ld-text-2', 'ld-text-3']);
  });

  it('restyles tokens only, never the literal greys the protected wallet also uses', () => {
    expect(css).not.toMatch(/ld-contrast-more[^{]*\.(text|border|bg)-\\\[/);
    for (const p of ['components/zk/ZkWalletPanel.tsx', 'components/zk/WalletCreation.tsx']) expect(read(p)).not.toMatch(/var\(--ld-|className="ld-/);
  });

  it('keeps the norm\'s values as the default', () => {
    expect(root['ld-text-2']).toBe('#4b4f3b');
    expect(root['ld-text-3']).toBe('#626554');
    expect(root['ld-line']).toBe('#e8e8e6');
  });
});

describe('Reduce motion (221): what the screen may say', () => {
  it('reads the device setting, and says nothing when it cannot', () => {
    expect(deviceReducesMotion({ matchMedia: (q) => ({ matches: q === REDUCED_MOTION_QUERY }) })).toBe(true);
    expect(deviceReducesMotion({ matchMedia: () => ({ matches: false }) })).toBe(false);
    expect(deviceReducesMotion(null)).toBeNull();
    expect(deviceReducesMotion({})).toBeNull();
    expect(deviceReducesMotion({ matchMedia: () => { throw new Error('blocked'); } })).toBeNull();
  });

  it('the app does follow the device: framer-motion and the stylesheet', () => {
    expect(read('components/Providers.tsx')).toMatch(/<MotionConfig reducedMotion="user">/);
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)/);
  });
});

describe('Accessibility (221) and More contrast (232): the screens', () => {
  it('Settings › Chat appearance opens Accessibility, which reuses the text size panel', () => {
    expect(settings).toMatch(/label=\{tr\("Accessibility"\)\}[\s\S]{0,160}onTap=\{\(\) => setModal\('accessibility'\)\}/);
    expect(settings).toMatch(/modal === 'accessibility' && \([\s\S]{0,400}<AccessibilityPanel/);
    expect(settings).toMatch(/onHighContrast=\{v => updateSetting\('high_contrast', v\)\}/);
    expect(settings).toMatch(/onOpenTextSize=\{\(\) => setModal\('font_size'\)\}/);
  });

  it('every visible text goes through tr() and exists in the four languages', () => {
    const keys = [...panel.matchAll(/tr\("([^"]+)"\)/g)].map((m) => m[1]);
    expect(keys.length).toBeGreaterThanOrEqual(12);
    for (const l of ['es', 'de', 'ru', 'zh']) {
      const dict = JSON.parse(read(`lib/i18n/messages/${l}.json`)) as Record<string, string>;
      for (const k of keys) expect(dict[k], `${l}: ${k}`).toBeTruthy();
    }
    expect(panel).not.toMatch(/>\s*[A-Z][a-z]+ [a-z]+[^<{]*</);
  });

  it('one switch with its label, a status as icon and word, nothing on hover, nothing that pulses', () => {
    expect(panel).toMatch(/<LdSwitch checked=\{on\} onChange=\{onHighContrast\} label=\{tr\("More contrast"\)\} \/>/);
    expect(panel).toMatch(/motion \? <Check[\s\S]{0,80}<Minus[\s\S]{0,80}motion \? tr\("On"\) : tr\("Off"\)/);
    expect(panel).not.toMatch(/hover:|group-hover|animate-|onMouseEnter|window\.confirm/);
    expect(panel).toMatch(/aria-label=\{tr\("Back"\)\}/);
    expect(panel).toMatch(/aria-label=\{tr\("Close"\)\}/);
  });

  it('says what the code does: no reduce-motion switch, no voice note captions', () => {
    expect(panel.match(/<LdSwitch/g)).toHaveLength(1);
    expect(panel).not.toMatch(/tr\("[^"]*[Cc]aption/);
    expect(panel).toMatch(/href="\/support"/);
  });
});
