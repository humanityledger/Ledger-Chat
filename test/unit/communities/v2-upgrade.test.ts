/**
 * Communities V2 upgrade (27 Nov 2026): channels in the reader, full-width Manage views, channel
 * names, invite QR and analytics helpers. (Governance and Apps were removed on 3 Dec 2026.) Pure functions are tested by
 * value; screens by the invariants their source must keep.
 */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import {
  activeUniqueAddresses, activityByDay, fillInsight, generateOperationalInsights, hourlyActivityMatrix, periodGrowthPct,
  postsByDay, toCsv, topContributors, memberGrowthByMonth,
} from '@/lib/communities/analytics';
import { pickChannel, readerChannels } from '@/components/communities/CommunityReader';
import { channelNameProblem, channelSlug, isWideView } from '@/components/communities/CommunityManage';
import { untranslated } from '../../helpers/untranslated';

const read = (p: string) => fs.readFileSync(p, 'utf8');
const code = (p: string) => read(p).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const NOW = Date.UTC(2026, 10, 27, 12, 0, 0);
const day = (n: number) => NOW - n * 86_400_000;

describe('reader: every channel can be opened', () => {
  it('lists only channels with an encrypted group in an MLS community', () => {
    const c = { channels: [{ id: 'a', name: 'general', xmtpGroupId: 'AbC' }, { id: 'b', name: 'dev', xmtpGroupId: null }, { id: 'c', name: 'news', xmtpGroupId: 'def' }] };
    expect(readerChannels(c, true).map((x) => x.id)).toEqual(['a', 'c']);
    expect(readerChannels(c, false).map((x) => x.id)).toEqual(['a', 'b', 'c']);
  });
  it('opens the channel asked for, keeps the current one, else the first', () => {
    const list = readerChannels({ channels: [{ id: 'a', name: 'g', xmtpGroupId: 'x' }, { id: 'b', name: 'h', xmtpGroupId: 'y' }] }, true);
    expect(pickChannel(list, null, 'b')).toBe('b');
    expect(pickChannel(list, 'a', 'b')).toBe('a');
    expect(pickChannel(list, null, 'zzz')).toBe('a');
    expect(pickChannel([], null, 'b')).toBeNull();
  });
  it('the screen has a channel bar, a recovery button for waiting members, and still one field', () => {
    const src = untranslated(read('components/communities/CommunityReader.tsx'));
    expect((src.match(/<textarea/g) || []).length).toBe(1);
    expect(src).toMatch(/channels\.length > 1 &&[\s\S]{0,200}aria-label="Channels"/);
    expect(src).toMatch(/aria-pressed=\{on\}/);
    expect(src).toContain('Check encrypted access now');
    expect(src).toMatch(/const mlsGroup = mlsOn \? activeChannel\?\.xmtpGroupId \?\? null : null;/);
    expect(src).toMatch(/resolveGroupForClient\(xmtpClient, mlsGroup\)/);
    // 4 Dec 2026: the reader shows pinned posts in a bar (read only); pinning and unpinning stay in Manage.
    expect(code('components/communities/CommunityReader.tsx')).not.toMatch(/UNPIN_MESSAGE|posts\?pinned=1/);
    expect(code('components/communities/CommunityReader.tsx')).toContain('data-testid="pinned-bar"');
  });
  it('the posts API filters by channel without touching the pinned query', () => {
    const src = read('app/api/chat/communities/[id]/posts/route.ts');
    expect(src).toMatch(/if \(!pinnedOnly && wantedChannel\)/);
    expect(src).toMatch(/pinnedOnly \? \{ pinnedAt: \{ not: null \} \} : \{\}/);
  });
  it('group ids are matched without regard to case', () => {
    expect(read('lib/xmtp/groups.ts')).toMatch(/String\(g\?\.id \?\? ''\)\.toLowerCase\(\) === target/);
  });
});

