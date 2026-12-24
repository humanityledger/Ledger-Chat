/**
 * Design 234 (Emoji: the device's own or Twemoji), 24 Dec 2026 (ficha docs/plan/fichas/234-emoji-de-la-app.md).
 * Settings › Chat appearance › Emoji. The synced setting emoji_style puts data-emoji="app" on <html>, and
 * app/ledger-tokens.css fills the --font-emoji slot of every type stack with Twemoji, served from our own site.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { EMOJI_ATTR, EMOJI_FONT_URL, EMOJI_LICENSE_URL, EMOJI_SAMPLE, EMOJI_STYLES, applyEmojiStyle, emojiStyleOf, isEmojiStyle } from '@/lib/chat/emoji-style';
import { CHAT_FONTS } from '@/lib/chat/fonts';
import { DEFAULT_PXE_SETTINGS, SYNCED_SETTING_KEYS } from '@/lib/settings/schema';
import { sanitizeSyncedSettings } from '@/lib/settings/sanitize';
import { SETTING_EFFECTS } from '@/lib/settings/effects';

const read = (p: string) => fs.readFileSync(p, 'utf8');
const tokens = read('app/ledger-tokens.css');
const panel = read('components/chat/settings/EmojiStylePanel.tsx');
const settings = read('components/chat/LedgerSettingsFull.tsx');
const engine = read('lib/wallet/SettingsEnginePXE.ts');

function fakeEl() {
  const attrs = new Map<string, string>([['lang', 'es']]);
  return { attrs, setAttribute: (n: string, v: string) => void attrs.set(n, v), removeAttribute: (n: string) => void attrs.delete(n) };
}

describe('Emoji (234): the logic', () => {
  it('two styles, and only a stored "app" turns Twemoji on', () => {
    expect(EMOJI_STYLES).toEqual(['system', 'app']);
    expect(emojiStyleOf('app')).toBe('app');
    for (const v of ['system', undefined, null, '', 'APP', 'twemoji', true, 1, {}, []]) expect(emojiStyleOf(v), String(v)).toBe('system');
    expect(isEmojiStyle('app')).toBe(true);
    expect(isEmojiStyle('system')).toBe(true);
    for (const v of ['', 'apple', 'App', 0, null]) expect(isEmojiStyle(v), String(v)).toBe(false);
  });

  it('sets and clears the attribute the stylesheet reads, idempotent, without touching others', () => {
    const el = fakeEl();
    applyEmojiStyle(el, 'app');
    applyEmojiStyle(el, 'app');
    expect(el.attrs.get(EMOJI_ATTR)).toBe('app');
    expect(el.attrs.get('lang')).toBe('es');
    applyEmojiStyle(el, 'bogus');
    expect(el.attrs.has(EMOJI_ATTR)).toBe(false);
    applyEmojiStyle(el, 'system');
    expect(el.attrs.has(EMOJI_ATTR)).toBe(false);
    expect(() => applyEmojiStyle(null, 'app')).not.toThrow();
  });
});

describe('Emoji (234): the synced setting', () => {
  it('defaults to the device, syncs, and only the two values are kept', () => {
    expect(DEFAULT_PXE_SETTINGS.emoji_style).toBe('system');
    expect(SYNCED_SETTING_KEYS.has('emoji_style')).toBe(true);
    expect(sanitizeSyncedSettings({ emoji_style: 'app' })).toEqual({ emoji_style: 'app' });
    expect(sanitizeSyncedSettings({ emoji_style: 'system' })).toEqual({ emoji_style: 'system' });
    for (const v of ['twemoji', '', 'APP', true, 1]) expect(sanitizeSyncedSettings({ emoji_style: v }), String(v)).toEqual({});
  });

  it('has its effect in the engine, applied on load and on change', () => {
    const fx = SETTING_EFFECTS.emoji_style;
    expect(fx && 'effect' in fx ? fx.effect : '').toBe('lib/wallet/SettingsEnginePXE.ts');
    expect(engine).toMatch(/import \{ applyEmojiStyle \} from '@\/lib\/chat\/emoji-style';/);
    expect(engine).toMatch(/case 'emoji_style':\s*applyEmojiStyle\(html, value\);\s*break;/);
  });
});

describe('Emoji (234): the stylesheet and the file', () => {
  it('the face is ours, versioned, and the file is the one in public/', () => {
    expect(EMOJI_FONT_URL).toMatch(/^\/fonts\/twemoji\/twemoji-mozilla-\d+\.\d+\.\d+\.woff2$/);
    const file = `public${EMOJI_FONT_URL}`;
    expect(fs.existsSync(file)).toBe(true);
    expect(fs.statSync(file).size).toBeLessThan(520_000);
    expect(fs.readFileSync(file).subarray(0, 4).toString('latin1')).toBe('wOF2');
    expect(tokens).toContain(`src: url('${EMOJI_FONT_URL}') format('woff2')`);
    expect(tokens).not.toMatch(/twemoji[^'"]*\.(?:svg|png)|cdn|jsdelivr|unpkg|twimg/i);
    const lic = read(`public${EMOJI_LICENSE_URL}`);
    expect(lic).toMatch(/SIL OPEN FONT LICENSE/);
    expect(lic).toMatch(/CC-BY-4\.0|CC BY 4\.0/);
  });

  it('is used only when chosen: the slot names a family that does not exist until data-emoji="app"', () => {
    expect(tokens).toMatch(/--font-emoji: "Ledger Emoji Off";/);
    expect(tokens).toMatch(/html\[data-emoji="app"\] \{ --font-emoji: "Ledger Emoji"; \}/);
    expect(tokens).not.toMatch(/@font-face \{ font-family: "Ledger Emoji Off"/);
    for (const v of ['--font-text', '--font-display', '--font-code']) {
      const line = tokens.split('\n').find((l) => l.trim().startsWith(`${v}:`)) ?? '';
      expect(line, v).toContain('var(--font-emoji)');
      // After our own faces (so letters stay ours), before the device's (so the device's emoji never win).
      expect(line.indexOf('var(--font-emoji)'), v).toBeGreaterThan(line.indexOf('Reserve') > -1 ? line.indexOf('Reserve') : line.indexOf('-cyr)'));
    }
    for (const f of CHAT_FONTS) {
      if (f.stack.startsWith('var(--font-')) continue;
      expect(f.stack, f.id).toMatch(/var\(--font-emoji\), (?:sans-serif|serif)$/);
    }
  });

  it('never draws letters, digits, ©, ® or ™ with it', () => {
    const m = tokens.match(/font-family: "Ledger Emoji";[^}]*unicode-range: ([^;]+);/);
    expect(m).not.toBeNull();
    const ranges = m![1].split(',').map((r) => r.trim().replace('U+', '').split('-').map((h) => parseInt(h, 16)));
    for (const [a, b = a] of ranges) {
      expect(a).toBeGreaterThan(0xff);
      expect(b).toBeGreaterThanOrEqual(a);
      expect(0x2122 >= a && 0x2122 <= b).toBe(false);
      expect(0xe000 <= a && b <= 0xf8ff, 'private use').toBe(false);
    }
    // Every emoji of the board's sample is inside the range.
    for (const ch of [...EMOJI_SAMPLE.replace(/\s/g, '')]) {
      const cp = ch.codePointAt(0)!;
      expect(ranges.some(([a, b = a]) => cp >= a && cp <= b), ch).toBe(true);
    }
  });
});

describe('Emoji (234): the screen', () => {
  it('Settings › Chat appearance has the row, with its value, and opens the panel', () => {
    expect(settings).toMatch(/label=\{tr\("Emoji"\)\}\s*value=\{emojiStyleOf\(settings\.emoji_style\) === 'app' \? tr\("Twemoji"\) : tr\("Your device's"\)\}\s*onTap=\{\(\) => setModal\('emoji_style'\)\}/);
    expect(settings).toMatch(/modal === 'emoji_style' && \([\s\S]{0,200}<EmojiStylePanel value=\{settings\.emoji_style\} onChange=\{v => updateSetting\('emoji_style', v\)\}/);
  });

  it('one radio group with the two choices, the sample drawn live, the credit and the licence', () => {
    expect(panel.match(/<LdRadioGroup/g)).toHaveLength(1);
    expect(panel).toMatch(/value: 'system', label: tr\("Your device's"\)/);
    expect(panel).toMatch(/value: 'app', label: tr\("Twemoji"\)/);
    expect(panel).toMatch(/\{EMOJI_SAMPLE\}/);
    expect(panel).toMatch(/data-emoji-style=\{style\}/);
    expect(panel).toMatch(/tr\("Twemoji art by Twitter and contributors, CC BY 4\.0\."\)/);
    expect(panel).toMatch(/href=\{EMOJI_LICENSE_URL\}/);
    expect(panel).not.toMatch(/fontFamily/);
  });

  it('says what the code does: not "Ledger Chat\'s" emoji, nothing on hover, nothing that pulses', () => {
    expect(panel).not.toMatch(/tr\("[^"]*Ledger Chat/);
    expect(panel).not.toMatch(/hover:|group-hover|animate-|onMouseEnter|window\.confirm/);
    expect(panel).toMatch(/aria-label=\{tr\("Close"\)\}/);
    expect(panel).toMatch(/<h3 className="ld-title">/);
  });

  it('every visible text goes through tr() and exists in the four languages', () => {
    const keys = [...panel.matchAll(/tr\("([^"]+)"\)/g)].map((m) => m[1]);
    expect(keys.length).toBeGreaterThanOrEqual(9);
    for (const l of ['es', 'de', 'ru', 'zh']) {
      const dict = JSON.parse(read(`lib/i18n/messages/${l}.json`)) as Record<string, string>;
      for (const k of keys) expect(dict[k], `${l}: ${k}`).toBeTruthy();
    }
  });

  it('the shots script opens it and switches to Twemoji', () => {
    const shots = read('scripts/ui/screenshots.mjs');
    expect(shots).toMatch(/harness-settings-emoji-390x844\.png/);
    expect(shots).toMatch(/harness-settings-emoji-app-390x844\.png/);
  });
});
