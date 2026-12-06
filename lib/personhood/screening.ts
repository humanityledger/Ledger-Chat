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
 */
/** Loaded on use, so the pure checks below can be imported anywhere (tests, edge code). */
async function db(): Promise<any> {
  return (await import('@/lib/prisma')).prisma as any;
}

/** The contract's fixed floor, as ZKPassport discloses nationality (ISO 3166-1 alpha-3). */
export const SANCTIONED_NATIONALITIES = ['PRK', 'IRN', 'SYR', 'CUB'] as const;

/** Leaf jurisdiction for "screened by the issuer, nationality not disclosed": above every ISO 3166 numeric code. */
export const JURISDICTION_SCREENED = 1000;

/** Outside the floor: a real three-letter code that is not on it. Anything else is not screened. */
export function passesScreening(nationality: unknown): boolean {
  if (typeof nationality !== 'string') return false;
  const n = nationality.trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(n)) return false;
  return !(SANCTIONED_NATIONALITIES as readonly string[]).includes(n);
}

/** Called once per verified document; never stores the nationality itself. Never throws. */
export async function recordScreening(docKey: string, nationality: unknown): Promise<boolean> {
  if (!passesScreening(nationality)) return false;
  try {
    await (await db()).personhoodScreening.upsert({ where: { docKey }, create: { docKey }, update: {} });
    return true;
  } catch {
    return false;
  }
}

/** Any document of this account passed screening (its first one or one linked later). */
export async function isScreened(wallet: string): Promise<boolean> {
  try {
    const w = wallet.toLowerCase();
    const d = await db();
    const binding = await d.personhoodBinding.findUnique({ where: { wallet: w } });
    if (!binding) return false;
    const docs: Array<{ docKey: string }> = (await d.personhoodDocument?.findMany?.({ where: { wallet: w } }).catch(() => [])) ?? [];
    const keys = [binding.docKey, ...docs.map((d) => d.docKey)];
    return (await d.personhoodScreening.count({ where: { docKey: { in: keys } } })) > 0;
  } catch {
    return false;
  }
}
