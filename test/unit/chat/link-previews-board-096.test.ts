/**
 * Design 096 (22 Dec 2026): link previews can be turned off (ficha docs/plan/fichas/096-vistas-previas.md).
 * On by default, as before. Off: nothing is asked of /api/link-preview, from a bubble or the composer,
 * and so no picture or icon is loaded from the linked site. The row says the site sees the IP address.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { DEFAULT_PXE_SETTINGS, SYNCED_SETTING_KEYS } from '@/lib/settings/schema';
import { sanitizeSyncedSettings } from '@/lib/settings/sanitize';
import { SETTING_EFFECTS } from '@/lib/settings/effects';
import { LINK_PREVIEWS_EVENT, LINK_PREVIEWS_STORAGE_KEY, linkPreviewsEnabled, setLinkPreviewsEnabled } from '@/lib/chat/link-previews';

const read = (p: string) => fs.readFileSync(p, 'utf8');

describe('the setting (096)', () => {
  it('is on by default and synced', () => {
    expect(DEFAULT_PXE_SETTINGS.link_previews).toBe(true);
    expect(SYNCED_SETTING_KEYS.has('link_previews')).toBe(true);
  });
  it('the sanitizer keeps true and false and drops any other type', () => {
    expect(sanitizeSyncedSettings({ link_previews: false })).toEqual({ link_previews: false });
    expect(sanitizeSyncedSettings({ link_previews: true })).toEqual({ link_previews: true });
    expect(sanitizeSyncedSettings({ link_previews: 'off' })).toEqual({});
    expect(sanitizeSyncedSettings({ link_previews: 0 })).toEqual({});
  });
  it('takes effect in the preview hook', () => {
    expect(SETTING_EFFECTS.link_previews).toMatchObject({ effect: 'components/chat/LedgerLinkPreview.tsx' });
  });
});

describe('this device mirror (096)', () => {
  let store: Record<string, string>;
  let events: Event[];
  beforeEach(() => {
    store = {};
    events = [];
    (globalThis as any).localStorage = {
      getItem: (k: string) => (k in store ? store[k] : null),
      setItem: (k: string, v: string) => { store[k] = v; },
      removeItem: (k: string) => { delete store[k]; },
    };
    (globalThis as any).dispatchEvent = (e: Event) => { events.push(e); return true; };
  });
  afterEach(() => {
    delete (globalThis as any).localStorage;
    delete (globalThis as any).dispatchEvent;
  });
  it('is on with nothing stored', () => {
    expect(linkPreviewsEnabled()).toBe(true);
  });
  it('off stores the mark, on removes it, and each change is announced', () => {
    setLinkPreviewsEnabled(false);
    expect(store[LINK_PREVIEWS_STORAGE_KEY]).toBe('off');
    expect(linkPreviewsEnabled()).toBe(false);
    setLinkPreviewsEnabled(true);
    expect(LINK_PREVIEWS_STORAGE_KEY in store).toBe(false);
    expect(linkPreviewsEnabled()).toBe(true);
    expect(events.map((e) => e.type)).toEqual([LINK_PREVIEWS_EVENT, LINK_PREVIEWS_EVENT]);
    expect(events.map((e) => (e as CustomEvent).detail.on)).toEqual([false, true]);
  });
  it('without storage it stays on and never throws', () => {
    (globalThis as any).localStorage = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); }, removeItem: () => { throw new Error('blocked'); } };
    expect(linkPreviewsEnabled()).toBe(true);
    expect(() => setLinkPreviewsEnabled(false)).not.toThrow();
    delete (globalThis as any).localStorage;
    expect(linkPreviewsEnabled()).toBe(true);
  });
});

describe('nothing is asked with previews off (096)', () => {
  it('the bubble hook only fetches for the URL it keeps when the setting is on', () => {
    const src = read('components/chat/LedgerLinkPreview.tsx');
    expect(src).toContain('const enabled = useLinkPreviewsEnabled();');
    expect(src).toContain('const url = enabled ? rawUrl : null;');
    // The one fetch reads `url`, never the raw one.
    expect(src.match(/fetch\(/g)).toHaveLength(1);
    expect(src).toMatch(/fetch\(`\/api\/link-preview\?url=\$\{encodeURIComponent\(url\)\}`/);
    expect(src).toContain('window.addEventListener(LINK_PREVIEWS_EVENT, read)');
  });
  it('the composer asks nothing either', () => {
    const src = read('components/terminal/LedgerChatV2.tsx');
    expect(src).toContain("if (!match || !linkPreviewsEnabled()) { setLinkPreview(null); return; }");
    expect(src).toContain("import { linkPreviewsEnabled } from '@/lib/chat/link-previews';");
  });
  it('a change on another device reaches this one', () => {
    const src = read('lib/wallet/SettingsEnginePXE.ts');
    expect(src).toContain("if (typeof accepted.link_previews === 'boolean') setLinkPreviewsEnabled(accepted.link_previews);");
  });
});

describe('the Privacy row (096)', () => {
  const src = read('components/chat/LedgerSettingsFull.tsx');
  it('writes link_previews, on unless turned off, and applies it at once', () => {
    expect(src).toContain('toggle={settings.link_previews !== false}');
    expect(src).toContain("onToggle={v => { setLinkPreviewsEnabled(v); updateSetting('link_previews', v); }}");
  });
  it('says who reads what, in the four languages', () => {
    const keys = ['Link previews', 'Our server reads the page. Its picture and icon load from that site, which sees your IP address.'];
    for (const k of keys) expect(src).toContain(`tr("${k}")`);
    for (const l of ['es', 'de', 'ru', 'zh']) {
      const d = JSON.parse(read(`lib/i18n/messages/${l}.json`).replace(/^\uFEFF/, ''));
      for (const k of keys) expect(d[k], `${l}: ${k}`).toBeTruthy();
    }
  });
  it('the board no longer calls it a proposed function', () => {
    const gen = read('docs/design/canvas/gen/s2.py');
    expect(gen).not.toContain('[FUNCIÓN PROPUESTA] Sin vista previa');
    expect(gen).toContain('Sin vista previa: están desactivadas en Privacidad.');
  });
});
