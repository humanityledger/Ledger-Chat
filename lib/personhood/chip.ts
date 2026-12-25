/**
 * lib/personhood/chip.ts (server only): from a document we checked ourselves (lib/document) to the
 * fingerprints an account is remembered by. The document's data comes in, keyed fingerprints go out.
 *
 *   docKey      the fingerprint of ZKPassport's identifier, so an account verified before is recognised;
 *   alsoDocKeys documentKeyV2, which no signature enters, so one document opens one account;
 *   personKey   the same as always.
 *
 * ZKPassport reads only the FIRST given name, up to the first filler. The person key is made with that, so it
 * is made with that here too: with every given name, a renewed document would look like another person's.
 */
import { createHash, createHmac } from 'node:crypto';
import { DocError } from '@/lib/document/errors';
import { legacyIdentifier, type Poseidon2 } from '@/lib/document/legacy-id';
import type { VerifiedDocument } from '@/lib/document/verify';
import { personhoodDomain, PERSONHOOD_SCOPE } from './config';
import { docKey, documentKeyV2, normalizeNameTokens, personKey } from './keys';
import type { ChipCheck } from './store';

export interface ChipPerson { docKey: string; alsoDocKeys: string[]; personKey: string | null }

export async function chipPerson(secret: Buffer, d: VerifiedDocument, dg1: Uint8Array, hash?: Poseidon2): Promise<ChipPerson> {
  const v2 = documentKeyV2(secret, d.mrz);
  const { eContent, signature, signer } = d.security;
  let v1: string | null = null;
  try {
    v1 = docKey(secret, await legacyIdentifier({ dg1, eContent, signature, signerKey: signer.publicKey, domain: personhoodDomain(), scope: PERSONHOOD_SCOPE }, hash));
  } catch (e) {
    // A document ZKPassport's circuits have no room for: nobody can have verified with it. Any other failure is
    // not an answer, and going on without the old identifier would hide the account this person already has.
    if (!(e instanceof DocError) || (e.code !== 'TOO_LARGE' && e.code !== 'UNKNOWN_CURVE')) throw e;
  }
  const names = normalizeNameTokens(d.mrz.given.split(' ')[0], d.mrz.surname);
  return { docKey: v1 ?? v2, alsoDocKeys: v1 ? [v2] : [], personKey: personKey(secret, names, d.mrz.birth) };
}

/**
 * What the chip is asked to sign: eight bytes, the size ICAO fixed. Made from the single-use request and the account, so
 * an answer given for one is of no use for another (attack A20).
 */
export function chipChallenge(nonce: string, wallet: string): Uint8Array {
  return new Uint8Array(createHash('sha256').update(`hl/document/chip-challenge/v1|${nonce}|${wallet.toLowerCase()}`, 'utf8').digest().subarray(0, 8));
}

/** The same root gives every account another tag: only the holder of the secret can tell who shares one. */
export function rootTag(secret: Buffer, rootSha256: string, wallet: string): string {
  return createHmac('sha256', secret).update(`hl/personhood/chip-root/v1|${rootSha256}|${wallet.toLowerCase()}`, 'utf8').digest('hex');
}

export function chipCheck(secret: Buffer, d: VerifiedDocument, wallet: string, now: Date): ChipCheck {
  return { level: d.level, algorithms: d.algorithms, root: rootTag(secret, d.root.sha256, wallet), checkedAt: now };
}
