/**
 * Moderation storage (16 Dec 2026, docs/plan/PROMPT_MODERACION_Y_SOPORTE.md): suspensions, community
 * moderation status and the operator's action log.
 *
 * The models are new (migration 20261216120000_moderation_and_support). Until the migration is applied a
 * lookup fails; checks that gate ordinary use fail open (log and allow) so a missing table never locks
 * everyone out, while operator writes fail closed (the operator is told).
 */
import { prisma } from '@/lib/prisma';
import {
  suspensionIsLive, suspensionMatches, applyCommunityAction, normalizeCommunityStatus,
  type SuspensionRow, type CommunityAction, type CommunityModerationStatus,
} from './policy';

// The Prisma client is generated in CI and on Railway; the sandbox cannot download engines, so the new
// models are reached through one untyped handle, as lib/personhood/store.ts does.
const db = prisma as any;

/** Keys of the person behind a wallet: every document key and the person key, if verified. */
export async function personKeysForWallet(wallet: string): Promise<{ docKeys: string[]; personKey: string | null }> {
  const w = wallet.toLowerCase();
  try {
    const [binding, docs] = await Promise.all([
      db.personhoodBinding?.findUnique?.({ where: { wallet: w }, select: { docKey: true, personKey: true } }),
      db.personhoodDocument?.findMany?.({ where: { wallet: w }, select: { docKey: true } }),
    ]);
    const docKeys = new Set<string>();
    if (binding?.docKey) docKeys.add(binding.docKey);
    for (const d of docs ?? []) if (d?.docKey) docKeys.add(d.docKey);
    return { docKeys: [...docKeys], personKey: binding?.personKey ?? null };
  } catch {
    return { docKeys: [], personKey: null };
  }
}

async function liveSuspensions(where: any): Promise<SuspensionRow[]> {
  const rows: SuspensionRow[] = await db.personSuspension.findMany({ where: { ...where, liftedAt: null }, orderBy: { createdAt: 'desc' }, take: 20 });
  return rows.filter((s) => suspensionIsLive(s));
}

/**
 * Thrown when the suspension lookup cannot run (database down, table missing). Operator decision of
 * 17 December 2026: the check fails CLOSED. Callers answer 503 "try again", never "allowed".
 */
export class SuspensionCheckUnavailable extends Error {
  readonly code = 'CHECK_UNAVAILABLE';
  constructor(cause?: unknown) {
    super('The suspension check is unavailable.');
    this.cause = cause;
  }
}

/** The live suspension that applies to this wallet or to its person, or null. Fails closed (throws). */
export async function findSuspensionForWallet(wallet: string): Promise<SuspensionRow | null> {
  const w = wallet.toLowerCase();
  try {
    const { docKeys, personKey } = await personKeysForWallet(w);
    const or: any[] = [{ wallet: w }];
    if (docKeys.length) or.push({ docKeys: { hasSome: docKeys } });
    if (personKey) or.push({ personKey });
    const rows = await liveSuspensions({ OR: or });
    return rows.find((s) => suspensionMatches(s, { wallet: w, docKeys, personKey })) ?? null;
  } catch (e) {
    console.warn('[moderation] suspension lookup failed, refusing:', (e as Error)?.message);
    throw new SuspensionCheckUnavailable(e);
  }
}

/** The live suspension that applies to a document or person key (used before binding a new account). Fails closed (throws). */
export async function findSuspensionForPerson(docKey: string, personKey: string | null): Promise<SuspensionRow | null> {
  try {
    const or: any[] = [{ docKeys: { has: docKey } }];
    if (personKey) or.push({ personKey });
    const rows = await liveSuspensions({ OR: or });
    return rows.find((s) => suspensionMatches(s, { docKeys: [docKey], personKey })) ?? null;
  } catch (e) {
    console.warn('[moderation] person suspension lookup failed, refusing:', (e as Error)?.message);
    throw new SuspensionCheckUnavailable(e);
  }
}

export async function logAction(operator: string, action: string, targetType: string, targetId: string, reason: string, meta?: unknown): Promise<void> {
  await db.moderationAction.create({ data: { operator, action, targetType, targetId, reason, meta: meta ?? undefined } });
}

export async function suspendWallet(operator: string, wallet: string, reason: string, until: Date | null) {
  const w = wallet.toLowerCase();
  const { docKeys, personKey } = await personKeysForWallet(w);
  const row = await db.personSuspension.create({ data: { wallet: w, docKeys, personKey, reason, until, createdBy: operator } });
  await logAction(operator, 'suspend', 'person', w, reason, { suspensionId: row.id, until: until?.toISOString() ?? null, verified: docKeys.length > 0 });
  return row;
}

export async function liftSuspension(operator: string, id: string, reason: string) {
  const row = await db.personSuspension.findUnique({ where: { id } });
  if (!row || row.liftedAt) return null;
  const updated = await db.personSuspension.update({ where: { id }, data: { liftedAt: new Date(), liftedBy: operator } });
  await logAction(operator, 'lift_suspension', 'person', row.wallet, reason, { suspensionId: id });
  return updated;
}

/** Moderation status of a community; ACTIVE when unknown or when the column is not there yet. */
export async function communityModeration(id: string): Promise<{ status: CommunityModerationStatus; reason: string | null }> {
  try {
    const c = await db.community.findUnique({ where: { id }, select: { moderationStatus: true, moderationReason: true } });
    return { status: normalizeCommunityStatus(c?.moderationStatus), reason: c?.moderationReason ?? null };
  } catch {
    return { status: 'ACTIVE', reason: null };
  }
}

export async function moderateCommunity(operator: string, id: string, action: CommunityAction, reason: string) {
  const c = await db.community.findUnique({ where: { id }, select: { id: true, name: true, ownerAddress: true, moderationStatus: true } });
  if (!c) return { ok: false as const, status: 404, error: 'Community not found' };
  const next = applyCommunityAction(c.moderationStatus, action);
  if (!next.ok) return { ok: false as const, status: 409, error: next.error };
  const active = next.status === 'ACTIVE';
  const updated = await db.community.update({
    where: { id },
    data: { moderationStatus: next.status, moderationReason: active ? null : reason, moderatedAt: new Date() },
    select: { id: true, name: true, moderationStatus: true, moderationReason: true, moderatedAt: true },
  });
  await logAction(operator, `community_${action}`, 'community', id, reason, { name: c.name, owner: c.ownerAddress, from: normalizeCommunityStatus(c.moderationStatus), to: next.status });
  return { ok: true as const, community: updated };
}
