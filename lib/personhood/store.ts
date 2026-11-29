/**
 * lib/personhood/store.ts (server only): PersonhoodBinding and PersonhoodChallenge.
 *
 * The database enforces the rule, not the interface: wallet, docKey and personKey are each UNIQUE
 * (prisma/migrations/20261128220000_personhood). A second account for the same document or person
 * fails at insert time, even when two requests race.
 */
import { randomBytes } from 'node:crypto';
import { prisma } from '@/lib/prisma';
import { PERSONHOOD_CHALLENGE_TTL_MS, PERSONHOOD_VERIFIED_TTL_MS } from './config';
import { maskWallet } from './keys';

const db = prisma as any;

export type BindingRow = { wallet: string; docKey: string; personKey: string | null; displayName?: string | null; createdAt: Date };

export async function bindingForWallet(wallet: string): Promise<BindingRow | null> {
  try {
    return (await db.personhoodBinding.findUnique({ where: { wallet: wallet.toLowerCase() } })) ?? null;
  } catch {
    return null; // fail closed: callers treat "no binding" as not verified
  }
}

export type ChallengeRow = { nonce: string; wallet: string | null };

/** A single-use request. Signed in: for that wallet. Signed out: wallet null, claimed later by the same browser. */
export async function createChallenge(wallet: string | null): Promise<{ nonce: string; expiresAt: Date }> {
  const nonce = 'hlp1-' + randomBytes(16).toString('hex');
  const expiresAt = new Date(Date.now() + PERSONHOOD_CHALLENGE_TTL_MS);
  await db.personhoodChallenge.deleteMany({ where: { expiresAt: { lt: new Date(Date.now() - PERSONHOOD_VERIFIED_TTL_MS) } } }).catch(() => {});
  // Older open requests of this wallet stop counting: only the newest QR can complete.
  if (wallet) await db.personhoodChallenge.deleteMany({ where: { wallet: wallet.toLowerCase(), usedAt: null } }).catch(() => {});
  await db.personhoodChallenge.create({ data: { nonce, wallet: wallet ? wallet.toLowerCase() : null, expiresAt } });
  return { nonce, expiresAt };
}

/** Burns the nonce: exactly one verification attempt per request, even under concurrency. */
export async function consumeChallenge(nonce: string): Promise<ChallengeRow | null> {
  if (!/^hlp1-[0-9a-f]{32}$/.test(nonce)) return null;
  const res = await db.personhoodChallenge.updateMany({
    where: { nonce, usedAt: null, expiresAt: { gt: new Date() } },
    data: { usedAt: new Date() },
  });
  if (Number(res?.count ?? 0) !== 1) return null;
  const row = await db.personhoodChallenge.findUnique({ where: { nonce } });
  return row ? { nonce: row.nonce, wallet: row.wallet ?? null } : null;
}

/** Signed out: the verified fingerprints wait on the request until the account is opened. */
export async function markVerified(nonce: string, docKey: string, personKey: string | null, displayName: string | null = null): Promise<void> {
  await db.personhoodChallenge.update({ where: { nonce }, data: { docKey, personKey, displayName, verifiedAt: new Date() } });
}

/** The account opened in the same browser claims a verified request, once, within the request's lifetime. */
export async function claimChallenge(nonce: string): Promise<{ docKey: string; personKey: string | null; displayName: string | null } | null> {
  if (!/^hlp1-[0-9a-f]{32}$/.test(nonce)) return null;
  const res = await db.personhoodChallenge.updateMany({
    where: { nonce, wallet: null, claimedAt: null, verifiedAt: { gt: new Date(Date.now() - PERSONHOOD_VERIFIED_TTL_MS) } },
    data: { claimedAt: new Date() },
  });
  if (Number(res?.count ?? 0) !== 1) return null;
  const row = await db.personhoodChallenge.findUnique({ where: { nonce } });
  await db.personhoodChallenge.delete({ where: { nonce } }).catch(() => {});
  return row?.docKey ? { docKey: row.docKey, personKey: row.personKey ?? null, displayName: row.displayName ?? null } : null;
}

