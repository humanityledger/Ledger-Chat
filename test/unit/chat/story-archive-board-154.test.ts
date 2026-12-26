/**
 * Design 154 (23 Dec 2026, wave 72): archived stories. Ficha docs/plan/fichas/154-historias-archivadas.md.
 * With `story_archive` on, each device that opens Stories keeps a copy of your own active stories in
 * IndexedDB and shows it once the 24 hours are up. Nothing new reaches our server but the setting.
 */
import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import {
  archiveDayLabel, archiveEntryFor, deleteStoryArchive, expiredArchive, storiesToArchive, storyArchive, storyArchiveDbName,
  type ArchivedStory, type StoryLike,
} from '@/lib/chat/story-archive';
import { DEFAULT_PXE_SETTINGS } from '@/lib/settings/schema';
import { SETTING_EFFECTS } from '@/lib/settings/effects';
import { sanitizeSyncedSettings } from '@/lib/settings/sanitize';
import { SERVER_CAN_READ } from '@/lib/privacy/server-sees';

const read = (p: string) => fs.readFileSync(p, 'utf8');
const code = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\{\/\*[\s\S]*?\*\/\}/g, '');
const LOCALES = ['es', 'de', 'ru', 'zh'] as const;
const dicts = Object.fromEntries(LOCALES.map((l) => [l, Object.assign({}, ...[`${l}.json`, ...fs.readdirSync(`lib/i18n/messages/${l}.d`).map((f) => `${l}.d/${f}`)].map((f) => JSON.parse(read(`lib/i18n/messages/${f}`)))) as Record<string, string>]));
const keysIn = (src: string) => [...src.matchAll(/\b(?:t|tr)\(\s*(["'])((?:\\.|(?!\1).)*)\1/g)].map((m) => m[2].replace(/\\'/g, "'").replace(/\\"/g, '"'));
const translated = (k: string) => LOCALES.every((l) => typeof dicts[l][k] === 'string' && dicts[l][k].trim().length > 0);

const sheet = read('components/chat/status/StoryArchiveSheet.tsx');
const hook = read('components/chat/status/useStoryArchive.ts');
const tab = read('components/chat/LedgerUpdatesTab.tsx');
const wipe = read('lib/settings/localWipe.ts');
const harness = read('components/chat/e2e/ChatSheetsHarness.tsx');
const shots = read('scripts/ui/screenshots.mjs');
const map = read('docs/design/INTEGRATION_MAP.md');
const pending = read('docs/design/PENDIENTE_2026-12-14.md');

const ME = '0xAbCdEf0000000000000000000000000000000001';
const SARA = '0x1111111111111111111111111111111111111111';
const NOW = Date.UTC(2026, 11, 23, 12);
const H = 3_600_000;
const story = (id: string, over: Partial<StoryLike> = {}): StoryLike => ({
  id, authorAddress: ME, contentUrl: `Texto ${id}`, mediaType: 'text', createdAt: NOW - 2 * H, expiresAt: NOW + 22 * H, ...over,
});

describe('what is copied (154)', () => {
  it('only your own active stories of a known kind, not yet archived, once each', () => {
    const list = [
      story('a'),
      story('b', { authorAddress: SARA }),
      story('c', { expiresAt: NOW - 1 }),
      story('d', { mediaType: 'audio' }),
      story('e', { contentUrl: '   ' }),
      story('f', { mediaType: 'image', contentUrl: 'https://x/y' }),
      story('g', { createdAt: 'not a date' }),
      story('a'),
      story('h'),
    ];
    const out = storiesToArchive(list, ME.toLowerCase(), new Set(['h']), NOW);
    expect(out.map((s) => s.id)).toEqual(['a', 'f']);
    expect(storiesToArchive(list, '', new Set(), NOW)).toEqual([]);
  });
  it('the entry keeps the text, or leaves the media to the caller', () => {
    expect(archiveEntryFor(story('a'), NOW)).toEqual({ id: 'a', kind: 'text', text: 'Texto a', createdAt: NOW - 2 * H, expiresAt: NOW + 22 * H, savedAt: NOW });
    const media = archiveEntryFor(story('v', { mediaType: 'video', contentUrl: 'x' }), NOW)!;
    expect(media.kind).toBe('video');
    expect(media.text).toBeUndefined();
    expect(archiveEntryFor(story('x', { mediaType: 'gif' }), NOW)).toBeNull();
    expect(archiveEntryFor(story('y', { contentUrl: '' }), NOW)).toBeNull();
  });
  it('the sheet shows only expired copies, newest first', () => {
    const e = (id: string, createdAt: number, expiresAt: number): ArchivedStory => ({ id, kind: 'text', text: id, createdAt, expiresAt, savedAt: createdAt });
    const out = expiredArchive([e('active', NOW - H, NOW + H), e('old', NOW - 90 * H, NOW - 66 * H), e('new', NOW - 30 * H, NOW - 6 * H), e('edge', NOW - 24 * H, NOW)], NOW);
    expect(out.map((x) => x.id)).toEqual(['edge', 'new', 'old']);
  });
  it('the day comes from Intl in the app\'s language, with the year only when it is not this one', () => {
    const d = Date.UTC(2026, 11, 13, 12);
    expect(archiveDayLabel(d, 'es', NOW)).toMatch(/13/);
    expect(archiveDayLabel(d, 'es', NOW)).toMatch(/dic/);
    expect(archiveDayLabel(d, 'de', NOW)).toMatch(/Dez/);
    expect(archiveDayLabel(Date.UTC(2025, 10, 2, 12), 'es', NOW)).toMatch(/2025/);
    expect(archiveDayLabel(d, 'zz-not-a-locale-!!', NOW)).toBeTruthy();
  });
});

describe('where the copies live (154)', () => {
  it('one database per account, in lower case', () => {
    expect(storyArchiveDbName(ME)).toBe(`ledger-story-archive-${ME.toLowerCase()}`);
  });
  it('putting the same story twice keeps one; remove and clear work', async () => {
    const factory = new IDBFactory();
    const box = storyArchive(ME, factory);
    const a = archiveEntryFor(story('a'), NOW)!;
    await box.put(a);
    await box.put({ ...a, savedAt: NOW + 1 });
    await box.put(archiveEntryFor(story('b'), NOW)!);
    let all = await box.list();
    expect(all.map((x) => x.id).sort()).toEqual(['a', 'b']);
    expect(all.find((x) => x.id === 'a')?.savedAt).toBe(NOW + 1);
    await box.remove('a');
    all = await box.list();
    expect(all.map((x) => x.id)).toEqual(['b']);
    await box.clear();
    expect(await box.list()).toEqual([]);
  });
  it('another account in the same browser does not see them, and deleting the database empties it', async () => {
    const factory = new IDBFactory();
    await storyArchive(ME, factory).put(archiveEntryFor(story('a'), NOW)!);
    expect(await storyArchive(SARA, factory).list()).toEqual([]);
    await deleteStoryArchive(ME, factory);
    expect(await storyArchive(ME, factory).list()).toEqual([]);
  });
  it('without IndexedDB the store fails and deleting does not throw', async () => {
    await expect(storyArchive(ME, null).list()).rejects.toThrow();
    await expect(deleteStoryArchive(ME, null)).resolves.toBeUndefined();
  });
});

describe('the setting (154)', () => {
  it('story_archive is off by default, synced and registered', () => {
    expect(DEFAULT_PXE_SETTINGS.story_archive).toBe(false);
    expect(SETTING_EFFECTS.story_archive).toMatchObject({ effect: 'components/chat/LedgerUpdatesTab.tsx' });
    expect(sanitizeSyncedSettings({ story_archive: true })).toEqual({ story_archive: true });
    expect(sanitizeSyncedSettings({ story_archive: 'yes' })).toEqual({});
  });
  it('220 says the server keeps your settings, not the archive', () => {
    const row = SERVER_CAN_READ.find((r) => r.label === 'Your settings');
    expect(row?.note).toMatch(/Stories you archive stay on your devices/);
    expect(row?.evidence).toContain('lib/settings/store.ts');
  });
});

describe('the tab and the sheet (154)', () => {
  it('the tab copies only with the setting on, and a deleted story leaves the archive', () => {
    expect(tab).toContain('const archiveOn = Boolean(ledgerSettings.story_archive);');
    expect(tab).toContain('useStoryArchive(myAddress, mine, archiveOn)');
    expect(tab).toMatch(/if \(!res\.ok\) throw new Error\(\);\s*void archive\.forget\(id\);/);
    expect(tab).toContain("onToggle={(next) => { void updateSetting('story_archive', next); }}");
    expect(tab).toContain('data-testid="story-archive-row"');
    expect(hook).toMatch(/if \(!enabled \|\| !me \|\| !loaded \|\| busy\.current\) return;/);
    expect(hook).toContain('loadStatusMediaBlob(media)');
    expect(hook).toContain('if (forgotten.current.has(entry.id)) continue;');
    expect(hook).not.toMatch(/fetch\(/);
  });
  it('the sheet is the board: title, "Only you see them", the grid by day and the switch with its line', () => {
    expect(sheet).toContain("title={t('Archived stories')}");
    expect(sheet).toContain("subtitle={t('Only you see them')}");
    expect(sheet).toContain('archiveDayLabel(e.createdAt, locale, at)');
    expect(sheet).toMatch(/<LdToggleRow\s+title=\{t\('Archive my stories'\)\}/);
    expect(sheet).toContain('expiredArchive(entries, at)');
  });
  it('deleting asks first, never window.confirm; the warning has an icon and words', () => {
    expect(sheet).toContain('<ConfirmDialog');
    expect(code(sheet)).not.toMatch(/window\.confirm|confirm\(/);
    expect(sheet).toMatch(/<LdNote icon="alert">\s*<span role="status">\{t\('Not kept:/);
  });
  it('nothing depends on hover, nothing pulses, and it claims no encryption it does not have', () => {
    const src = code(sheet) + code(tab);
    expect(src).not.toMatch(/group-hover|onMouseEnter|animate-pulse|animate-ping/);
    for (const k of keysIn(sheet)) expect(k).not.toMatch(/end to end|end-to-end/i);
    expect(keysIn(sheet)).toContain('Copies stay in this browser, are not encrypted on this device and are not sent anywhere. Delete all data removes them.');
  });
  it('every word passes through t() and is in the four dictionaries', () => {
    const keys = [...keysIn(sheet), ...keysIn(tab), 'Your settings', SERVER_CAN_READ.find((r) => r.label === 'Your settings')!.note!];
    expect(keysIn(sheet).length).toBeGreaterThan(15);
    for (const k of keys) expect(translated(k), k).toBe(true);
  });
  it('"Delete all data" removes the archive of this account', () => {
    expect(wipe).toMatch(/const \{ deleteStoryArchive \} = await import\('@\/lib\/chat\/story-archive'\);\s*await deleteStoryArchive\(address\);/);
  });
  it('the harness and the shot exist', () => {
    expect(harness).toContain("case 'story-archive':");
    expect(harness).toMatch(/export const HARNESS_SHEETS = \[[^\]]*'story-archive'/);
    expect(shots).toMatch(/const HARNESS_SHEETS = \[[^\]]*'story-archive'/);
  });
  it('the map and PENDIENTE rows are integrated', () => {
    expect(map.split('\n').find((l) => l.startsWith('| 154 |'))).toMatch(/\| Integrado \|$/);
    expect(pending.split('\n').find((l) => l.startsWith('| 154 |'))).toMatch(/Integrado/);
  });
});
