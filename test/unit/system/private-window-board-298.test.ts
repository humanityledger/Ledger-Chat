/**
 * Design 298 (23 Dec 2026): «You are in a private window». The check already existed (V06,
 * lib/system/deviceChecks.ts: app/layout.tsx falls back to sessionStorage and marks the page); this
 * fixes the sheet to the board: the warn tone, what is erased, the way out, «Continue anyway».
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { PRIVATE_SEEN_KEY, privateStorageNoticeDue } from '@/lib/system/deviceChecks';

const read = (p: string) => fs.readFileSync(p, 'utf8');
const checks = read('components/system/DeviceChecks.tsx');
const sheet = checks.slice(checks.indexOf('<Sheet open={active && privateTab'), checks.indexOf('</Sheet>', checks.indexOf('<Sheet open={active && privateTab')));
const dict = (l: string) => JSON.parse(read(`lib/i18n/messages/${l}.json`)) as Record<string, string>;

const doc = (v: string | null) => ({ documentElement: { getAttribute: () => v } });
const session = (seen: boolean) => ({ getItem: (k: string) => (k === PRIVATE_SEEN_KEY && seen ? '1' : null) });

describe('298 private window: when', () => {
  it('only when the page fell back to sessionStorage, once per tab', () => {
    expect(privateStorageNoticeDue(doc('session'), session(false))).toBe(true);
    expect(privateStorageNoticeDue(doc('session'), session(true))).toBe(false);
    expect(privateStorageNoticeDue(doc(null), session(false))).toBe(false);
    expect(privateStorageNoticeDue(doc('local'), session(false))).toBe(false);
    expect(privateStorageNoticeDue(undefined, session(false))).toBe(false);
  });
  it('a storage that throws never shows it', () => {
    expect(privateStorageNoticeDue(doc('session'), { getItem: () => { throw new Error('SecurityError'); } })).toBe(false);
  });
  it('the page is marked by the same inline script that falls back', () => {
    expect(read('app/layout.tsx')).toContain("document.documentElement.setAttribute('data-hl-storage','session')");
  });
});

describe('298 private window: the sheet', () => {
  it('the board: warn tone, what is erased, the way out, Continue anyway', () => {
    expect(sheet).toContain('data-testid="private-window-notice"');
    expect(sheet).toContain('bg-[var(--ld-warn-bg)] text-[var(--ld-warn)]');
    expect(sheet).toContain('t("When you close this window, everything Ledger Chat keeps in this browser is erased, the chats it downloaded too. Next time you sign in again, as on a new device.")');
    expect(sheet).toContain('t("To use Ledger Chat every day, open it in a normal window or install it as an app.")');
    expect(sheet).toContain('t("Continue anyway")');
    expect(sheet).toContain('onClick={closePrivate}');
  });
  it('does not promise what the app cannot know', () => {
    // A passkey made in a private window may not outlive it: no «your account is not lost».
    expect(sheet).not.toMatch(/account is not lost|not lose your account/i);
    expect(sheet).not.toMatch(/#25D366|#2754D6|animate-|repeat:\s*Infinity/i);
  });
  it('installing is something the app offers', () => {
    expect(fs.existsSync('public/manifest.json') || fs.existsSync('app/manifest.ts')).toBe(true);
    expect(read('components/mobile/PWAInstallBanner.tsx')).toContain('beforeinstallprompt');
  });
  it('its words are in es, de, ru and zh', () => {
    const keys = [...sheet.matchAll(/\bt\("([^"]+)"\)/g)].map((m) => m[1]);
    expect(keys.length).toBe(4);
    for (const l of ['es', 'de', 'ru', 'zh']) {
      const d = dict(l);
      expect(keys.filter((k) => !d[k]), l).toEqual([]);
    }
  });
});
