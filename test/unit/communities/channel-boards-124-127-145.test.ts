/**
 * Wave 44: inside a channel — designs 124 (a channel's messages), 127 (a channel's posts on a wide
 * screen) and 145 (the pinned announcement).
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { whenLabel } from '@/components/communities/CommunityReader';
import { mentionsOf } from '@/lib/communities/daily';
import { FIXTURE_COMMUNITY, FIXTURE_POSTS, HARNESS_COMMUNITY_VIEWS, fixtureFetch } from '@/components/chat/e2e/communityFixtures';

const read = (p: string) => readFileSync(p, 'utf8');
const reader = read('components/communities/CommunityReader.tsx');
const dict = (l: string) => JSON.parse(read(`lib/i18n/messages/${l}.json`));

describe('a channel (124)', () => {
  it('with several channels, the open one is the title and the community the line under it', () => {
    expect(reader).toContain("const channelTitle = channels.length > 1 && activeChannel ? `#${activeChannel.name}` : null;");
    expect(reader).toContain('{channelTitle ?? title}</h1>');
    expect(reader).toContain('`${title} · ${members === 1 ? tr("1 member") : tr("{members} members", { members })}`');
  });
  it('the box says where the message goes', () => {
    expect(reader).toContain('channelTitle ? tr("Message in {channel}", { channel: channelTitle }) : tr("Write your message here")');
  });
});

describe('when a post was written (127), in the reader’s language', () => {
  const es = dict('es');
  const tr = (k: string, v?: Record<string, string | number>) => (es[k] ?? k).replace('{time}', String(v?.time ?? ''));
  it('says today and yesterday in words, never in English when the language is not', () => {
    const now = Date.now();
    expect(whenLabel(now, tr)).toMatch(/^Hoy, /);
    expect(whenLabel(now - 24 * 3_600_000, tr)).toMatch(/^Ayer, /);
    expect(whenLabel(undefined, tr)).toBe('');
    expect(whenLabel('not a date', tr)).toBe('');
    expect(reader).toContain('whenLabel(p.createdAt, tr)');
    expect(reader).not.toMatch(/return `Today, \$\{time\}`|return `Yesterday, \$\{time\}`/);
  });
  it('both phrases are in the four dictionaries', () => {
    for (const l of ['es', 'de', 'ru', 'zh']) for (const k of ['Today, {time}', 'Yesterday, {time}', 'Message in {channel}']) expect(dict(l)[k], `${l}: ${k}`).toBeTruthy();
  });
});

describe('the pinned announcement (145)', () => {
  it('the pinned bar shows the post’s own title when it has one', () => {
    expect(reader).toContain('(pinShown.title && !DEFAULT_TITLE.test(pinShown.title.trim()) ? pinShown.title.trim() : \'\') || plainSnippet(');
  });
});

describe('mentions without lookbehind (fixed on the way)', () => {
  it('finds a mention at the start, after a space or punctuation, never glued to a word', () => {
    const a = '0x' + 'ab'.repeat(20);
    const b = '0x' + 'cd'.repeat(20);
    expect(mentionsOf(`@${a} hola`)).toEqual([a]);
    expect(mentionsOf(`hola @${a}, y (@${b})`)).toEqual([a, b]);
    expect(mentionsOf(`mail@${a}`)).toEqual([]);
    expect(mentionsOf(`@${a}@${b}`)).toEqual([a]);
    expect(mentionsOf(`@${a} @${a}`)).toEqual([a]);
    expect(read('lib/communities/daily.ts')).not.toMatch(/\(\?<[=!]/);
  });
});

describe('harness', () => {
  it('opens a channel from fixtures: posts, one pinned with a title', async () => {
    expect(HARNESS_COMMUNITY_VIEWS).toContain('reader');
    expect(read('scripts/ui/screenshots.mjs')).toContain("'/chat?e2e=communities&view=reader'");
    const d = await (await fixtureFetch(`/api/chat/communities/${FIXTURE_COMMUNITY.id}/posts?channelId=ch-general`)).json();
    expect(d.posts.length).toBe(FIXTURE_POSTS.length);
    expect(FIXTURE_POSTS.filter((p) => p.pinnedAt && p.title).length).toBe(1);
  });
});
