/**
 * Designs 106 (group details) and 107 (group conversation on desktop), 16 Dec 2026.
 *
 * A group says who is in it, read from the XMTP member list this device holds, and never shows
 * its id as if it were a wallet address. The safety number (Verify) compares two people, so a
 * group does not offer it. Nothing here adds, removes or leaves: those are 108, 114 and the
 * leave flow, outside this wave.
 */
import fs from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { groupMembersLine, groupMetaLine, rosterFromMembers } from '@/lib/chat/group-roster';
import { readGroupRoster } from '@/lib/xmtp/groups';
import { ConversationHeader } from '@/components/chat/conversation/ConversationHeader';

const read = (p: string) => fs.readFileSync(p, 'utf8');
const code = (p: string) => read(p).replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
const echo = (text: string, vars?: Record<string, string | number>) =>
  vars ? text.replace(/\{(\w+)\}/g, (_, k) => String(vars[k])) : text;

const A = '0x1111111111111111111111111111111111111111';
const B = '0x2222222222222222222222222222222222222222';
const C = '0x4444444444444444444444444444444444444444';
const member = (inboxId: string, addr?: string) => ({ inboxId, accountIdentifiers: addr ? [{ identifier: addr, identifierKind: 'Ethereum' }] : [] });
const NAMES: Record<string, string> = { [A]: 'Ana G.', [B]: 'Jonas K.', [C]: 'María L.' };
const nameOf = (a: string) => NAMES[a] ?? a;

describe('who is in the group (106, 107)', () => {
  it('counts you but lists only the others, by their wallet address', () => {
    const mixed = '0x' + 'Ab'.repeat(20);
    const r = rosterFromMembers([member('me', '0x00000000000000000000000000000000000000e2'), member('a', mixed), member('b', B)], 'ME');
    expect(r.count).toBe(3);
    expect(r.others).toEqual([mixed.toLowerCase(), B]);
  });

  it('a member without an Ethereum identity is counted, not named; a repeated inbox counts once', () => {
    const r = rosterFromMembers([member('me'), member('a', A), member('a', A), member('x'), member('y', 'not-an-address')], 'me');
    expect(r).toEqual({ count: 4, others: [A] });
  });

  it('anything that is not a member list gives an empty roster', () => {
    expect(rosterFromMembers(undefined, 'me')).toEqual({ count: 0, others: [] });
    expect(rosterFromMembers([null, 3, {}], 'me')).toEqual({ count: 0, others: [] });
  });

  it('the line under the name: "Group · N people", or just "Group" while unknown', () => {
    expect(groupMetaLine(null, echo)).toBe('Group');
    expect(groupMetaLine({ count: 0, others: [] }, echo)).toBe('Group');
    expect(groupMetaLine({ count: 1, others: [] }, echo)).toBe('Group · 1 person');
    expect(groupMetaLine({ count: 4, others: [A, B, C] }, echo)).toBe('Group · 4 people');
  });

  it('the conversation names the people and you, and counts the rest past three', () => {
    expect(groupMembersLine({ count: 4, others: [A, B, C] }, nameOf, echo)).toBe('Ana G., Jonas K., María L. and you');
    expect(groupMembersLine({ count: 2, others: [A] }, nameOf, echo)).toBe('Ana G. and you');
    expect(groupMembersLine({ count: 9, others: [A, B, C, '0x5555555555555555555555555555555555555555'] }, nameOf, echo)).toBe('Ana G., Jonas K., María L. and 6 more');
    // One member has no name to show: the count stays right instead of claiming "and you".
    expect(groupMembersLine({ count: 4, others: [A, B] }, nameOf, echo)).toBe('Ana G., Jonas K. and 2 more');
    expect(groupMembersLine({ count: 1, others: [] }, nameOf, echo)).toBe('Only you');
    expect(groupMembersLine({ count: 3, others: [] }, nameOf, echo)).toBe('Group · 3 people');
    expect(groupMembersLine(null, nameOf, echo)).toBe('Group');
  });

  it('readGroupRoster reads the member list of that group and says null when it cannot', async () => {
    const group = { members: async () => [member('me', '0x00000000000000000000000000000000000000e2'), member('a', A)] };
    const client = { inboxId: 'me', conversations: { getConversationById: async (id: string) => (id === 'g1' ? group : null) } };
    await expect(readGroupRoster(client as never, 'g1')).resolves.toEqual({ count: 2, others: [A] });
    const broken = { inboxId: 'me', conversations: { getConversationById: async () => ({ members: async () => { throw new Error('x'); } }) } };
    await expect(readGroupRoster(broken as never, 'g1')).resolves.toBeNull();
    await expect(readGroupRoster({} as never, 'g1')).resolves.toBeNull();
  });

  it('every new sentence is in es, de, ru and zh, with its placeholders', () => {
    const keys = ['Group', 'Group · 1 person', 'Group · {count} people', 'Only you', '{names} and you', '{names} and {count} more', 'Group info for {name}', 'Group info', 'Favorite chat', 'Members', 'Shown once the group has synced on this device.', 'Messages you send in this group from now on disappear for everyone after the time you choose. Messages already sent are not affected.'];
    for (const lang of ['es', 'de', 'ru', 'zh']) {
      const m = JSON.parse(read(`lib/i18n/messages/${lang}.json`));
      for (const k of keys) {
        expect(m[k], `${lang}: ${k}`).toBeTruthy();
        for (const ph of k.match(/\{\w+\}/g) ?? []) expect(m[k], `${lang}: ${k}`).toContain(ph);
      }
    }
  });
});

