/**
 * Design 156 (23 Dec 2026): mute someone's stories. Ficha docs/plan/fichas/156-silenciar-historias.md.
 * A synced flag per person (`storymute:<address>`), only between your own devices; the stories row
 * leaves them out and the Stories tab moves them to "Muted stories". Nothing new reaches our server
 * and the other person is told nothing.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { isStoryMuteKey, mutedStoryAuthors, splitByStoryMute, storyMuteChange, storyMuteKey, STORY_MUTE_NS } from '@/lib/chat/story-mute';
import { isValidKey, isValidOp } from '@/lib/sync/lww';
import { DeviceStateStore } from '@/lib/sync/deviceState';

const SARA = '0x1111111111111111111111111111111111111111';
const MARC = '0xABCDEFabcdef0000000000000000000000000002';
const marc = MARC.toLowerCase();

const read = (p: string) => fs.readFileSync(p, 'utf8');
const viewer = read('components/chat/status/StoryViewer.tsx');
const row = read('components/chat/list/StoriesRow.tsx');
const tab = read('components/chat/LedgerUpdatesTab.tsx');
const hook = read('components/chat/status/useStoryMutes.ts');
const harness = read('components/chat/e2e/ChatSheetsHarness.tsx');
const shots = read('scripts/ui/screenshots.mjs');
const map = read('docs/design/INTEGRATION_MAP.md');

const memKV = () => {
  const m = new Map<string, string>();
  return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); }, removeItem: (k: string) => { m.delete(k); }, get length() { return m.size; }, key: (i: number) => [...m.keys()][i] ?? null };
};

describe('story mute keys (156)', () => {
  it('one key per person, in lower case', () => {
    expect(storyMuteKey(MARC)).toBe(`storymute:${marc}`);
    expect(STORY_MUTE_NS).toBe('storymute');
    expect(isStoryMuteKey(`storymute:${marc}`)).toBe(true);
    expect(isStoryMuteKey(`muted:${marc}`)).toBe(false);
  });
  it('mute writes true and unmute a tombstone', () => {
    expect(storyMuteChange(MARC, true)).toEqual({ [`storymute:${marc}`]: true });
    expect(storyMuteChange(MARC, false)).toEqual({ [`storymute:${marc}`]: null });
  });
  it('reads only the storymute flags that are on', () => {
    const set = mutedStoryAuthors([
      [`storymute:${marc}`, true],
      [`storymute:${SARA}`, null],
      [`muted:${SARA}`, true],
      [`storymute:${SARA}x`, 'yes'],
    ]);
    expect([...set]).toEqual([marc]);
  });
  it('splits shown from muted, keeping the order and losing no one, whatever the case', () => {
    const people = [{ a: SARA }, { a: MARC }, { a: '0x3333333333333333333333333333333333333333' }];
    const { shown, muted } = splitByStoryMute(people, new Set([marc]), (p) => p.a);
    expect(shown.map((p) => p.a)).toEqual([SARA, '0x3333333333333333333333333333333333333333']);
    expect(muted.map((p) => p.a)).toEqual([MARC]);
    expect(splitByStoryMute(people, new Set(), (p) => p.a).shown).toHaveLength(3);
  });
});

describe('device sync carries it, and only it (156)', () => {
  it('the schema takes an address with true or null, nothing else', () => {
    expect(isValidKey(`storymute:${marc}`)).toBe(true);
    expect(isValidKey('storymute:someone')).toBe(false);
    expect(isValidOp([`storymute:${marc}`, true, 5, 'device1'])).toBe(true);
    expect(isValidOp([`storymute:${marc}`, null, 5, 'device1'])).toBe(true);
    expect(isValidOp([`storymute:${marc}`, 'yes', 5, 'device1'])).toBe(false);
    expect(isValidOp([`storymute:${marc}`, 1, 5, 'device1'])).toBe(false);
  });
  it('a mute on the phone reaches the laptop, and the later unmute wins', () => {
    const phone = new DeviceStateStore(SARA, 'phonedevice1', memKV() as any);
    const laptop = new DeviceStateStore(SARA, 'laptopdevice1', memKV() as any);
    const muteOps = phone.set(storyMuteChange(MARC, true));
    expect(muteOps).toHaveLength(1);
    laptop.applyRemote(muteOps);
    const onLaptop = () => mutedStoryAuthors(laptop.snapshot(Number.MAX_SAFE_INTEGER).map((op) => [op[0], op[1]] as const));
    expect([...onLaptop()]).toEqual([marc]);
    const unmuteOps = laptop.set(storyMuteChange(MARC, false));
    phone.applyRemote(unmuteOps);
    laptop.applyRemote(muteOps); // the old mute arriving again changes nothing
    expect(onLaptop().size).toBe(0);
    expect(mutedStoryAuthors(phone.snapshot(Number.MAX_SAFE_INTEGER).map((op) => [op[0], op[1]] as const)).size).toBe(0);
  });
  it('the hook writes through setSynced and listens to device sync, with no request of its own', () => {
    expect(hook).toContain('setSynced(me, storyMuteChange(addr, on))');
    expect(hook).toContain('DEVICE_SYNC_EVENT');
    expect(hook).not.toMatch(/fetch\(/);
  });
});

describe('where it shows (156)', () => {
  it('the viewer has Options only for someone else\'s stories, with something to do in it', () => {
    expect(viewer).toContain("const canMute = !isMine && Boolean(onToggleMute);");
    expect(viewer).toContain("const canReport = !isMine && Boolean(onReport);"); // 25 Dec 2026: a story can be reported
    expect(viewer).toContain('const hasOptions = canMute || canReport;');
    expect(viewer).toMatch(/\{hasOptions && \(\s*<button[\s\S]{0,400}data-testid="story-options"/);
    expect(viewer).toContain("aria-label={t('Options for stories from {name}', { name: authorName })}");
  });
  it('the sheet is the board: title, one switch with its line, and the note', () => {
    expect(viewer).toContain("t('Stories from {name}', { name: authorName })");
    expect(viewer).toMatch(/<LdToggleRow\s+title=\{t\('Mute their stories'\)\}\s+subtitle=\{t\("They won't appear at the top of your chats"\)\}/);
    expect(viewer).toContain(`t("{name} isn't told that you muted their stories. Your chat doesn't change.", { name: authorName })`);
  });
  it('the story pauses while Options is open and Escape closes Options first', () => {
    expect(viewer).toMatch(/const paused = held \|\| viewersOpen \|\| optionsOpen \|\| (?:repliesOpen \|\| )?expired;/); // 158 adds the replies list
    expect(viewer).toMatch(/if \(optionsOpen\) setOptionsOpen\(false\); else if \(viewersOpen\)/);
  });
  it('the row leaves muted people out, but an open viewer still finds them', () => {
    expect(row).toMatch(/splitByStoryMute\(strip\.authors, muted, \(a\) => a\.address\)\.shown/);
    expect(row).toContain('const open = viewing ? strip.authors.find((a) => a.address === viewing) : undefined;');
    expect(row).toContain('authors={shown.authors}');
    expect(row).toContain('onToggleMute={(on) => setMuted(open.address, on)}');
  });
  it('the Stories tab moves them to "Muted stories" and unmutes from their viewer', () => {
    expect(tab).toContain('splitByStoryMute(Object.entries(byAuthor), mutedAuthors, ([author]) => author)');
    expect(tab).toContain('{t("Muted stories")}');
    expect(tab).toContain('onToggleMute={(on) => setMuted(viewing, on)}');
  });
  it('nothing hangs on hover: the options button is always drawn', () => {
    expect(viewer).not.toMatch(/group-hover|onMouseEnter/);
  });
});

describe('texts and evidence (156)', () => {
  const keys = [
    'Options for stories from {name}',
    'Stories from {name}',
    'Mute their stories',
    "They won't appear at the top of your chats",
    "{name} isn't told that you muted their stories. Your chat doesn't change.",
    'Muted stories',
  ];
  for (const lang of ['es', 'de', 'ru', 'zh']) {
    it(`every new text is in ${lang}`, () => {
      const dict = JSON.parse(read(`lib/i18n/messages/${lang}.json`)) as Record<string, string>;
      for (const k of keys) expect(dict[k], `${lang}: ${k}`).toBeTruthy();
      for (const k of keys.filter((x) => x.includes('{name}'))) expect(dict[k]).toContain('{name}');
    });
  }
  it('Spanish says what the board says', () => {
    const es = JSON.parse(read('lib/i18n/messages/es.json')) as Record<string, string>;
    expect(es['Mute their stories']).toBe('Silenciar sus historias');
    expect(es["They won't appear at the top of your chats"]).toBe('No aparecerán arriba en tus chats');
    expect(es["{name} isn't told that you muted their stories. Your chat doesn't change."]).toBe('{name} no sabe que has silenciado sus historias. Vuestro chat no cambia.');
  });
  it('has a harness sheet and a shot', () => {
    expect(harness).toContain("case 'story-mute':");
    expect(harness).toContain('defaultOptionsOpen');
    expect(shots).toContain("'story-mute'");
  });
  it('the map row is integrated, with its ficha', () => {
    const line = map.split('\n').find((l) => l.startsWith('| 156 |')) || '';
    expect(line).toContain('docs/plan/fichas/156-silenciar-historias.md');
    expect(line).toMatch(/\| Integrado \|$/);
  });
});
