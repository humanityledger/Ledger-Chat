/**
 * Server half of lib/privacy/visibility.ts: reads the owners' choices and contact lists, so the
 * public profile routes and the group-invite check apply Settings → Privacy (6 Dec 2026).
 */
import { prisma, prismaRead } from '@/lib/prisma';
import { blockedAmong } from '@/lib/chat/blockFirewall';
import { audiencesFrom, DEFAULT_AUDIENCES, visibleProfile, type Audiences } from '@/lib/privacy/visibility';

const ADDRESS = /^0x[0-9a-f]{40}$/;

/** Each owner's choices (defaults for owners without a row or with unreadable settings). */
export async function audiencesFor(owners: string[]): Promise<Map<string, Audiences>> {
  const list = [...new Set(owners.map((a) => a.toLowerCase()).filter((a) => ADDRESS.test(a)))];
  const out = new Map<string, Audiences>(list.map((a) => [a, DEFAULT_AUDIENCES]));
  if (!list.length) return out;
  const db = prismaRead ?? prisma;
  const rows = await db.user.findMany({ where: { walletAddress: { in: list } }, select: { walletAddress: true, extendedSettings: true } });
  for (const r of rows) out.set(r.walletAddress.toLowerCase(), audiencesFrom(r.extendedSettings));
  return out;
}

/** The owners who have `viewer` in their contacts, without those with a block between them. Throws when either list cannot be read. */
export async function ownersWithContact(owners: string[], viewer: string | null | undefined): Promise<Set<string>> {
  const v = (viewer || '').toLowerCase();
  const list = [...new Set(owners.map((a) => a.toLowerCase()).filter((a) => ADDRESS.test(a)))];
  if (!ADDRESS.test(v) || !list.length) return new Set();
  const db = prismaRead ?? prisma;
  const rows = await db.chatContact.findMany({ where: { owner: { in: list }, peer: v }, select: { owner: true } });
  const found = rows.map((r) => r.owner.toLowerCase());
  const blocked = await blockedAmong(v, found);
  return new Set(found.filter((a) => !blocked.has(a)));
}

/**
 * Applies photo and info privacy to profiles for one viewer. `known` are audiences already at hand
 * (from the cache); only owners without them are read, and contacts are read only for owners who
 * chose "My contacts". If a read fails the restricted fields are dropped: never more than allowed.
 */
export async function applyProfilePrivacy<T extends { avatarUrl?: string | null; bio?: string | null }>(
  profiles: Record<string, T>,
  viewer: string | null | undefined,
  known: Map<string, Audiences> = new Map(),
): Promise<Record<string, T>> {
  const v = (viewer || '').toLowerCase();
  const owners = Object.keys(profiles);
  const out: Record<string, T> = {};
  let audiences = new Map(known);
  try {
    const missing = owners.filter((a) => !audiences.has(a));
    if (missing.length) for (const [a, aud] of await audiencesFor(missing)) audiences.set(a, aud);
  } catch {
    audiences = new Map(owners.map((a) => [a, known.get(a) ?? { photo: 'nobody', bio: 'nobody', groups: 'nobody' }]));
  }
  const needContacts = owners.filter((a) => a !== v && (audiences.get(a)?.photo === 'contacts' || audiences.get(a)?.bio === 'contacts'));
  let contactOf = new Set<string>();
  try { contactOf = needContacts.length ? await ownersWithContact(needContacts, v) : contactOf; } catch { /* unknown: not a contact */ }
  for (const a of owners) {
    const aud = audiences.get(a) ?? DEFAULT_AUDIENCES;
    out[a] = visibleProfile(profiles[a], aud, { isSelf: !!v && a === v, isContact: contactOf.has(a) });
  }
  return out;
}
