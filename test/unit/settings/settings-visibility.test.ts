/**
 * Settings, what was hard to see (24 Dec 2026): the identity card is centred when the list is wider than
 * the card, section titles and notes keep their distance from the card they belong to, the storage rows
 * put the explanation under the name, and no two rows of the first screen share an icon by accident.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';

const read = (p: string) => readFileSync(p, 'utf8');
const settings = read('components/chat/LedgerSettingsFull.tsx');
const identity = read('components/personhood/IdentitySettingsPanel.tsx');

describe('Settings: visibility', () => {
  it('centres the identity card in the list, and uses the full size only where it fits', () => {
    expect(identity).toMatch(/<div className="flex justify-center"><IdentityCard compact /);
    expect(identity).toContain('<IdentityCard large={roomy}');
    expect(identity).toContain('ResizeObserver');
  });

  it('margins on the ld- text classes are important: ledger-ds.css loads after Tailwind and sets margin: 0', () => {
    const files = ['components/chat/LedgerSettingsFull.tsx', ...readdirSync('components/chat/settings').filter((f) => f.endsWith('.tsx')).map((f) => `components/chat/settings/${f}`)];
    const ignored: string[] = [];
    for (const f of files) {
      for (const m of read(f).matchAll(/className="([^"]*)"/g)) {
        const names = m[1].split(' ');
        if (names.some((n) => /^ld-(display|title|body|meta|small|label)$/.test(n)) && names.some((n) => /^m[tby]-/.test(n))) ignored.push(`${f}: ${m[1]}`);
      }
    }
    expect(ignored).toEqual([]);
  });

  it('storage: the explanation goes under the name of each kind, not glued to it', () => {
    expect(settings).toMatch(/className="ld-body block"[^>]*>\{r\.label\}/);
    expect(settings).toContain('<span className="ld-small block">{r.hint}</span>');
  });

  it('every row of the first screen has an icon of its own', () => {
    const list = settings.slice(settings.indexOf('const SETTINGS_SECTIONS'), settings.indexOf('const SECTION_ICON'));
    const glyphs = [...list.matchAll(/glyph: '([a-z]+)'/g)].map((m) => m[1]);
    expect(glyphs.length).toBeGreaterThan(10);
    expect(new Set(glyphs).size).toBe(glyphs.length);
    const icons = settings.slice(settings.indexOf('const SECTION_ICON'), settings.indexOf('const PROFILE_TABS'));
    for (const g of glyphs) expect(icons, g).toMatch(new RegExp(`\\b${g}: [A-Z]`));
  });
});
