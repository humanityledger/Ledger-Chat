/**
 * Wave 91: design 125, a community on a wide screen — the channels as a column beside the open one
 * and, on the right, who runs the community. Nothing new is read or sent: the channels come from the
 * community answer and the people from the member list the Members panel already shows.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { staffList } from '@/lib/communities/roles';
import { ChannelColumn, StaffColumn } from '@/components/communities/CommunityColumns';
import { FIXTURE_COMMUNITY, FIXTURE_MEMBERS, fixtureFetch } from '@/components/chat/e2e/communityFixtures';
import { HARNESS_ME } from '@/components/chat/e2e/chatFixtures';

const read = (p: string) => readFileSync(p, 'utf8');
const reader = read('components/communities/CommunityReader.tsx');
const columns = read('components/communities/CommunityColumns.tsx');
const dict = (l: string) => JSON.parse(read(`lib/i18n/messages/${l}.json`));
const A = (n: number) => '0x' + n.toString(16).padStart(2, '0').repeat(20);

describe('who runs a community (staffList)', () => {
  it('the owner first, even without a member row, then admins, then moderators', () => {
    const out = staffList({
      ownerAddress: A(1).toUpperCase().replace('0X', '0x'),
      members: [
        { walletAddress: A(4), role: 'MODERATOR' },
        { walletAddress: A(3), role: 'MEMBER' },
        { walletAddress: A(2), role: 'ADMIN' },
        { walletAddress: A(5), role: 'ADMIN' },
      ],
    });
    expect(out).toEqual([
      { address: A(1), role: 'OWNER' },
      { address: A(2), role: 'ADMIN' },
      { address: A(5), role: 'ADMIN' },
      { address: A(4), role: 'MODERATOR' },
    ]);
  });
  it('each person once: an owner listed again as admin, or a row repeated, counts once', () => {
    const out = staffList({ ownerAddress: A(1), members: [{ walletAddress: A(1), role: 'ADMIN' }, { walletAddress: A(2), role: 'ADMIN' }, { walletAddress: A(2).toUpperCase().replace('0X', '0x'), role: 'ADMIN' }] });
    expect(out.map((s) => s.address)).toEqual([A(1), A(2)]);
  });
  it('nothing to show: no answer, no owner and no roles, rows without a wallet', () => {
    expect(staffList(null)).toEqual([]);
    expect(staffList(undefined)).toEqual([]);
    expect(staffList({ ownerAddress: null, members: [{ walletAddress: A(3), role: 'MEMBER' }, { walletAddress: '', role: 'ADMIN' }, { walletAddress: null, role: 'MODERATOR' }] })).toEqual([]);
    expect(staffList({ ownerAddress: A(1), members: null })).toEqual([{ address: A(1), role: 'OWNER' }]);
  });
});

describe('the columns (125)', () => {
  it('the channels: one button each, the open one marked for screen readers, only on a wide screen', () => {
    const html = renderToStaticMarkup(React.createElement(ChannelColumn, { channels: [{ id: 'a', name: 'general' }, { id: 'b', name: 'eventos' }], activeId: 'b', onPick: () => undefined }));
    expect(html).toContain('aria-label="Channels"');
    expect(html.match(/<button/g)?.length).toBe(2);
    expect(html.match(/aria-current="page"/g)?.length).toBe(1);
    expect(html).toMatch(/aria-current="page"[^>]*>.*eventos/);
    expect(html).toContain('hidden min-[1280px]:flex');
  });
  it('who runs it: name, you, and the role as an icon and a word; each opens the profile', () => {
    const html = renderToStaticMarkup(React.createElement(StaffColumn, {
      people: { ownerAddress: HARNESS_ME, members: FIXTURE_MEMBERS },
      me: HARNESS_ME,
      nameFor: (a: string) => FIXTURE_MEMBERS.find((m) => m.walletAddress.toLowerCase() === a)?.name ?? undefined,
      onOpen: () => undefined,
    }));
    expect(html).toContain('aria-label="Administration"');
    expect(html).toContain('hidden min-[1440px]:flex');
    expect(html.match(/<button/g)?.length).toBe(3);
    expect(html).toContain('(You)');
    for (const w of ['Owner', 'Admin', 'Moderator', 'Hugo Gil', 'Lena Novak']) expect(html).toContain(w);
    expect(html).not.toContain('Sara Ruiz');
  });
  it('with nobody to show, there is no column at all', () => {
    expect(renderToStaticMarkup(React.createElement(StaffColumn, { people: { ownerAddress: null, members: [] }, me: HARNESS_ME, onOpen: () => undefined }))).toBe('');
  });
  it('reads and sends nothing new, invents no colour and hides nothing behind hover', () => {
    expect(columns).not.toMatch(/\bfetch\(|localStorage|XMLHttpRequest/);
    expect(columns).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(columns).not.toMatch(/\bhover:|group-hover|onMouseEnter/);
    expect(columns).not.toMatch(/animate-|repeat: Infinity/);
  });
  it('every visible word goes through t()', () => {
    for (const k of ["t('Channels')", "t('Administration')", "t('You')", "t('Open {name}', { name })"]) expect(columns).toContain(k);
    for (const l of ['es', 'de', 'ru', 'zh']) for (const k of ['Channels', 'Administration', 'You', 'Open {name}', 'Owner', 'Admin', 'Moderator']) expect(dict(l)[k], `${l}: ${k}`).toBeTruthy();
  });
});

describe('in the reader (125)', () => {
  it('the channel column sits beside the open channel; the tabs stay below 1280 px', () => {
    expect(reader).toContain('{channels.length > 1 && <ChannelColumn channels={channels} activeId={activeChannel?.id ?? null} onPick={setActiveChannelId} />}');
    expect(reader).toContain('<nav className="lg-bar relative z-10 shrink-0 min-[1280px]:hidden" aria-label={tr("Channels")}>');
  });
  it('who runs it comes from the member list members already see, and opens the existing profile', () => {
    expect(reader).toContain('{memberRows && memberRows.length > 0 && <StaffColumn people={{ ownerAddress, members: memberRows }} me={me} nameFor={memberName} onOpen={setOpenMember} />}');
    expect(reader).toContain('const memberRows = useCommunityMembers(communityId, peopleKey, f);');
  });
  it('the harness answers the member list, so the wide screenshot shows the column', async () => {
    const d = await (await fixtureFetch(`/api/chat/communities/${FIXTURE_COMMUNITY.id}/members`)).json();
    expect(d.members.length).toBe(FIXTURE_MEMBERS.length);
    expect(staffList({ ownerAddress: FIXTURE_COMMUNITY.ownerAddress, members: d.members }).map((s) => s.role)).toEqual(['OWNER', 'ADMIN', 'MODERATOR']);
    expect(read('scripts/ui/screenshots.mjs')).toContain("'/chat?e2e=communities&view=reader'");
  });
});