describe('Manage: wide views and channels', () => {
  it('only Analytics leaves the 720 px reading column; Apps and Governance are gone', () => {
    expect(isWideView('analytics')).toBe(true);
    expect(isWideView('members')).toBe(false);
    const src = read('components/communities/CommunityManage.tsx');
    expect(src).not.toMatch(/CommunityApps|CommunityGovernance|'apps'|'governance'/);
  });
  it('channel names: 2 to 32 lowercase letters, digits or hyphens, not taken', () => {
    expect(channelSlug('  Anuncios Generales ')).toBe('anuncios-generales');
    expect(channelSlug('Dev!!')).toBe('dev');
    expect(channelNameProblem('dev', [])).toBeNull();
    expect(channelNameProblem('a', [])).toMatch(/2 to 32/);
    expect(channelNameProblem('-dev', [])).toMatch(/starting with/);
    expect(channelNameProblem('dev', ['Dev'])).toMatch(/already exists/);
    expect(channelNameProblem('', [])).toBeNull();
  });
  it('channel rows show encryption, a sync count with repair, and Open; progress has no spinner and no loop', () => {
    const src = read('components/communities/CommunityManage.tsx');
    expect(src).toMatch(/<Lock size=/);
    expect(src).toMatch(/groupMemberAddresses\(xmtpClient, groupId\)/);
    expect(src).toMatch(/restoreChannel\(xmtpClient, groupId, community, me, isAdmin\)/);
    expect(src).toMatch(/onOpen\(c\.id\)/);
    // Progress is a still line with an icon (design 130, NORMA §7), not an indeterminate bar.
    expect(src).not.toMatch(/hl-indeterminate/);
    expect(src).toMatch(/<LdNote icon="clock">\{stepText\}<\/LdNote>/);
    expect(src).not.toMatch(/\banimate-spin\b/);
  });
  it('invite: the branded QR, a PNG export, the short code, share, and the inline reset confirmation', () => {
    const src = read('components/communities/CommunityManage.tsx');
    expect(src).toMatch(/import \{ BrandedQr, loadQrLogo \} from '@\/components\/chat\/profile\/BrandedQr'/);
    expect(src).toMatch(/drawBrandedQr\(ctx, link/);
    expect(src).toMatch(/ledgerchat-invite-/);
    expect(src).toMatch(/navigator\.share\(\{ title, text, url: link \}\)/);
    expect(src).toContain('data-testid="invite-reset"');
    expect(src).toMatch(/\$\{base\}\/invite`/);
    expect(src).not.toMatch(/window\.confirm\(/);
    expect(src).not.toMatch(/qrcode\.react/);
  });
});

describe('analytics helpers', () => {
  const posts = [
    { authorAddress: '0xA', createdAt: day(0), authorName: 'Ana' },
    { authorAddress: '0xa', createdAt: day(1) },
    { authorAddress: '0xb', createdAt: day(3) },
    { authorAddress: '0xc', createdAt: day(10) },
    { authorAddress: '0xc', createdAt: 'not a date' },
  ];
  it('activity per day: every day present, today last, nothing outside the window', () => {
    const d = activityByDay(posts.map((p) => p.createdAt), 14, NOW);
    expect(d).toHaveLength(14);
    expect(d[13].key).toBe('2026-11-27');
    expect(d[13].count).toBe(1);
    expect(d.reduce((n, x) => n + x.count, 0)).toBe(4);
    expect(postsByDay(posts, 14, NOW)['2026-11-26']).toBe(1);
  });
  it('active members, top contributors, heatmap', () => {
    expect(activeUniqueAddresses(posts, 7, NOW)).toBe(2);
    expect(activeUniqueAddresses(posts, 30, NOW)).toBe(3);
    const top = topContributors(posts, 2);
    expect(top.map((c) => [c.address, c.count])).toEqual([['0xa', 2], ['0xc', 2]]);
    expect(top[0].label).toBe('Ana');
    const m = hourlyActivityMatrix([NOW]);
    expect(m).toHaveLength(7);
    expect(m[new Date(NOW).getUTCDay()][12]).toBe(1);
  });
  it('growth is null without an earlier month, and insights never come from unknown figures', () => {
    expect(periodGrowthPct(memberGrowthByMonth(['2026-11-01']))).toBeNull();
    expect(periodGrowthPct(memberGrowthByMonth(['2026-10-01', '2026-10-02', '2026-11-03']))).toBe(50);
    expect(generateOperationalInsights({ totalMembers: null, active7d: null, growthPct: null, daily: null, channels: [] })).toEqual([]);
    const ins = generateOperationalInsights({ totalMembers: 10, active7d: 4, growthPct: null, daily: null, channels: [{ name: 'dev', count: 0 }] });
    expect(fillInsight(ins[0].title, ins[0].vars)).toBe('40% of members posted in the last 7 days');
    expect(ins.some((i) => i.id === 'quiet-channels')).toBe(true);
  });
  it('CSV quotes every field', () => {
    expect(toCsv([['a', 'b,c'], ['"q"', null]])).toBe('"a","b,c"\r\n"""q""",""');
  });
  it('the analytics screen names its source and never reads payments from localStorage', () => {
    const src = untranslated(read('components/chat/CommunityAnalytics.tsx'));
    expect(src).toContain('Computed on this device from the encrypted channels. Nothing was sent to the server.');
    expect(src).toContain('Read from the server database.');
    expect(src).not.toMatch(/localStorage\.(?:get|set)Item/);
  });
});