describe('group screens on the board structure (106, 107)', () => {
  const header = (group: boolean) => renderToStaticMarkup(React.createElement(ConversationHeader, {
    displayName: 'Cena de los jueves', avatar: null, verified: false, online: false, typing: false, idle: 'Ana G. and you',
    disappearing: false, secret: false, verifiedE2E: false, pay: null, menuOpen: false, menu: null,
    onBack: () => undefined, onOpenContactInfo: () => undefined, onVerify: () => undefined, onVoiceCall: () => undefined,
    onVideoCall: () => undefined, onToggleMenu: () => undefined, group,
  }));

  it('107: a group header says who is in it, opens the group info and offers no Verify', () => {
    const g = header(true);
    expect(g).toContain('Ana G. and you');
    // The button is called what it shows, and then what it opens (WCAG 2.5.3, test/unit/chat/names-heard.test.ts).
    expect(g).toContain('<span class="sr-only">Group info</span>');
    expect(g).not.toContain('data-testid="verify-button"');
    expect(header(false)).toContain('data-testid="verify-button"');
  });

  it('106: the info sheet and the details column show members, never the group id as an address', () => {
    const sheet = code('components/chat/ContactInfoPanel.tsx');
    expect(sheet).toMatch(/group \? \(\s*<Group title=\{tr\("Members"\)\}/);
    expect(sheet).toMatch(/\{!group && <Row compact=\{compact\} icon=\{<KeyRound/);
    expect(sheet).toContain('groupMetaLine(group.roster, tr)');
    expect(sheet).toContain('group ? tr("Group info") : tr("Contact info")');
    const column = code('components/chat/ChatDetailsPanel.tsx');
    expect(column).toContain('isGroup ? groupMetaLine(group?.roster, t) : shortAddr(peerAddress)');
    expect(column).toMatch(/group=\{isGroup \?/);
  });

  it('the conversation reads the roster once the group is open and hands it to the three pieces', () => {
    const v2 = code('components/terminal/LedgerChatV2.tsx');
    expect(v2).toContain('return readGroupRoster(client as any, id);');
    expect(v2).toContain('? activeGroup.membersLine');
    expect(v2.match(/group=\{activeGroup\}/g)?.length).toBe(2);
    expect(v2).toContain('group={!!activeGroup}');
  });

  it('nothing on these screens depends on hover, pulses or uses the legacy green', () => {
    for (const f of ['components/chat/e2e/GroupHarness.tsx', 'lib/chat/group-roster.ts']) {
      const src = code(f);
      expect(src, f).not.toMatch(/group-hover:|animate-pulse|animate-ping|#25D366/i);
    }
  });

  it('the harness mounts it at /chat?e2e=group and the screenshots capture it', () => {
    expect(code('components/chat/surface/ChatSurface.tsx')).toContain("harnessName() === 'group'");
    const h = read('components/chat/e2e/GroupHarness.tsx');
    expect(h).toContain('data-harness-ready="true"');
    expect(h).toMatch(/<ChatDetailsPanel[\s\S]*group=\{group\}/);
    expect(h).toMatch(/<ContactInfoPanel[\s\S]*group=\{group\}/);
    const shots = read('scripts/ui/screenshots.mjs');
    expect(shots).toContain("['harness-group', '/chat?e2e=group']");
    expect(shots).toContain("['harness-group-info', '/chat?e2e=group&view=info']");
  });
});
