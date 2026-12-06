/**
 * lib/personhood/screening.ts (server only): sanctions screening for the Aztec human credential.
 *
 * 6 Dec 2026. IdentityCredential (contracts/aztec/identity) refuses jurisdiction 0 and the sanctioned
 * floor (KP, IR, SY, CU), but Phase A issued every leaf with jurisdiction 0 ("not disclosed"): every
 * claim would have failed in verify_and_claim. The server keeps no nationality (docs/PERSONHOOD.md), so
 * it now keeps only the answer to one question, asked once at verification: is this document's
 * nationality outside the sanctioned floor? A document that passes is recorded by its keyed fingerprint;
 * its credential carries JURISDICTION_SCREENED, a code outside ISO 3166 numeric that the contract accepts.
 * A document that does not pass, or whose nationality is missing, is simply not recorded (fail closed).
 * The contract's own updatable list compares ISO codes, so it never matches 1000: our list is applied
 * here, at every scan and at every tree the operator publishes (SCREENING_LIST_VERSION).
 */
/** Loaded on use, so the pure checks below can be imported anywhere (tests, edge code). */
async function db(): Promise<any> {
  return (await import('@/lib/prisma')).prisma as any;
}

/** The contract's fixed floor, as ZKPassport discloses nationality (ISO 3166-1 alpha-3). */
export const SANCTIONED_NATIONALITIES = ['PRK', 'IRN', 'SYR', 'CUB'] as const;

/**
 * Version of the list above (security review M-1, 6 Dec 2026). The server keeps no nationality, so
 * it cannot tell who a newly listed country affects: raise this number whenever the list changes,
 * and every screening made against an older list stops counting. Those accounts leave the next
 * published credential tree until they scan their document again.
 */
export const SCREENING_LIST_VERSION = 1;

/** Leaf jurisdiction for "screened by the issuer, nationality not disclosed": above every ISO 3166 numeric code. */
export const JURISDICTION_SCREENED = 1000;

/** Outside the floor: a real three-letter code that is not on it. Anything else is not screened. */
export function passesScreening(nationality: unknown): boolean {
  if (typeof nationality !== 'string') return false;
  const n = nationality.trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(n)) return false;
  return !(SANCTIONED_NATIONALITIES as readonly string[]).includes(n);
}

/**
 * Called on every verified scan; never stores the nationality itself. Never throws. A scan that
 * passes refreshes the time and the list version; one that does not pass removes an earlier
 * screening of the same document (it no longer holds).
 */
export async function recordScreening(docKey: string, nationality: unknown, now = new Date()): Promise<boolean> {
  try {
    const d = await db();
    if (!passesScreening(nationality)) {
      await d.personhoodScreening.deleteMany({ where: { docKey } });
      return false;
    }
    const data = { screenedAt: now, listVersion: SCREENING_LIST_VERSION };
    await d.personhoodScreening.upsert({ where: { docKey }, create: { docKey, ...data }, update: data });
    return true;
  } catch {
    return false;
  }
}

async function docKeysOf(d: any, wallets: string[]): Promise<Map<string, string>> {
  const byKey = new Map<string, string>();
  const bindings: Array<{ wallet: string; docKey: string }> = await d.personhoodBinding.findMany({ where: { wallet: { in: wallets } }, select: { wallet: true, docKey: true } });
  for (const b of bindings) byKey.set(b.docKey, b.wallet);
  const docs: Array<{ wallet: string; docKey: string }> =
    (await d.personhoodDocument?.findMany?.({ where: { wallet: { in: wallets } }, select: { wallet: true, docKey: true } }).catch(() => [])) ?? [];
  for (const x of docs) byKey.set(x.docKey, x.wallet);
  return byKey;
}

/** Whether any document of this account is screened against the current list, and when it was last scanned. */
export async function screeningOf(wallet: string): Promise<{ current: boolean; lastAt: Date | null }> {
  try {
    const w = wallet.toLowerCase();
    const d = await db();
    const keys = [...(await docKeysOf(d, [w])).keys()];
    if (keys.length === 0) return { current: false, lastAt: null };
    const rows: Array<{ screenedAt: Date; listVersion: number }> = await d.personhoodScreening.findMany({
      where: { docKey: { in: keys }, listVersion: SCREENING_LIST_VERSION },
      select: { screenedAt: true, listVersion: true },
    });
    if (rows.length === 0) return { current: false, lastAt: null };
    const lastAt = rows.reduce((a, r) => (r.screenedAt > a ? r.screenedAt : a), rows[0].screenedAt);
    return { current: true, lastAt };
  } catch {
    return { current: false, lastAt: null };
  }
}

/** Any document of this account passed screening against the current list. */
export async function isScreened(wallet: string): Promise<boolean> {
  return (await screeningOf(wallet)).current;
}

/** Of these wallets, the ones screened against the current list (for the operator's tree). */
export async function screenedWallets(wallets: string[]): Promise<Set<string>> {
  const out = new Set<string>();
  if (wallets.length === 0) return out;
  const d = await db();
  const all = [...new Set(wallets.map((w) => w.toLowerCase()))];
  for (let i = 0; i < all.length; i += 2000) {
    const byKey = await docKeysOf(d, all.slice(i, i + 2000));
    const keys = [...byKey.keys()];
    if (keys.length === 0) continue;
    const rows: Array<{ docKey: string }> = await d.personhoodScreening.findMany({
      where: { docKey: { in: keys }, listVersion: SCREENING_LIST_VERSION },
      select: { docKey: true },
    });
    for (const r of rows) out.add(byKey.get(r.docKey)!);
  }
  return out;
}
