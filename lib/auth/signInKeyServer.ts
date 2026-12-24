/**
 * lib/auth/signInKeyServer.ts (server only): what the sign-in route does with the second signature (lib/g8/signInKey.ts).
 *
 *   PQ_SIGNIN   off       nothing is offered, read or stored (default, and the way back if anything goes wrong)
 *               register  an account that sends a valid one has its key remembered; nobody is refused
 *               require   an account with a key does not enter without it. Accounts without one enter as always
 *
 * A key is remembered once and never changed: every device of an account has the same one, so a different key is never the
 * account's. Before it is remembered, whoever has the secp256k1 key could put theirs first: that is why the other devices
 * are told, and why this has to be on before that key can be computed, not after.
 *
 * Accounts that sign in with an Ethereum wallet have no passkey secret and no second key: nothing changes for them.
 */
import { prisma } from '@/lib/prisma';
import { provenKey } from '@/lib/g8/signInKey';

export type SignInMode = 'off' | 'register' | 'require';
export function signInMode(v: string | undefined = process.env.PQ_SIGNIN): SignInMode {
  const s = String(v ?? '').trim().toLowerCase();
  return s === 'register' || s === 'require' ? s : 'off';
}

export interface KeyStore {
  find(wallet: string): Promise<string | null>;
  /** False when the account already has one. */
  add(wallet: string, publicKey: string): Promise<boolean>;
}
const db = prisma as any;
export const prismaKeyStore: KeyStore = {
  async find(wallet) { return (await db.accountSignInKey.findUnique({ where: { wallet } }))?.publicKey ?? null; },
  async add(wallet, publicKey) {
    try { await db.accountSignInKey.create({ data: { wallet, publicKey } }); return true; } catch (e: any) { if (e?.code === 'P2002') return false; throw e; }
  },
};

export type SignInAnswer =
  | { ok: true; hybrid: boolean; /** A key to remember, once the session is about to be made. */ remember?: string }
  | { ok: false; code: 'PQ_REQUIRED' | 'PQ_INVALID' | 'CHECK_UNAVAILABLE' };

/** After the classical signature was accepted for `message` and `wallet` (lower case). */
export async function checkSignIn(i: { mode: SignInMode; wallet: string; message: unknown; canonical: string; resources: readonly string[] | undefined; proof: unknown }, store: KeyStore = prismaKeyStore): Promise<SignInAnswer> {
  if (i.mode === 'off') return { ok: true, hybrid: false };
  const must = i.mode === 'require';
  let registered: string | null;
  try {
    registered = await store.find(i.wallet);
  } catch {
    // Not knowing whether this account asks for two signatures is no reason to be content with one.
    return must ? { ok: false, code: 'CHECK_UNAVAILABLE' } : { ok: true, hybrid: false };
  }
  // Both signatures over the same characters: the text as it came has to be the text the classical check rebuilt.
  const key = i.proof != null && i.message === i.canonical ? await provenKey(i.proof, i.canonical, i.resources) : null;
  if (registered) {
    if (key === registered) return { ok: true, hybrid: true };
    return must ? { ok: false, code: i.proof == null ? 'PQ_REQUIRED' : 'PQ_INVALID' } : { ok: true, hybrid: false };
  }
  return key ? { ok: true, hybrid: true, remember: key } : { ok: true, hybrid: false };
}

/** Remembers the key. Somebody else's got there first: refused, whatever the mode, because one of the two is not the owner. */
export async function rememberKey(wallet: string, publicKey: string, store: KeyStore = prismaKeyStore): Promise<'new' | 'same' | 'other'> {
  if (await store.add(wallet, publicKey)) return 'new';
  return (await store.find(wallet)) === publicKey ? 'same' : 'other';
}
