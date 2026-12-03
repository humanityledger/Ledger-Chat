/**
 * 4 Dec 2026: what a community uses every day: @-mentions that name a wallet (no impersonation by
 * look-alike names), a pinned bar, jumps to a post, and Ethereum/Aztec text read as such.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import {
  AZTECSCAN_TX, ETHERSCAN_TX, encodeMentions, insertMention, mentionQuery, mentionsMe, mentionsOf,
  pinnedPosts, rankMembers, richSegments, serverPinnedIds, shortHex, unreadMentionIds,
} from '@/lib/communities/daily';

const A = '0x' + 'a'.repeat(40);
const B = '0x' + 'b'.repeat(40);
const C = '0x' + 'c'.repeat(40);
const H = '0x' + '1f'.repeat(32);

describe('mentions', () => {
  it('finds the wallets a post mentions, once each, case-insensitively', () => {
    expect(mentionsOf(`hi @${A} and @${B.toUpperCase().replace('0X', '0x')} and @${A}`)).toEqual([A, B]);
    expect(mentionsOf(`mail me@${A}x`)).toEqual([]); // longer hex is not a wallet
    expect(mentionsMe(`hey @${B}`, B.toUpperCase().replace('0X', '0x'))).toBe(true);
    expect(mentionsMe(`hey ${B}`, B)).toBe(false); // a bare wallet is not a mention
  });

  it('opens the list only for an @ that starts a word', () => {
    expect(mentionQuery('@', 1)).toEqual({ start: 0, q: '' });
    expect(mentionQuery('hi @mar', 7)).toEqual({ start: 3, q: 'mar' });
    expect(mentionQuery('(@mar', 5)).toEqual({ start: 1, q: 'mar' });
    expect(mentionQuery('ana@mail', 8)).toBeNull();
    expect(mentionQuery('hi @mar ia', 10)).toBeNull(); // a space closes it
    expect(mentionQuery('hi', 0)).toBeNull();
  });

  it('ranks names that start with the query first, then words, then wallets; never me', () => {
    const people = [
      { address: A, name: 'Maria C.' }, { address: B, name: 'Ana Maria' }, { address: C, name: 'Zed' },
    ];
    expect(rankMembers(people, 'mar', C).map((m) => m.name)).toEqual(['Maria C.', 'Ana Maria']);
    expect(rankMembers(people, 'ccc', A).map((m) => m.address)).toEqual([C]);
    expect(rankMembers(people, '', A).map((m) => m.name)).toEqual(['Ana Maria', 'Zed']);
    expect(rankMembers([{ address: 'not-a-wallet', name: 'x' }], '', A)).toEqual([]);
  });

  it('writes @Name in the box and @wallet in the post; longer names first; typed names stay text', () => {
    const r = insertMention('hi @ma', 3, 6, 'Maria C.');
    expect(r).toEqual({ value: 'hi @Maria C. ', caret: 13 });
    const picks = new Map([['Ana', A], ['Ana Maria', B]]);
    expect(encodeMentions('@Ana Maria and @Ana, not @Anabel or @Bob', picks)).toBe(`@${B} and @${A}, not @Anabel or @Bob`);
    expect(encodeMentions('@x', new Map([['x', 'nope']]))).toBe('@x');
  });

  it('counts mentions of me from others after where I stopped reading, oldest first', () => {
    const t = (p: { id: string }) => Number(p.id.slice(1));
    const posts = [
      { id: 'p1', authorAddress: B, content: `@${A} old` },
      { id: 'p5', authorAddress: B, content: `@${A} new` },
      { id: 'p3', authorAddress: C, content: `@${A} newer than read` },
      { id: 'p4', authorAddress: A, content: `@${A} me to me` },
      { id: 'p6', authorAddress: B, content: `@${A} sending`, state: 'sending' },
      { id: 'p7', authorAddress: B, content: 'no mention' },
    ];
    expect(unreadMentionIds(posts, A, 2, t)).toEqual(['p3', 'p5']);
  });
});

describe('Ethereum and Aztec in post text', () => {
  it('cuts text into links, mentions, wallets and hashes, never markup', () => {
    const segs = richSegments(`see https://x.org/a?b=${A}, pay ${B} @${C} tx ${H} <b>`);
    expect(segs).toEqual([
      { t: 'text', v: 'see ' },
      { t: 'link', v: `https://x.org/a?b=${A}` },
      { t: 'text', v: ', pay ' },
      { t: 'wallet', a: B },
      { t: 'text', v: ' ' },
      { t: 'mention', a: C },
      { t: 'text', v: ' tx ' },
      { t: 'hash', h: H },
      { t: 'text', v: ' <b>' },
    ]);
  });
  it('leaves hex inside a longer word alone', () => {
    expect(richSegments(`x${A}`)).toEqual([{ t: 'text', v: `x${A}` }]);
    expect(richSegments(`${A}ff`)).toEqual([{ t: 'text', v: `${A}ff` }]);
  });
  it('links hashes to the explorers the app already uses', () => {
    expect(ETHERSCAN_TX(H)).toBe(`https://etherscan.io/tx/${H}`);
    expect(AZTECSCAN_TX(H)).toBe(`https://aztecscan.xyz/tx-effects/${H}`);
    expect(shortHex(A)).toBe('0xaaaa…aaaa');
  });
});

describe('pinned bar', () => {
  it('orders loaded pins newest first and skips pins not loaded', () => {
    const posts = [{ id: 'a', pinnedAt: '2026-12-01T00:00:00Z' }, { id: 'b', pinnedAt: null }, { id: 'c', pinnedAt: '2026-12-03T00:00:00Z' }];
    expect(serverPinnedIds(posts)).toEqual(['c', 'a']);
    expect(pinnedPosts(posts, ['z', 'c', 'a']).map((p) => p.id)).toEqual(['c', 'a']);
  });
});

describe('the reader uses them', () => {
  const src = fs.readFileSync('components/communities/CommunityReader.tsx', 'utf8');
  it('mentions: list in the composer, encoded at send, marked posts, a jump button', () => {
    expect(src).toContain('data-testid="mention-list"');
    expect(src).toContain('encodeMentions(text, mentionPicks.current)');
    expect(src).toContain('mentionsMe={!author.mine && mentionsMe(text, me)}');
    expect(src).toContain('data-testid="next-mention"');
  });
  it('a pinned bar, jumps with a flash, search results shown in context', () => {
    expect(src).toContain('data-testid="pinned-bar"');
    expect(src).toContain('onClick={() => jumpTo(u.reply!.id)}');
    expect(src).toContain('{tr("Show in the conversation")}');
  });
  it('Enter sends on a computer only; Shift+Enter is a new line', () => {
    expect(src).toMatch(/matchMedia\?\.\('\(pointer: fine\)'\)/);
    expect(src).toMatch(/e\.key === 'Enter' && fine && !e\.shiftKey/);
  });
  it('the channel row never cuts a channel', () => {
    expect(src).toContain('<ScrollRow rowClassName="items-center gap-2 px-3 sm:px-5 py-2">');
  });
});
