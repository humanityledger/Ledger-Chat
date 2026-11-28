/**
 * lib/personhood/store.ts (server only): PersonhoodBinding and PersonhoodChallenge.
 *
 * The database enforces the rule, not the interface: wallet, docKey and personKey are each UNIQUE
 * (prisma/migrations/20261128220000_personhood). A second account for the same document or person
 * fails at insert time, even when two requests race.
 */
import { randomBytes } from 'node:crypto';
import { prisma } from '@/lib/prisma';
import { PERSONHOOD_CHALLENGE_TTL_MS } from './config';
import { maskWallet } from './keys';

const db = prisma as any;

export type BindingRow = { wallet: string; docKey: string; personKey: string | null; createdAt: Date };

export async function bindingForWallet(wallet: string): Promise<BindingRow | null> {
  return (await db.personhoodBinding.findUnique({ where: { wallet: wallet.toLowerCase() } }).catch(() => null)) ?? null;
}

export async function createChallenge(wallet: string): Promise<{ nonce: string; expiresAt: Date }> {
  const nonce = 'hlp1-' + randomBytes(16).toString('hex');
  const expiresAt = new Date(Date.now() + PERSONHOOD_CHALLENGE_TTL_MS);
  // Older open requests of this wallet stop counting: only the newest QR can complete.
  await db.personhoodChallenge.deleteMany({ where: { wallet: wallet.toLowerCase(), usedAt: null } }).catch(() => {});
  await db.personhoodChallenge.create({ data: { nonce, wallet: wallet.toLowerCase(), expiresAt } });
  return { nonce, expiresAt };
}

/** Burns the nonce: exactly one verification attempt per request, even under concurrency. */
export async function consumeChallenge(wallet: string, nonce: string): Promise<boolean> {
  if (!/^hlp1-[0-9a-f]{32}$/.test(nonce)) return false;
  const res = await db.personhoodChallenge.updateMany({
    where: { nonce, wallet: wallet.toLowerCase(), usedAt: null, expiresAt: { gt: new Date() } },
    data: { usedAt: new Date() },
  });
  return Number(res?.count ?? 0) === 1;
}

export type BindOutcome =
  | { ok: true; already: boolean }
  | { ok: false; code: 'DOCUMENT_TAKEN' | 'PERSON_TAKEN' | 'WALLET_TAKEN'; otherWallet?: string };

export async function bindPerson(wallet: string, docKey: string, personKey: string | null): Promise<BindOutcome> {
  const w = wallet.toLowerCase();
  const or: any[] = [{ wallet: w }, { docKey }];
  if (personKey) or.push({ personKey });
  const rows: BindingRow[] = await db.personhoodBinding.findMany({ where: { OR: or } });
  const mine = rows.find((r) => r.wallet === w);
  if (mine) {
    // This wallet already belongs to a person: the same person again is fine, anyone else is not.
    const same = mine.docKey === docKey || (personKey !== null && mine.personKey === personKey);
    return same ? { ok: true, already: true } : { ok: false, code: 'WALLET_TAKEN' };
  }
  const byDoc = rows.find((r) => r.docKey === docKey);
  if (byDoc) return { ok: false, code: 'DOCUMENT_TAKEN', otherWallet: maskWallet(byDoc.wallet) };
  const byPerson = personKey ? rows.find((r) => r.personKey === personKey) : undefined;
  if (byPerson) return { ok: false, code: 'PERSON_TAKEN', otherWallet: maskWallet(byPerson.wallet) };
  try {
    await db.personhoodBinding.create({ data: { wallet: w, docKey, personKey, method: 'zkpassport', facematch: true } });
  } catch (e: any) {
    // P2002: a parallel request registered the same document, person or wallet first.
    if (e?.code === 'P2002') return { ok: false, code: 'DOCUMENT_TAKEN' };
    throw e;
  }
  await db.user?.updateMany?.({ where: { walletAddress: { equals: w, mode: 'insensitive' } }, data: { isZkVerified: true } }).catch(() => {});
  return { ok: true, already: false };
}
