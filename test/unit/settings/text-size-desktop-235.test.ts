/** Design 235 (14 Dec 2026): text size on a computer — the same five stops, plus the browser zoom note. */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';

const settings = fs.readFileSync('components/chat/LedgerSettingsFull.tsx', 'utf8');
const KEY = 'On a computer you can also enlarge the whole window with Ctrl + and Ctrl − (⌘ + and ⌘ − on a Mac).';

describe('text size on desktop (235)', () => {
  it('shows the zoom note only from the desktop breakpoint, not on phones', () => {
    expect(settings).toContain('<div className="hidden md:block" data-testid="text-size-desktop-note">');
    expect(settings).toContain(`tr("${KEY}")`);
  });
  it('keeps the five stops and the synced text_size (226 unchanged)', () => {
    expect(settings).toContain('data-testid="text-size"');
    expect(settings).toContain("onClick={() => updateSetting('text_size', i)}");
  });
  it('the note is translated in es, de, ru and zh', () => {
    for (const l of ['es', 'de', 'ru', 'zh']) {
      const d = JSON.parse(fs.readFileSync(`lib/i18n/messages/${l}.json`, 'utf8')) as Record<string, string>;
      expect(d[KEY], l).toBeTruthy();
    }
  });
});
