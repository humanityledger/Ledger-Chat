/**
 * Designs 120 (community settings), 121 (members and roles), 128 (a member's profile) and 143 (what a
 * role can do), 16 Dec 2026: the board structure on the existing pieces, with the same behaviour and
 * only the sentences the code backs. 143 is read-only: roles are fixed, so every line of it is tied
 * here to the server check that enforces it.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { manageGroups, manageRows, memberSections } from '@/components/communities/CommunityManage';
import { ROLE_ABILITIES, can, roleMay, staffCount, type CommunityRole } from '@/lib/communities/roles';
import { SLOW_MODE_OPTIONS, rankIn } from '@/lib/communities/settings';
import {
  FIXTURE_COMMUNITY, FIXTURE_MEMBER_ADDRESS, FIXTURE_MEMBERS, FIXTURE_REQUESTS, HARNESS_COMMUNITY_VIEWS, fixtureFetch, harnessCommunityView,
} from '@/components/chat/e2e/communityFixtures';
import { HARNESS_ME } from '@/components/chat/e2e/chatFixtures';

const read = (p: string) => fs.readFileSync(p, 'utf8');
const manage = read('components/communities/CommunityManage.tsx');
const sheet = read('components/communities/MemberSheet.tsx');
const roles = read('lib/communities/roles.ts');
const membersRoute = read('app/api/chat/communities/[id]/members/route.ts');
const communitiesRoute = read('app/api/chat/communities/route.ts');
const idRoute = read('app/api/chat/communities/[id]/route.ts');
const inviteRoute = read('app/api/chat/communities/[id]/invite/route.ts');
const analyticsRoute = read('app/api/chat/communities/[id]/analytics/route.ts');
const settingsLib = read('lib/communities/settings.ts');
const LOCALES = ['es', 'de', 'ru', 'zh'] as const;
const dicts = Object.fromEntries(LOCALES.map((l) => [l, JSON.parse(read(`lib/i18n/messages/${l}.json`)) as Record<string, string>]));
const tKeys = (src: string) => [...src.matchAll(/\bt\('((?:[^'\\]|\\.)*)'/g)].map((m) => m[1].replace(/\\'/g, "'"));
const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
const between = (src: string, from: string, to: string) => src.slice(src.indexOf(from), src.indexOf(to, src.indexOf(from)));

const A = (n: string) => `0x${n.repeat(40)}`;

describe('120: the settings of a community', () => {
  it('groups the same rows, in the same order: everyone’s, then the administration rows, then leaving or deleting', () => {
    const owner = manageRows({ isOwner: true, isAdmin: true });
    const g = manageGroups(owner);
    expect(g.map((x) => x.key)).toEqual(['community', 'admin', 'exit']);
    expect(g[0].rows.map((r) => r.view)).toEqual(['pinned', 'members', 'invite']);
    expect(g[1].label).toBe('Administration');
    expect(g[1].rows.map((r) => r.view)).toEqual(['profile', 'channels', 'permissions', 'moderation', 'privacy', 'analytics']);
    expect(g[2].rows.map((r) => r.view)).toEqual(['delete']);
    expect(g.flatMap((x) => x.rows)).toEqual(owner);
  });
  it('a member sees no administration heading; one who may edit the name has it among the everyday rows', () => {
    const member = manageGroups(manageRows({ isOwner: false, isAdmin: false }));
    expect(member.map((x) => x.key)).toEqual(['community', 'exit']);
    expect(member[1].rows.map((r) => r.view)).toEqual(['report', 'leave']);
    const rows = manageRows({ isOwner: false, isAdmin: false });
    const withInfo = [...rows.slice(0, 3), { view: 'profile' as const, label: 'Name and description' }, ...rows.slice(3)];
    expect(manageGroups(withInfo)[0].rows.map((r) => r.view)).toEqual(['pinned', 'members', 'invite', 'profile']);
    // The same insertion as the screen makes.
    expect(manage).toContain("[...rows.slice(0, 3), { view: 'profile' as const, label: 'Name and description' }, ...rows.slice(3)]");
  });
  it('counts the people with a role once each: the owner with or without a member row, admins and moderators', () => {
    expect(staffCount(null)).toBe(0);
    expect(staffCount({ ownerAddress: A('a'), members: [] })).toBe(1);
    expect(staffCount({ ownerAddress: A('a').toUpperCase().replace('0X', '0x'), members: [{ walletAddress: A('a'), role: 'ADMIN' }] })).toBe(1);
    expect(staffCount({ ownerAddress: A('a'), members: [
      { walletAddress: A('a'), role: 'ADMIN' }, { walletAddress: A('b'), role: 'ADMIN' }, { walletAddress: A('c'), role: 'MODERATOR' },
      { walletAddress: A('d'), role: 'MEMBER' }, { walletAddress: A('e') }, { role: 'ADMIN' },
    ] })).toBe(3);
    expect(staffCount(FIXTURE_COMMUNITY)).toBe(3);
  });
  it('says your role under the name, and on Members how many requests wait (admins only, the same read as Invite)', () => {
    expect(manage).toContain("t('Your role: {role}', { role: t(ROLE_LABEL[rank]) })");
    expect(manage).toMatch(/if \(!isAdmin \|\| view !== 'rows'\) return;\s+let live = true;\s+f\(`\$\{base\}\/members`/);
    expect(manage).toContain("t('{count} requests to join · Review in Members', { count: pending })");
    // The member list answers requests only to the owner and admins.
    expect(membersRoute).toMatch(/const manager = String\(community\?\.ownerAddress \|\| ''\)\.toLowerCase\(\) === caller \|\| mine\?\.role === 'ADMIN';/);
  });
  it('shows slow mode on the Moderation row in the words of its own screen, and nothing when it is off', () => {
    expect(manage).toMatch(/const o = SLOW_MODE_OPTIONS\.find\(\(\[x\]\) => x === s\);\s+if \(s > 0 && o\) v = t\(o\[1\]\);/);
    expect(SLOW_MODE_OPTIONS.find(([s]) => s === 30)?.[1]).toBe('30 seconds');
    expect(manage).toContain("t('{members} · {staff} with a role', { members: community.membersCount, staff })");
  });
  it('promises nothing the code does not have: no image, no report count, no file size, no link expiry', () => {
    const rows = between(manage, "{community && view === 'rows' && (", "{community && view === 'pinned' && (") + between(manage, 'function RowValue', '// ─── Pinned posts');
    expect(rows).toContain('manageGroups(visibleRows)');
    expect(tKeys(rows).join(' | ')).not.toMatch(/image|reports? open|Up to|expires|uses/i);
    expect(manage).not.toContain('[TAMAÑO MÁXIMO]');
  });
});

describe('121: members and roles', () => {
  const owner = A('a');
  const list = [
    { walletAddress: A('d'), role: 'MEMBER', name: 'Sara' },
    { walletAddress: A('c'), role: 'MODERATOR', name: 'Lena' },
    { walletAddress: owner, role: 'ADMIN', name: null },
    { walletAddress: A('e'), role: 'MEMBER', name: 'Pablo' },
    { walletAddress: A('b'), role: 'ADMIN', name: 'Hugo' },
    { walletAddress: '', role: 'MEMBER', name: 'nobody' },
  ];
  const nameOf = (a: string, m: { name?: string | null }) => m.name || a;
  it('puts people with a role first, highest first, and keeps the server order for everyone else', () => {
    const s = memberSections(list, owner, '', nameOf);
    expect(s.staff.map((m) => m.walletAddress)).toEqual([owner, A('b'), A('c')]);
    expect(s.rest.map((m) => m.name)).toEqual(['Sara', 'Pablo']);
  });
  it('searches by name or address on this device, ignoring case and spaces around', () => {
    expect(memberSections(list, owner, '  sARa ', nameOf).rest.map((m) => m.name)).toEqual(['Sara']);
    expect(memberSections(list, owner, 'cccc', nameOf).staff.map((m) => m.name)).toEqual(['Lena']);
    const none = memberSections(list, owner, 'zzz', nameOf);
    expect(none.staff.length + none.rest.length).toBe(0);
  });
  it('the owner is the owner whatever their row says; without an owner nobody is ranked as one', () => {
    expect(memberSections(list, owner.toUpperCase().replace('0X', '0x'), '', nameOf).staff[0].walletAddress).toBe(owner);
    expect(memberSections(list, '', '', nameOf).staff.map((m) => m.name)).toEqual([null, 'Hugo', 'Lena']);
  });
  it('the screen shows the search, the two sections with their counts and the sentence on private chats', () => {
    expect(manage).toContain("placeholder={t('Search members')}");
    expect(manage).toContain("[['staff', 'Administration', sections.staff], ['rest', 'Members', sections.rest]]");
    expect(manage).toContain('<LdSection>{t(label)} · {list.length}</LdSection>');
    expect(manage).toContain("t('No members match.')");
    expect(manage).toContain("t('Roles decide who moderates. No role, not even the owner, can read the private chats of members.')");
    // Removing still asks first (design 136), with the same call.
    expect(manage).toContain('onClick={() => setRemoving({ address: a, name: nameFor?.(a) || short(a) })}>');
  });
});

describe('143: what each role can do', () => {
  const ROLES: CommunityRole[] = ['OWNER', 'ADMIN', 'MODERATOR', 'MEMBER'];
  const by = (k: string) => ROLE_ABILITIES.find((a) => a.key === k)!;
  it('the owner can do everything; a member only what the community turns on', () => {
    for (const a of ROLE_ABILITIES) expect(roleMay(a, 'OWNER'), a.key).toBe(true);
    expect(ROLE_ABILITIES.filter((a) => roleMay(a, 'MEMBER')).map((a) => a.key)).toEqual([]);
    expect(ROLE_ABILITIES.filter((a) => roleMay(a, 'MEMBER', { pinMessages: true, changeInfo: true })).map((a) => a.key)).toEqual(['pin', 'info']);
    expect(roleMay(by('pin'), 'MEMBER', { pinMessages: false })).toBe(false);
    expect(roleMay(by('delete'), 'ADMIN', { pinMessages: true, changeInfo: true })).toBe(false);
  });
  it('agrees with the role matrix every screen already uses', () => {
    for (const r of ROLES) {
      expect(roleMay(by('remove'), r), r).toBe(can(r, 'removeMember'));
      expect(roleMay(by('roles'), r), r).toBe(can(r, 'promote'));
      expect(roleMay(by('settings'), r), r).toBe(can(r, 'manageChannels'));
      expect(roleMay(by('info'), r), r).toBe(can(r, 'editInfo'));
      expect(roleMay(by('pin'), r), r).toBe(can(r, 'pin'));
      expect(roleMay(by('delete'), r), r).toBe(can(r, 'deleteCommunity'));
    }
  });
  it('each line is the server’s own check', () => {
    // Staff post, are not slowed and are not filtered: isPrivileged in every member’s app.
    expect(settingsLib).toMatch(/if \(isPrivileged\(rank\)\) return \{ ok: true \};/);
    expect(settingsLib).toMatch(/if \(!rank \|\| isPrivileged\(rank\) \|\| !\(p\.slowModeSeconds > 0\)/);
    expect(settingsLib).toMatch(/if \(!a \|\| isPrivileged\(rankOf\(a\)\)\) continue;/);
    // Pin: owner, admins, moderators, members when allowed.
    expect(communitiesRoute).toContain("const allowed = isOwner || member?.role === 'ADMIN' || member?.role === 'MODERATOR' || (Boolean(member) && perms?.pinMessages === true);");
    // Remove: anyone above a member, on someone of a lower role.
    expect(membersRoute).toMatch(/if \(!actor \|\| actor === 'MEMBER' \|\| RANK\[current\] >= RANK\[actor\]\)/);
    // Add, answer requests and change roles: owner and admins, roles below their own.
    expect(membersRoute).toContain("'Only the owner and admins can add members.'");
    expect(membersRoute).toContain("'Only the owner and admins answer join requests.'");
    expect(membersRoute).toContain("'Only the owner and admins can change roles.'");
    expect(membersRoute).toMatch(/RANK\[current\] >= RANK\[actor\] \|\| RANK\[role\] >= RANK\[actor\]/);
    // Settings, channels, privacy and the link: owner and admins.
    expect(communitiesRoute).toContain("'Only admins can change these settings.'");
    expect(inviteRoute).toContain('only community admins can create cryptographic invites');
    expect(analyticsRoute).toContain('Admin access required for analytics');
    // Name and description: admins, or members when changeInfo is on.
    expect(idRoute).toMatch(/perms\?\.changeInfo !== true/);
  });
  it('deleting is the owner’s alone on both delete routes (admins used to pass the one Manage calls)', () => {
    expect(communitiesRoute).toContain("'Only the owner can delete this community'");
    const del = idRoute.slice(idRoute.indexOf('export async function DELETE'));
    expect(del).not.toContain('Only owner or admin can delete');
    expect(del).not.toMatch(/role === 'ADMIN'/);
    expect(del.match(/'Only the owner can delete this community'/g)?.length).toBe(2);
    expect(del).toMatch(/if \(String\(community\.ownerAddress \|\| ''\)\.toLowerCase\(\) !== caller\)/);
    expect(manage).toContain("const r = await patch(base, {}, 'DELETE');");
  });
  it('reads, it does not edit: a role picker, a word and an icon per line, and nothing to save', () => {
    const section = between(manage, 'data-testid="role-abilities"', '</section>');
    expect(section).toContain('<LdSegmented<CommunityRole>');
    expect(section).toContain("<LdIcon name={yes ? 'check' : 'x'}");
    expect(section).toContain("{yes ? t('Yes') : t('No')}");
    expect(section).toContain("t('Roles are fixed: what each one can do cannot be changed.')");
    expect(section).not.toMatch(/role="switch"|t\('Save'\)|onClick=\{\(\) => run/);
    expect(roles).not.toMatch(/Delete messages|Mute members|Change the rules/);
  });
});

describe('128: a member’s profile', () => {
  it('names the sheet and the community, and keeps the address and the joined date on one line', () => {
    expect(sheet).toContain("communityName ? `${t('Member profile')} · ${communityName}` : t('Member profile')");
    expect(sheet).toContain("{joinedText ? ` · ${joinedText}` : ''}");
    expect(read('components/communities/CommunityReader.tsx')).toContain('communityName={name || undefined}');
  });
  it('one primary action, writing to them, with no promise the code does not keep', () => {
    expect(sheet).toContain("className=\"ld-btn ld-btn--primary w-full gap-2\" onClick={() => { onMessage?.(a); onClose(); }}");
    // A first message waits in Requests only when the other person turned the privacy shield on
    // (lib/g8/quarantine.ts), and it is off by default (lib/settings/schema.ts), so the sheet says nothing about it.
    expect(read('lib/settings/schema.ts')).toContain('g8_privacy_shield: false,');
    expect(sheet).not.toMatch(/waits in their Requests/);
    expect((sheet.match(/ld-btn--primary/g) || []).length).toBe(1);
  });
  it('keeps Pay, Add and Copy, the role in words and the admin actions; removing is never the primary', () => {
    for (const k of ["t('Pay')", "t('Add')", "t('Copy')", "t('Role')", "t('Admin actions')", "t('Remove from community')", "t('Report')"]) expect(sheet).toContain(k);
    expect(sheet).toContain('ld-btn ld-btn--secondary ld-btn--danger w-full gap-2');
    expect(sheet).toMatch(/canActOn\(myRole, role, 'promote'\) \|\| canActOn\(myRole, role, 'removeMember'\)/);
  });
  it('ink, white and grey: no blue or violet role badges, no red fill, nothing that changes only on hover', () => {
    expect(sheet).not.toMatch(/#1f5fd6|#6b3fd1|#e8f1ff|#f1ecff|#d93036|#fdecec/);
    const profile = between(sheet, 'data-testid="member-profile-title"', 'export function MembersPanel');
    expect(profile).not.toMatch(/hover:/);
  });
  it('promises nothing the code does not have: no mute, no communities in common, no @username', () => {
    const keys = tKeys(sheet).join(' | ');
    expect(keys).not.toMatch(/Mute|in common|@/);
  });
});

describe('harness and texts', () => {
  it('opens Manage, Members and a profile from fixtures, as the owner, without the network', async () => {
    // Later waves append their views (wave 44: reader).
    expect(HARNESS_COMMUNITY_VIEWS).toEqual(expect.arrayContaining(['create', 'create-channels', 'channels', 'request-sent', 'manage', 'members', 'member']));
    expect(harnessCommunityView('members')).toBe('members');
    expect(rankIn(FIXTURE_COMMUNITY, HARNESS_ME)).toBe('OWNER');
    expect(FIXTURE_COMMUNITY.membersCount).toBe(FIXTURE_MEMBERS.length);
    expect(FIXTURE_MEMBERS.find((m) => m.walletAddress === FIXTURE_MEMBER_ADDRESS)?.role).toBe('ADMIN');
    const r = await fixtureFetch(`/api/chat/communities/${FIXTURE_COMMUNITY.id}/members`);
    const d = await r.json();
    expect(d.members).toHaveLength(6);
    expect(d.requests).toEqual(FIXTURE_REQUESTS);
    // A change answers an empty success and changes nothing.
    expect(await (await fixtureFetch(`/api/chat/communities/${FIXTURE_COMMUNITY.id}/members`, { method: 'POST' })).json()).toEqual({});
  });
  it('is captured by the screenshot script', () => {
    const shots = read('scripts/ui/screenshots.mjs');
    for (const v of ['view=manage', 'view=members', 'view=member']) expect(shots).toContain(`'/chat?e2e=communities&${v}'`);
    expect(read('components/chat/e2e/CommunitiesHarness.tsx')).toContain('<MemberSheet');
  });
  it('every key of the four screens is in the four dictionaries, with the same placeholders', () => {
    const keys = new Set([...tKeys(manage), ...tKeys(sheet), ...ROLE_ABILITIES.map((a) => a.label), 'Administration', 'Members', 'Only the owner can delete this community']);
    for (const l of LOCALES) for (const k of keys) {
      expect(dicts[l][k], `${l}: ${k}`).toBeTruthy();
      expect(placeholders(dicts[l][k]), `${l}: ${k}`).toEqual(placeholders(k));
    }
  });
});
