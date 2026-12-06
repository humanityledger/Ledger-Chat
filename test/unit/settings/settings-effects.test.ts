/**
 * Every synced setting does something (6 Dec 2026). lib/settings/effects.ts names, for each key of
 * DEFAULT_PXE_SETTINGS, the file where it takes effect; this test holds the registry to the code.
 * Before: 90 keys, of which 16 lived only in an old settings screen nothing opened and 24 only in
 * the schema; 12 more were written to storage nobody read (onion hops, MEV protection, custom RPC,
 * ghost auto-reply…). They are gone from the schema, the screen and the code that applied them.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { DEFAULT_PXE_SETTINGS } from '@/lib/settings/schema';
import { SETTING_EFFECTS } from '@/lib/settings/effects';
import { sanitizeSyncedSettings } from '@/lib/settings/sanitize';

const read = (p: string) => fs.readFileSync(p, 'utf8');
const keys = Object.keys(DEFAULT_PXE_SETTINGS);

describe('settings effects registry', () => {
  it('has exactly one entry per synced key', () => {
    expect(Object.keys(SETTING_EFFECTS).sort()).toEqual([...keys].sort());
  });

  it('every effect names a file that exists and uses the key', () => {
    for (const [key, e] of Object.entries(SETTING_EFFECTS)) {
      if (!('effect' in e)) continue;
      expect(fs.existsSync(e.effect), `${key}: ${e.effect}`).toBe(true);
      expect(read(e.effect), `${key} in ${e.effect}`).toMatch(new RegExp(`\\b${key}\\b`));
      expect(e.what.length, key).toBeGreaterThan(8);
    }
  });

  it('every key the settings screen writes has an effect, not a retirement', () => {
    const screen = read('components/chat/LedgerSettingsFull.tsx');
    const written = new Set([...screen.matchAll(/updateSetting\(\s*'(\w+)'/g)].map((m) => m[1]));
    for (const k of written) {
      if (!(k in DEFAULT_PXE_SETTINGS)) continue;
      expect('effect' in SETTING_EFFECTS[k as keyof typeof SETTING_EFFECTS], k).toBe(true);
    }
  });
});

describe('nothing writes a setting the schema does not have', () => {
  it('updateSetting, updateBatch and pxeEngine.mutate only use synced keys', () => {
    const files = ['components/chat/LedgerSettingsFull.tsx', 'components/chat/LedgerChatOnboarding.tsx', 'components/terminal/LedgerChatV2.tsx', 'components/i18n/LanguagePicker.tsx'];
    const unknown: string[] = [];
    for (const f of files) {
      const src = read(f);
      for (const m of src.matchAll(/(?:updateSetting|pxeEngine\.mutate\([^,]+,)\s*\(?\s*'(\w+)'/g)) if (!(m[1] in DEFAULT_PXE_SETTINGS)) unknown.push(`${f}: ${m[1]}`);
      for (const b of src.matchAll(/updateBatch\(\s*\{([^}]*)\}/g)) {
        for (const k of b[1].matchAll(/(?:^|[,{\s])(\w+)\s*:/g)) if (!(k[1] in DEFAULT_PXE_SETTINGS)) unknown.push(`${f}: ${k[1]}`);
      }
    }
    expect(unknown).toEqual([]);
  });
});

describe('retired settings and the old screen are gone', () => {
  it('the old chat settings screen is deleted and nothing opens it', () => {
    expect(fs.existsSync('components/terminal/LedgerChatSettings.tsx')).toBe(false);
    const chat = read('components/terminal/LedgerChatV2.tsx');
    expect(chat).not.toMatch(/<LedgerChatSettings\b/);
    expect(chat).not.toMatch(/import\('\.\/LedgerChatSettings'\)/);
  });

  it('settings that promised what the code never did are not synced', () => {
    for (const k of ['tor_routing', 'protectIP', 'onion_hops', 'twoStep', 'appLock', 'mev_protection', 'custom_rpc_url', 'ghost_auto_reply', 'passcode_enabled', 'time_format', 'badge_count', 'theme']) {
      expect(k in DEFAULT_PXE_SETTINGS, k).toBe(false);
      expect(sanitizeSyncedSettings({ [k]: true }), k).toEqual({});
    }
  });

  it('nothing writes storage only the retired settings used', () => {
    const fx = read('lib/hooks/useSettingsEffect.ts');
    for (const gone of ['ledger_onion_hops', 'ledger_mev_protection', 'ledger_custom_rpc', '__ledger_ghost_reply']) expect(fx).not.toContain(gone);
  });
});

describe('language between devices', () => {
  it('never chosen is empty, and only a language another device chose is applied', () => {
    expect(DEFAULT_PXE_SETTINGS.language).toBe('');
    const engine = read('lib/wallet/SettingsEnginePXE.ts');
    expect(engine).toMatch(/if \(typeof \(pending as any\)\?\.language === 'string'\) syncRemoteLocale\(migrated\.language\);/);
    expect(engine).not.toMatch(/\|\| serverNewer\) syncRemoteLocale/);
    expect(engine).toMatch(/!\(LOCALES as readonly string\[\]\)\.includes\(nextLang\)\) return;/);
  });

  it('the chat no longer overwrites <html lang> (the layout sets it from the locale)', () => {
    expect(read('lib/hooks/useSettingsEffect.ts')).not.toMatch(/document\.documentElement\.lang =/);
    expect(read('app/layout.tsx')).toMatch(/<html lang=\{HTML_LANG\[locale\]\}/);
  });
});
