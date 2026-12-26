/**
 * Design 040 (22 Dec 2026): the stories row above the chat list. Only what the code does: stories
 * from GET /api/chat/stories (yours and those of people you saved and who saved you), 24 hours,
 * stored on our server and not end-to-end encrypted; no standing "who sees yours" setting.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { addSeenStory, buildStoryStrip, readSeenStories, SEEN_STORIES_MAX, showStoryStrip, storySeenKey, type StripStory } from '@/lib/chat/story-strip';

const ME = '0x00000000000000000000000000000000000000Aa';
const SARA = '0x1111111111111111111111111111111111111111';
const MARC = '0x2222222222222222222222222222222222222222';
const H = 3_600_000;
const NOW = Date.parse('2026-12-22T12:00:00Z');
const story = (id: string, author: string, hoursAgo: number): StripStory => ({ id, authorAddress: author, contentUrl: id, mediaType: 'text', createdAt: new Date(NOW - hoursAgo * H).toISOString() });

describe('buildStoryStrip (040)', () => {
  it('splits your stories from everyone else, whatever the case of the address', () => {
    const s = buildStoryStrip([story('a', ME.toLowerCase(), 1), story('b', SARA.toUpperCase().replace('0X', '0x'), 2)], ME, new Set(), NOW);
    expect(s.mine.map((x) => x.id)).toEqual(['a']);
    expect(s.authors.map((a) => a.address)).toEqual([SARA]);
  });
  it('groups one entry per person, newest story first', () => {
    const s = buildStoryStrip([story('s1', SARA, 5), story('s2', SARA, 1), story('m1', MARC, 3)], ME, new Set(), NOW);
    expect(s.authors).toHaveLength(2);
    expect(s.authors[0].address).toBe(SARA);
    expect(s.authors[0].stories.map((x) => x.id)).toEqual(['s2', 's1']);
  });
  it('puts people with a story you have not opened first, then the most recent', () => {
    const s = buildStoryStrip([story('s1', SARA, 1), story('m1', MARC, 3)], ME, new Set(['s1']), NOW);
    expect(s.authors.map((a) => [a.address, a.unseen])).toEqual([[MARC, true], [SARA, false]]);
    // One unseen story is enough for the person to count as unseen.
    const t = buildStoryStrip([story('s1', SARA, 1), story('s2', SARA, 2)], ME, new Set(['s1']), NOW);
    expect(t.authors[0].unseen).toBe(true);
  });
  it('never shows a story past its 24 hours, a duplicate or an entry it cannot read', () => {
    const s = buildStoryStrip([
      story('old', SARA, 24),
      story('ok', SARA, 23.9),
      story('ok', SARA, 23.9),
      { id: '', authorAddress: SARA, contentUrl: '', mediaType: 'text', createdAt: NOW },
      { id: 'x', authorAddress: '', contentUrl: '', mediaType: 'text', createdAt: NOW },
      null as unknown as StripStory,
    ], ME, new Set(), NOW);
    expect(s.authors).toHaveLength(1);
    expect(s.authors[0].stories.map((x) => x.id)).toEqual(['ok']);
  });
  it('has nothing to show with no stories, so the row is not drawn', () => {
    expect(showStoryStrip(buildStoryStrip(null, ME, new Set(), NOW))).toBe(false);
    expect(showStoryStrip(buildStoryStrip([], ME, new Set(), NOW))).toBe(false);
    expect(showStoryStrip(buildStoryStrip([story('a', ME, 1)], ME, new Set(), NOW))).toBe(true);
    expect(showStoryStrip(buildStoryStrip([story('b', SARA, 1)], ME, new Set(), NOW))).toBe(true);
  });
});

describe('stories seen on this device (shared with the Stories tab)', () => {
  let store: Record<string, string>;
  beforeEach(() => {
    store = {};
    (globalThis as any).localStorage = { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = v; } };
  });
  afterEach(() => { delete (globalThis as any).localStorage; });

  it('keeps the key the Stories tab always used', () => {
    expect(storySeenKey(ME)).toBe(`hl.status.seen.${ME.toLowerCase()}`);
  });
  it('adds an id once and reads it back', () => {
    const a = addSeenStory(ME, new Set(), 's1');
    expect(addSeenStory(ME, a, 's1')).toBe(a);
    expect([...readSeenStories(ME)]).toEqual(['s1']);
  });
  it('remembers the last 500 and ignores what is not a list of ids', () => {
    let seen = new Set<string>();
    for (let i = 0; i < SEEN_STORIES_MAX + 5; i++) seen = addSeenStory(ME, seen, `s${i}`);
    const back = readSeenStories(ME);
    expect(back.size).toBe(SEEN_STORIES_MAX);
    expect(back.has('s0')).toBe(false);
    expect(back.has(`s${SEEN_STORIES_MAX + 4}`)).toBe(true);
    store[storySeenKey(ME)] = '{"not":"a list"}';
    expect(readSeenStories(ME).size).toBe(0);
    store[storySeenKey(ME)] = 'not json';
    expect(readSeenStories(ME).size).toBe(0);
  });
  it('still works for this visit when storage is blocked', () => {
    (globalThis as any).localStorage = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } };
    expect(readSeenStories(ME).size).toBe(0);
    expect(addSeenStory(ME, new Set(), 's1').has('s1')).toBe(true);
  });
});

const row = fs.readFileSync('components/chat/list/StoriesRow.tsx', 'utf8');
const tab = fs.readFileSync('components/chat/LedgerUpdatesTab.tsx', 'utf8');
const v2 = fs.readFileSync('components/terminal/LedgerChatV2.tsx', 'utf8');
const harness = fs.readFileSync('components/chat/e2e/ChatListHarness.tsx', 'utf8');
const shots = fs.readFileSync('scripts/ui/screenshots.mjs', 'utf8');
const dicts = ['es', 'de', 'ru', 'zh'].map((l) => JSON.parse(fs.readFileSync(`lib/i18n/messages/${l}.json`, 'utf8')) as Record<string, string>);
const NOTE = 'Stories are stored on our server and are not end-to-end encrypted. They disappear after 24 hours.';

describe('the stories row (040)', () => {
  it('says where stories live, in the four languages', () => {
    expect(row).toContain(`tr("${NOTE}")`);
    for (const key of [NOTE, 'Your story', '{name}: story not seen yet', '{name}: story seen', 'Stories', 'New story']) {
      for (const d of dicts) expect(d[key], key).toBeTruthy();
    }
    expect(dicts[0][NOTE]).toBe('Las historias se guardan en nuestro servidor y no van cifradas de extremo a extremo. Desaparecen a las 24 horas.');
  });
  it('never claims end-to-end encryption for stories', () => {
    for (const d of dicts) expect(d[NOTE]).not.toMatch(/^(Las historias van cifradas|Stories are end-to-end)/);
    expect(row).not.toMatch(/"Stories are end-to-end/);
  });
  it('reads the stories with the session cookie, never an address header', () => {
    expect(row).toContain("fetch('/api/chat/stories', { credentials: 'include', cache: 'no-store' })");
    expect(row).not.toMatch(/x-web3-address|x-wallet-address/);
  });
  it('has the seen state in words, not only in the ring, and no hover-only action or motion', () => {
    expect(row).toContain('tr("{name}: story not seen yet", { name })');
    expect(row).toContain('tr("{name}: story seen", { name })');
    expect(row).not.toMatch(/hover:|group-hover|onMouseEnter|animate-|@keyframes|transition/);
    expect(row).toMatch(/min-h-\[44px\]/);
    expect(row).not.toMatch(/#2754D6|#25D366/i);
  });
  it('does not offer "Who sees yours": the audience is picked per story in the composer', () => {
    expect(row).not.toMatch(/tr\("Who sees (yours|your story)/);
    expect(row).toContain('Not from the board: "Who sees yours".');
  });
  it('is mounted above the chats, only in the inbox with no filter, and opens the composer or the tab', () => {
    expect(v2).toContain("import { StoriesRow } from '@/components/chat/list/StoriesRow';");
    expect(v2).toMatch(/\{!showArchived && chatFilter === 'all' && address && \(\s*<StoriesRow/);
    expect(v2).toContain("onNewStory={() => { setStoryComposeOnOpen(true); setSidebarTab('updates'); setActiveCommunity(null); }}");
    expect(v2).toContain('startComposer={storyComposeOnOpen}');
    expect(v2.indexOf('<StoriesRow')).toBeLessThan(v2.indexOf('<PrivateNotesRow'));
  });
  it('shares the seen list with the Stories tab, whose unseen ring is ink too', () => {
    expect(tab).toContain("import { addSeenStory, readSeenStories } from '@/lib/chat/story-strip';");
    expect(tab).not.toContain('hl.status.seen.');
    expect(tab).not.toContain('ring-[#2754D6]');
    expect(tab).toMatch(/if \(!startComposer\) return;\s*setComposer\(true\);/);
  });
  it('has its harness state and screenshot', () => {
    expect(harness).toContain("const stories = param('state') === 'stories';");
    expect(harness).toContain('<StoriesRowView');
    expect(shots).toContain("['harness-chatlist-stories', '/chat?e2e=chatlist&state=stories'],");
  });
});
