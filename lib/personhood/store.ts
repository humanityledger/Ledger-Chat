/**
 * lib/personhood/store.ts (server only): PersonhoodBinding and PersonhoodChallenge.
 *
 * The database enforces the rule, not the interface: wallet, docKey and personKey are each UNIQUE
 * (prisma/migrations/20261128220000_personhood). A second account for the same document or person
 * fails at insert time, even when two requests race.
 */
import { addressSpellings } from '@/lib/security/address-spellings';
import { randomBytes } from 'node:crypto';
import { prisma } from '@/lib/prisma';
import { PERSONHOOD_CHALLENGE_TTL_MS, PERSONHOOD_VERIFIED_TTL_MS } from './config';
import { maskWallet } from './keys';
import { findSuspensionForPerson } from '@/lib/moderation/store';

const db = prisma as any;

export type BindingRow = { wallet: string; docKey: string; personKey: string | null; displayName?: string | null; method?: string; facematch?: boolean; createdAt: Date };

/**
 * How a person was checked. facematch false: a chip we read ourselves, and nobody compared a face with its photo.
 * Such an account is one document, not one proven person, so it gets no gold tick, no payments and no credential.
 */
export type Evidence = { method: 'zkpassport' | 'chip'; facematch: boolean; /** Other fingerprints of the same document. */ alsoDocKeys?: string[] };
const BY_ZKPASSPORT: Evidence = { method: 'zkpassport', facematch: true };

/** A live face was matched with the photo of the document. What payments and the credential ask for. */
export function faceChecked(row: Pick<BindingRow, 'method' | 'facematch'> | null | undefined): boolean {
  return !!row && row.facematch !== false && row.method !== 'chip';
}

export async function bindingForWallet(wallet: string): Promise<BindingRow | null> {
  try {
    return (await db.personhoodBinding.findUnique({ where: { wallet: wallet.toLowerCase() } })) ?? null;
  } catch {
    return null; // fail closed: callers treat "no binding" as not verified
  }
}

/**
 * The same, when the caller has to tell "not verified" from "I could not look" (24 Dec 2026, rehearsed with the database
 * stopped): /api/personhood/status answered `verified: false` and took the pass away from people who are verified.
 * It throws; nobody is let in by it.
 */
export async function readBinding(wallet: string): Promise<BindingRow | null> {
  return (await db.personhoodBinding.findUnique({ where: { wallet: wallet.toLowerCase() } })) ?? null;
}

export type ChallengeRow = { nonce: string; wallet: string | null };

/** hlp1: a request for ZKPassport. hld1: for a document we read ourselves. Neither can be spent as the other. */
type RequestKind = 'hlp1' | 'hld1';

/** A single-use request. Signed in: for that wallet. Signed out: wallet null, claimed later by the same browser. */
export async function createChallenge(wallet: string | null, kind: RequestKind = 'hlp1'): Promise<{ nonce: string; expiresAt: Date }> {
  const nonce = `${kind}-` + randomBytes(16).toString('hex');
  const expiresAt = new Date(Date.now() + PERSONHOOD_CHALLENGE_TTL_MS);
  await db.personhoodChallenge.deleteMany({ where: { expiresAt: { lt: new Date(Date.now() - PERSONHOOD_VERIFIED_TTL_MS) } } }).catch(() => {});
  // Older open requests of this wallet stop counting: only the newest QR can complete.
  const others = kind === 'hlp1' ? {} : { nonce: { startsWith: `${kind}-` } };
  if (wallet) await db.personhoodChallenge.deleteMany({ where: { wallet: wallet.toLowerCase(), usedAt: null, ...others } }).catch(() => {});
  await db.personhoodChallenge.create({ data: { nonce, wallet: wallet ? wallet.toLowerCase() : null, expiresAt } });
  return { nonce, expiresAt };
}

