/**
 * lib/communities/in-common.ts — design 196 «Contactos en común», in its narrow form (23 Dec 2026, ficha
 * docs/plan/fichas/196-en-comun.md): the communities you and another person are both in.
 *
 * Why this tells nobody anything new: every member of a community already reads its whole member list
 * (GET /api/chat/communities/[id]/members), so the communities you share with someone are ones whose
 * lists already show you both. The server answers from the memberships it already keeps and stores
 * nothing. Contacts in common (the other half of the board) would show you part of someone else's
 * contact list: that waits for the operator (the ficha says why).
 *
 * Pure: no Prisma, no fetch. app/api/chat/communities/in-common/route.ts and
 * components/chat/CommunitiesInCommon.tsx use these.
 */

const ADDRESS = /^0x[0-9a-f]{40}$/;

/** At most this many communities in one answer, sorted by name. */
export const IN_COMMON_MAX = 20;
/** Memberships read per person; a wallet in more communities than this is far outside the beta. */
export const IN_COMMON_SCAN = 500;
/** Per wallet and IP: a request view opens one at a time. */
export const IN_COMMON_RATE = { max: 30, windowSec: 60, prefix: 'rl:in-common' } as const;

export interface CommonCommunity {
  id: string;
  name: string;
  membersCount: number;
}

/** The other person's wallet from ?with=, lower-cased, or null when it is missing, malformed or yours. */
export function peerParam(raw: unknown, caller: string): string | null {
  if (typeof raw !== 'string') return null;
  const a = raw.trim().toLowerCase();
  if (!ADDRESS.test(a)) return null;
  return a === String(caller || '').toLowerCase() ? null : a;
}

/**
 * The ids of communities both wallets belong to: a member row, or ownership without one (the owner may
 * have no member row, as GET /api/chat/communities already allows). Order of the caller's list, no repeats.
 */
export function sharedIds(
  callerMemberOf: Array<string | null | undefined>,
  peerMemberOf: Array<string | null | undefined>,
  owned: Array<{ id?: string | null; ownerAddress?: string | null }>,
  caller: string,
  peer: string,
): string[] {
  const me = caller.toLowerCase();
  const them = peer.toLowerCase();
  const mine: string[] = [];
  const theirs = new Set<string>();
  const add = (list: string[], id: unknown) => { if (typeof id === 'string' && id) list.push(id); };
  for (const id of callerMemberOf) add(mine, id);
  for (const id of peerMemberOf) if (typeof id === 'string' && id) theirs.add(id);
  for (const c of owned) {
    const owner = String(c?.ownerAddress ?? '').toLowerCase();
    if (owner === me) add(mine, c?.id);
    else if (owner === them && typeof c?.id === 'string' && c.id) theirs.add(c.id);
  }
  const out: string[] = [];
  const seen = new Set<string>();
  for (const id of mine) {
    if (seen.has(id) || !theirs.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out;
}

interface CommunityRow {
  id?: string | null;
  name?: string | null;
  moderationStatus?: string | null;
  _count?: { members?: number | null } | null;
}

/** One line, no control or direction-override characters, at most 60 characters (the community name limit). */
function cleanName(raw: unknown): string {
  const s = String(raw ?? '')
    .replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return s.length > 60 ? `${s.slice(0, 59)}…` : s;
}

/**
 * What the screen shows: communities Ledger Chat removed are left out (their members only see the reason
 * why), names cleaned, sorted by name, at most IN_COMMON_MAX. A count below 1 becomes 1: you are in it.
 */
export function inCommonList(rows: CommunityRow[] | null | undefined): CommonCommunity[] {
  const out: CommonCommunity[] = [];
  for (const r of rows ?? []) {
    if (!r || typeof r.id !== 'string' || !r.id) continue;
    if (String(r.moderationStatus ?? 'ACTIVE').toUpperCase() === 'REMOVED') continue;
    const name = cleanName(r.name);
    if (!name) continue;
    const n = Number(r._count?.members);
    out.push({ id: r.id, name, membersCount: Number.isFinite(n) && n >= 1 ? Math.floor(n) : 1 });
  }
  out.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }) || a.id.localeCompare(b.id));
  return out.slice(0, IN_COMMON_MAX);
}

/** The answer of the route as the screen reads it; anything malformed is an empty list. */
export function parseInCommon(body: unknown): CommonCommunity[] {
  const list = (body as { communities?: unknown } | null)?.communities;
  if (!Array.isArray(list)) return [];
  return inCommonList(list.map((c) => {
    const x = (c ?? {}) as { id?: unknown; name?: unknown; membersCount?: unknown };
    return { id: typeof x.id === 'string' ? x.id : null, name: typeof x.name === 'string' ? x.name : null, _count: { members: Number(x.membersCount) } };
  }));
}

/** Two letters for the community's mark: the first letter of its first two words. */
export function communityInitials(name: string): string {
  const letters = name.trim().split(/\s+/).slice(0, 2).map((w) => Array.from(w)[0] ?? '').join('').toUpperCase();
  return letters || '#';
}
