/** Designs 225 (theme) and 231 (dark theme on desktop), 14 Dec 2026: the Appearance studio on the board structure. */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { CHAT_THEMES, DARK_THEMES_NOTE, DEFAULT_CHAT_THEME_ID, chatThemeHint, contrastRatio } from '@/lib/chat/themes';

const src = fs.readFileSync('components/chat/ThemePickerSheet.tsx', 'utf8');
const dicts = ['es', 'de', 'ru', 'zh'].map((l) => JSON.parse(fs.readFileSync(`lib/i18n/messages/${l}.json`, 'utf8')) as Record<string, string>);

describe('theme hint (225)', () => {
  it('Classic is the default; every other theme is optional', () => {
    expect(chatThemeHint({ id: DEFAULT_CHAT_THEME_ID })).toBe('The default theme of Ledger Chat.');
    const others = CHAT_THEMES.filter((t) => t.id !== DEFAULT_CHAT_THEME_ID);
    expect(others.length).toBeGreaterThan(0);
    for (const t of others) expect(chatThemeHint(t)).toBe('Optional. It changes only how you see Ledger Chat.');
  });

  it('the note under the dark themes is true: each dark theme keeps 4.5:1 for text', () => {
    const dark = CHAT_THEMES.filter((t) => t.dark);
    expect(dark.length).toBeGreaterThan(0);
    for (const t of dark) {
      expect(contrastRatio(t.receivedText, t.received)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(t.meta, t.canvas)).toBeGreaterThanOrEqual(4.5);
    }
    expect(DARK_THEMES_NOTE).toContain('4.5:1');
  });

  it('both texts are translated in es, de, ru and zh', () => {
    for (const d of dicts) {
      for (const k of [chatThemeHint({ id: DEFAULT_CHAT_THEME_ID }), chatThemeHint({ id: 'midnight' }), DARK_THEMES_NOTE]) {
        expect(d[k], k).toBeTruthy();
      }
    }
  });
});

describe('Appearance studio structure (225, 231)', () => {
  it('uses the ld title, meta, label and a 44 px close button', () => {
    expect(src).toContain('className="ld-title"');
    expect(src).toContain('className="ld-meta truncate"');
    expect(src).toContain('className="ld-label flex items-baseline gap-2 !mb-2.5"');
    expect(src).toContain('className={`ld-icon-btn ${FOCUS}`}');
  });

  it('says what the chosen theme is, and notes the dark themes under their group', () => {
    expect(src).toContain('data-testid="theme-hint"');
    expect(src).toContain('tr(chatThemeHint(theme))');
    expect(src).toMatch(/group === "Dark" && \(\s*<div className="ld-note mt-3" data-testid="dark-themes-note">/);
    expect(src).toContain('tr(DARK_THEMES_NOTE)');
  });

  it('the chosen tile has an ink ring and a 24 px check; nothing moves or changes on hover', () => {
    expect(src).toContain('const RING_ON = "shadow-[0_0_0_2px_var(--ld-ink)]";');
    expect(src).toContain('className="absolute top-1.5 right-1.5 w-6 h-6');
    expect(src).not.toMatch(/group-hover:|hover:shadow/);
  });

  it('nothing under 12 px, and the tab counts use the tertiary token', () => {
    expect(src).not.toMatch(/fontSize: 11(\.\d+)?\b|text-\[11(\.\d+)?px\]/);
    expect(src).not.toContain("color: '#727a88'");
  });

  it('still applies each choice at once (behaviour unchanged)', () => {
    expect(src).toContain('onSelect={() => onSelectTheme(t)}');
    expect(src).toContain('onSelect={() => onSelectBubbleStyle(b.id)}');
  });
});