/** Burns the nonce: exactly one verification attempt per request, even under concurrency. */
export async function consumeChallenge(nonce: string, kind: RequestKind = 'hlp1'): Promise<ChallengeRow | null> {
  if (!/^[0-9a-z]{4}-[0-9a-f]{32}$/.test(nonce) || !nonce.startsWith(`${kind}-`)) return null;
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
export async function verifiedChallenge(nonce: string): Promise<{ docKey: string; personKey: string | null; displayName: string | null } | null> {
  if (!/^hlp1-[0-9a-f]{32}$/.test(nonce)) return null;
  const row = await db.personhoodChallenge.findFirst({
    where: { nonce, wallet: null, claimedAt: null, verifiedAt: { gt: new Date(Date.now() - PERSONHOOD_VERIFIED_TTL_MS) } },
  }).catch(() => null);
  return row?.docKey ? { docKey: row.docKey, personKey: row.personKey ?? null, displayName: row.displayName ?? null } : null;
}

/** The account a further document of a person was linked to (4 Dec 2026), if any. */
export async function linkedWalletFor(docKey: string): Promise<string | null> {
  const row = await db.personhoodDocument?.findUnique?.({ where: { docKey } }).catch(() => null);
  return row?.wallet ? String(row.wallet).toLowerCase() : null;
}

/**
 * The account a document or person already holds, if any (sign-in: a returning person).
 * docMatch: the account holds THIS document (its first one, or one linked later). Only then may the
 * page be told which account it is: a name and birth date match can be another person.
 */
export async function bindingFor(docKey: string, personKey: string | null): Promise<(BindingRow & { docMatch: boolean }) | null> {
  const linked = await linkedWalletFor(docKey);
  if (linked) {
    const row = await bindingForWallet(linked);
    if (row) return { ...row, docMatch: true };
  }
  const or: any[] = [{ docKey }];
  if (personKey) or.push({ personKey });
  const row: BindingRow | null = (await db.personhoodBinding.findFirst({ where: { OR: or } }).catch(() => null)) ?? null;
  return row ? { ...row, docMatch: row.docKey === docKey } : null;
}

/** Link a further document to the account of the same person; a document already linked elsewhere stays there. */
async function linkDocument(wallet: string, docKey: string): Promise<void> {
  await db.personhoodDocument?.create?.({ data: { docKey, wallet } }).catch(() => {});
}

export type BindOutcome =
  | { ok: true; already: boolean }
  | { ok: false; code: 'DOCUMENT_TAKEN' | 'PERSON_TAKEN' | 'WALLET_TAKEN' | 'SUSPENDED' | 'CHECK_UNAVAILABLE'; otherWallet?: string };

export async function bindPerson(wallet: string, docKey: string, personKey: string | null, displayName: string | null = null, by: Evidence = BY_ZKPASSPORT): Promise<BindOutcome> {
  const w = wallet.toLowerCase();
  const docKeys = [...new Set([docKey, ...(by.alsoDocKeys ?? [])])];
  const or: any[] = [{ wallet: w }, ...docKeys.map((k) => ({ docKey: k }))];
  if (personKey) or.push({ personKey });
  const rows: BindingRow[] = await db.personhoodBinding.findMany({ where: { OR: or } });
  const linked = new Map<string, string>();
  for (const k of docKeys) { const to = await linkedWalletFor(k); if (to) linked.set(k, to); }
  const holds = (r: BindingRow) => docKeys.includes(r.docKey);
  const mine = rows.find((r) => r.wallet === w);
  if (mine) {
    // This wallet already belongs to a person: the same person again is fine, anyone else is not.
    // The same person may come with another document (passport, ID card): it is linked to this
    // account, unless that document already belongs to another account.
    const elsewhere = rows.find((r) => holds(r) && r.wallet !== w)?.wallet ?? [...linked.values()].find((to) => to !== w);
    if (elsewhere) return { ok: false, code: 'DOCUMENT_TAKEN', otherWallet: maskWallet(elsewhere) };
    const same = holds(mine) || linked.size > 0 || (personKey !== null && mine.personKey === personKey);
    if (same) for (const k of docKeys) if (mine.docKey !== k && !linked.has(k)) await linkDocument(w, k);
    // An account that began with a chip and no face passes the face check now. Never the other way round.
    if (same && by.facematch && !faceChecked(mine)) {
      await db.personhoodBinding.update({ where: { wallet: w }, data: { method: by.method, facematch: true } });
      await markUserVerified(w);
    }
    // Accounts verified before the name was kept get it the next time they scan; it never changes after.
    if (same && displayName && !mine.displayName) {
      await db.personhoodBinding.update({ where: { wallet: w }, data: { displayName } }).catch(() => {});
    }
    return same ? { ok: true, already: true } : { ok: false, code: 'WALLET_TAKEN' };
  }
  const byDoc = rows.find(holds);
  if (byDoc) return { ok: false, code: 'DOCUMENT_TAKEN', otherWallet: maskWallet(byDoc.wallet) };
  if (linked.size) return { ok: false, code: 'DOCUMENT_TAKEN', otherWallet: maskWallet([...linked.values()][0]) };
  const byPerson = personKey ? rows.find((r) => r.personKey === personKey) : undefined;
  // No address on a name + birth date match: two different people can share both, and the second must
  // not learn anything about the first one's account (29 Nov 2026 review).
  if (byPerson) return { ok: false, code: 'PERSON_TAKEN' };
  // A person the operator suspended does not get a new account through another document (16 Dec 2026,
  // docs/plan/PROMPT_MODERACION_Y_SOPORTE.md). The lookup fails closed (operator decision, 17 Dec 2026):
  // when it cannot run, no account is opened and the person is asked to try again.
  let suspendedPerson;
  try {
    suspendedPerson = await findSuspensionForPerson(docKey, personKey);
    for (const k of docKeys.slice(1)) suspendedPerson ??= await findSuspensionForPerson(k, personKey);
  } catch {
    return { ok: false, code: 'CHECK_UNAVAILABLE' };
  }
  if (suspendedPerson) return { ok: false, code: 'SUSPENDED' };
  try {
    const account = db.personhoodBinding.create({ data: { wallet: w, docKey, personKey, displayName, method: by.method, facematch: by.facematch } });
    // Every fingerprint of the document or none: a half-written one would leave room for a second account.
    if (docKeys.length === 1) await account;
    else await db.$transaction([account, ...docKeys.slice(1).map((k) => db.personhoodDocument.create({ data: { docKey: k, wallet: w } }))]);
  } catch (e: any) {
    // P2002: a parallel request registered the same document, person or wallet first.
    if (e?.code === 'P2002') return { ok: false, code: 'DOCUMENT_TAKEN' };
    throw e;
  }
  if (by.facematch) await markUserVerified(w);
  return { ok: true, already: false };
}

async function markUserVerified(w: string): Promise<void> {
  await db.user?.updateMany?.({ where: { walletAddress: { in: addressSpellings(w) } }, data: { isZkVerified: true } }).catch(() => {});
}

export type ChipCheck = { level: 'strong' | 'legacy'; algorithms: string; root: string; checkedAt: Date };

/**
 * The last time this account's document was checked by us, and with which algorithms (T16): when one of them falls,
 * the operator knows which accounts to ask again. In its own table, so nothing that reads a binding depends on it.
 */
export async function recordChipCheck(wallet: string, c: ChipCheck): Promise<boolean> {
  const w = wallet.toLowerCase();
  try {
    await db.personhoodChipCheck.upsert({ where: { wallet: w }, create: { wallet: w, ...c }, update: { ...c } });
    return true;
  } catch {
    return false;
  }
}

export async function chipCheckOf(wallet: string): Promise<ChipCheck | null> {
  return (await db.personhoodChipCheck?.findUnique?.({ where: { wallet: wallet.toLowerCase() } }).catch(() => null)) ?? null;
}

/** Verified names for a set of accounts (the gold tick). Only accounts that passed the face check appear. */
export async function verifiedNames(wallets: string[]): Promise<Record<string, string | null>> {
  const list = Array.from(new Set(wallets.map((w) => w.toLowerCase()).filter((w) => /^0x[0-9a-f]{40}$/.test(w)))).slice(0, 200);
  if (list.length === 0) return {};
  const rows: Array<Pick<BindingRow, 'wallet' | 'displayName' | 'method' | 'facematch'>> =
    (await db.personhoodBinding.findMany({ where: { wallet: { in: list } }, select: { wallet: true, displayName: true, method: true, facematch: true } }).catch(() => [])) ?? [];
  const out: Record<string, string | null> = {};
  for (const r of rows) if (faceChecked(r)) out[r.wallet] = r.displayName ?? null;
  return out;
}