/**
 * A verified, still unclaimed request of this browser, read without using it up: adding a device to a
 * returning person's account (app/api/auth/device-key/request) needs the fresh proof, and the claim
 * that follows the sign-in still needs the request.
 */
export async function verifiedChallenge(nonce: string): Promise<{ docKey: string; personKey: string | null } | null> {
  if (!/^hlp1-[0-9a-f]{32}$/.test(nonce)) return null;
  const row = await db.personhoodChallenge.findFirst({
    where: { nonce, wallet: null, claimedAt: null, verifiedAt: { gt: new Date(Date.now() - PERSONHOOD_VERIFIED_TTL_MS) } },
  }).catch(() => null);
  return row?.docKey ? { docKey: row.docKey, personKey: row.personKey ?? null } : null;
}

/** The account a document or person already holds, if any (sign-in: a returning person). */
export async function bindingFor(docKey: string, personKey: string | null): Promise<BindingRow | null> {
  const or: any[] = [{ docKey }];
  if (personKey) or.push({ personKey });
  return (await db.personhoodBinding.findFirst({ where: { OR: or } }).catch(() => null)) ?? null;
}

export type BindOutcome =
  | { ok: true; already: boolean }
  | { ok: false; code: 'DOCUMENT_TAKEN' | 'PERSON_TAKEN' | 'WALLET_TAKEN'; otherWallet?: string };

export async function bindPerson(wallet: string, docKey: string, personKey: string | null, displayName: string | null = null): Promise<BindOutcome> {
  const w = wallet.toLowerCase();
  const or: any[] = [{ wallet: w }, { docKey }];
  if (personKey) or.push({ personKey });
  const rows: BindingRow[] = await db.personhoodBinding.findMany({ where: { OR: or } });
  const mine = rows.find((r) => r.wallet === w);
  if (mine) {
    // This wallet already belongs to a person: the same person again is fine, anyone else is not.
    const same = mine.docKey === docKey || (personKey !== null && mine.personKey === personKey);
    // Accounts verified before the name was kept get it the next time they scan; it never changes after.
    if (same && displayName && !mine.displayName) {
      await db.personhoodBinding.update({ where: { wallet: w }, data: { displayName } }).catch(() => {});
    }
    return same ? { ok: true, already: true } : { ok: false, code: 'WALLET_TAKEN' };
  }
  const byDoc = rows.find((r) => r.docKey === docKey);
  if (byDoc) return { ok: false, code: 'DOCUMENT_TAKEN', otherWallet: maskWallet(byDoc.wallet) };
  const byPerson = personKey ? rows.find((r) => r.personKey === personKey) : undefined;
  // No address on a name + birth date match: two different people can share both, and the second must
  // not learn anything about the first one's account (29 Nov 2026 review).
  if (byPerson) return { ok: false, code: 'PERSON_TAKEN' };
  try {
    await db.personhoodBinding.create({ data: { wallet: w, docKey, personKey, displayName, method: 'zkpassport', facematch: true } });
  } catch (e: any) {
    // P2002: a parallel request registered the same document, person or wallet first.
    if (e?.code === 'P2002') return { ok: false, code: 'DOCUMENT_TAKEN' };
    throw e;
  }
  await db.user?.updateMany?.({ where: { walletAddress: { equals: w, mode: 'insensitive' } }, data: { isZkVerified: true } }).catch(() => {});
  return { ok: true, already: false };
}


/** Verified names for a set of accounts (the gold tick). Only accounts that passed ZKPassport appear. */
export async function verifiedNames(wallets: string[]): Promise<Record<string, string | null>> {
  const list = Array.from(new Set(wallets.map((w) => w.toLowerCase()).filter((w) => /^0x[0-9a-f]{40}$/.test(w)))).slice(0, 200);
  if (list.length === 0) return {};
  const rows: Array<{ wallet: string; displayName: string | null }> =
    (await db.personhoodBinding.findMany({ where: { wallet: { in: list } }, select: { wallet: true, displayName: true } }).catch(() => [])) ?? [];
  const out: Record<string, string | null> = {};
  for (const r of rows) out[r.wallet] = r.displayName ?? null;
  return out;
}
