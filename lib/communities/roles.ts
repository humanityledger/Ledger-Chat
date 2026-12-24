/**
 * lib/communities/roles.ts — Owner > Admin > Moderator > Member, one matrix for UI and tests.
 * The owner is `community.ownerAddress`; the others are `CommunityMember.role` (ADMIN, MODERATOR,
 * MEMBER). The server enforces its own checks (app/api/chat/communities/[id]/members); this only
 * decides what the screen offers, so nobody is shown a button that would be refused.
 */
export type CommunityRole = 'OWNER' | 'ADMIN' | 'MODERATOR' | 'MEMBER';
export const ROLE_RANK: Record<CommunityRole, number> = { OWNER: 3, ADMIN: 2, MODERATOR: 1, MEMBER: 0 };
export const ROLE_LABEL: Record<CommunityRole, string> = { OWNER: 'Owner', ADMIN: 'Admin', MODERATOR: 'Moderator', MEMBER: 'Member' };

export type Permission = 'post' | 'pin' | 'invite' | 'removeMember' | 'promote' | 'editInfo' | 'manageChannels' | 'deleteCommunity';

const MATRIX: Record<CommunityRole, readonly Permission[]> = {
  OWNER: ['post', 'pin', 'invite', 'removeMember', 'promote', 'editInfo', 'manageChannels', 'deleteCommunity'],
  ADMIN: ['post', 'pin', 'invite', 'removeMember', 'promote', 'editInfo', 'manageChannels'],
  MODERATOR: ['post', 'pin', 'invite', 'removeMember'],
  MEMBER: ['post'],
};

export function roleOf(address: string, c: { ownerAddress?: string | null; members?: { walletAddress?: string; role?: string }[] }): CommunityRole | null {
  const a = (address || '').toLowerCase();
  if (!a) return null;
  if ((c.ownerAddress || '').toLowerCase() === a) return 'OWNER';
  const m = (c.members || []).find((x) => (x.walletAddress || '').toLowerCase() === a);
  if (!m) return null;
  return m.role === 'ADMIN' || m.role === 'MODERATOR' ? m.role : 'MEMBER';
}

export const can = (role: CommunityRole | null, p: Permission) => !!role && MATRIX[role].includes(p);

/** Acting on another member: only on someone of a lower rank, never on the owner. */
export function canActOn(actor: CommunityRole | null, target: CommunityRole | null, p: 'removeMember' | 'promote'): boolean {
  if (!actor || !target || target === 'OWNER') return false;
  return can(actor, p) && ROLE_RANK[actor] > ROLE_RANK[target];
}

/** Roles an actor may give: strictly below their own (the owner may make admins). */
export function assignableRoles(actor: CommunityRole | null): CommunityRole[] {
  if (!can(actor, 'promote')) return [];
  return (['ADMIN', 'MODERATOR', 'MEMBER'] as CommunityRole[]).filter((r) => ROLE_RANK[r] < ROLE_RANK[actor!]);
}

/**
 * Design 143: what each role can do, in words, for Manage › Members. Roles are fixed: there are no
 * per-role switches, so this is a reading of the server's own checks, written once
 * (app/api/chat/communities/route.ts, [id]/route.ts, [id]/members, [id]/invite, [id]/analytics and
 * lib/communities/settings.ts). `memberSetting` marks what members get only when the community
 * turns it on in Permissions. test/unit/communities/community-boards-120-121-128-143.test.ts ties
 * each line to its check.
 */
export interface RoleAbility {
  key: 'postAlways' | 'noSlowMode' | 'pin' | 'remove' | 'admit' | 'roles' | 'settings' | 'info' | 'analytics' | 'delete';
  label: string;
  roles: readonly CommunityRole[];
  memberSetting?: 'pinMessages' | 'changeInfo';
}

const STAFF: readonly CommunityRole[] = ['OWNER', 'ADMIN', 'MODERATOR'];
const MANAGERS: readonly CommunityRole[] = ['OWNER', 'ADMIN'];

export const ROLE_ABILITIES: readonly RoleAbility[] = [
  { key: 'postAlways', label: 'Post and start polls when members cannot', roles: STAFF },
  { key: 'noSlowMode', label: 'Not held back by slow mode or the spam filter', roles: STAFF },
  { key: 'pin', label: 'Pin posts for everyone', roles: STAFF, memberSetting: 'pinMessages' },
  { key: 'remove', label: 'Remove members of a lower role', roles: STAFF },
  { key: 'admit', label: 'Add members and answer requests to join', roles: MANAGERS },
  { key: 'roles', label: 'Give roles below their own', roles: MANAGERS },
  { key: 'settings', label: 'Change permissions, moderation, channels, privacy and the invite link', roles: MANAGERS },
  { key: 'info', label: 'Change the name and description', roles: MANAGERS, memberSetting: 'changeInfo' },
  { key: 'analytics', label: 'See analytics', roles: MANAGERS },
  { key: 'delete', label: 'Delete the community', roles: ['OWNER'] },
];

/** May this role do it in this community? A member gets a `memberSetting` ability only when it is on. */
export function roleMay(a: RoleAbility, role: CommunityRole, settings?: { pinMessages?: boolean; changeInfo?: boolean } | null): boolean {
  if (a.roles.includes(role)) return true;
  return role === 'MEMBER' && !!a.memberSetting && settings?.[a.memberSetting] === true;
}

/**
 * Design 120: how many people hold a role (owner, admins, moderators) in a community answer. The
 * owner counts once, with or without a member row.
 */
export function staffCount(c: { ownerAddress?: string | null; members?: { walletAddress?: string | null; role?: string | null }[] | null } | null | undefined): number {
  if (!c) return 0;
  const owner = String(c.ownerAddress || '').toLowerCase();
  const staff = new Set<string>(owner ? [owner] : []);
  for (const m of c.members || []) {
    const a = String(m?.walletAddress || '').toLowerCase();
    if (a && (m?.role === 'ADMIN' || m?.role === 'MODERATOR')) staff.add(a);
  }
  return staff.size;
}

/**
 * Design 125: the people who run a community, for the column beside a channel on a wide screen.
 * The owner first (with or without a member row), then admins, then moderators, each once and in
 * the order the answer gave them. Members without a role are left out.
 */
export function staffList(c: { ownerAddress?: string | null; members?: { walletAddress?: string | null; role?: string | null }[] | null } | null | undefined): { address: string; role: Exclude<CommunityRole, 'MEMBER'> }[] {
  if (!c) return [];
  const owner = String(c.ownerAddress || '').toLowerCase();
  const seen = new Set<string>(owner ? [owner] : []);
  const out: { address: string; role: Exclude<CommunityRole, 'MEMBER'> }[] = owner ? [{ address: owner, role: 'OWNER' }] : [];
  for (const role of ['ADMIN', 'MODERATOR'] as const) {
    for (const m of c.members || []) {
      const a = String(m?.walletAddress || '').toLowerCase();
      if (!a || seen.has(a) || m?.role !== role) continue;
      seen.add(a);
      out.push({ address: a, role });
    }
  }
  return out;
}
