/**
 * lib/document/chip-presence.ts: is the chip here, or only a copy of what it holds?
 *
 * Everything a country signs can be copied by whoever once read the document: a hotel, an airline, a
 * border. Active authentication (Doc 9303-11 §6.1) tells them apart. The chip signs a challenge with a key
 * that never leaves it, and the country signed the matching public key (data group 15).
 *
 * Many documents, most of the European Union's among them, use chip authentication instead (data group 14).
 * That one is a key agreement whose proof is the next encrypted message, so the server has to speak the
 * chip's protocol through the phone. It is not written: there is no real chip here to check it against,
 * and a mistake would accept copies. Those documents come out as `unproven`, never as present.
 */
import { constants, createHash, createPublicKey, publicDecrypt, verify, type KeyObject } from 'node:crypto';
import { DocError, guarded, refuse } from './errors';
import { sizeOf } from './policy';
import { sameBytes, ber } from './sod';
import { guardAsn1, MAX_DG, readTlv, unwrap } from './tlv';

export const CHALLENGE_BYTES = 8;
export type Presence = 'active' | 'unproven';

/** ISO 9796-2, trailer CC: the byte before it names the hash. BC alone is SHA-1. */
const TRAILER: Record<number, string> = { 0x33: 'sha1', 0x38: 'sha224', 0x34: 'sha256', 0x36: 'sha384', 0x35: 'sha512' };
/** BSI TR-03111 plain ECDSA, as ActiveAuthenticationInfo names it. */
const PLAIN_ECDSA: Record<string, string> = {
  '0.4.0.127.0.7.1.1.4.1.2': 'sha224', '0.4.0.127.0.7.1.1.4.1.3': 'sha256', '0.4.0.127.0.7.1.1.4.1.4': 'sha384', '0.4.0.127.0.7.1.1.4.1.5': 'sha512',
};
const ACTIVE_AUTHENTICATION = '2.23.136.1.1.5';

/**
 * The chip's own key may be smaller and its hash older than what lib/document/policy.ts asks of a country:
 * they protect one document against being copied, for one challenge that lives minutes, and RSA-1024 with
 * SHA-1 is what much of the world carries. Anything below that is refused. The size is kept with the check
 * ('chip-rsa1024'): whoever read a document and can break a key that small can make a copy of it.
 */
const MIN_CHIP_RSA = 1024;
const MIN_CHIP_EC_ORDER = 224;

/** RSA: digital signature scheme 1 of ISO 9796-2, partial recovery. The chip chooses M1; the challenge is M2. */
function rsaAnswers(key: KeyObject, challenge: Uint8Array, signature: Uint8Array): boolean {
  let f: Buffer;
  try {
    f = publicDecrypt({ key, padding: constants.RSA_NO_PADDING }, signature);
  } catch {
    return false;
  }
  let end = f.length - 1;
  let hash = 'sha1';
  if (f[end] === 0xcc) {
    hash = TRAILER[f[end - 1]] ?? '';
    end -= 1;
  } else if (f[end] !== 0xbc) return false;
  if (!hash) return false;
  const size = createHash(hash).digest().length;
  // 6A: header 01, partial recovery, no padding bits left. Any other header would let bytes go unchecked.
  if (f[0] !== 0x6a || end - size < 1) return false;
  const m1 = f.subarray(1, end - size);
  return sameBytes(f.subarray(end - size, end), createHash(hash).update(m1).update(challenge).digest());
}

function ecdsaHash(dg14: Uint8Array): string {
  return guarded('CHIP_KEY', () => {
    const set = ber(unwrap(dg14, 0x6e, 'CHIP_KEY', 'CHIP_KEY')).valueBlock.value;
    const info = set.find((x) => x.valueBlock.value[0].valueBlock.toString() === ACTIVE_AUTHENTICATION) ?? refuse('CHIP_KEY');
    return PLAIN_ECDSA[info.valueBlock.value[2].valueBlock.toString()] ?? refuse('CHIP_KEY');
  });
}

/** Returns the size of the chip's key. dg15 and dg14 have already been matched with the hashes the country signed (lib/document/verify.ts). */
export function verifyActiveAuthentication(input: { dg15: Uint8Array; dg14: Uint8Array | null; challenge: Uint8Array; signature: Uint8Array }): string {
  if (input.challenge.length !== CHALLENGE_BYTES) refuse('CHIP_CHALLENGE');
  if (input.signature.length < 40 || input.signature.length > 1024) refuse('CHIP_SIGNATURE');
  const spki = unwrap(input.dg15, 0x6f, 'CHIP_KEY', 'CHIP_KEY');
  guardAsn1(spki);
  if (readTlv(spki, 0).end !== spki.length) refuse('CHIP_KEY');
  const key = guarded('CHIP_KEY', () => createPublicKey({ key: Buffer.from(spki), format: 'der', type: 'spki' }));
  let good = false;
  if (key.asymmetricKeyType === 'rsa') {
    if ((key.asymmetricKeyDetails?.modulusLength ?? 0) < MIN_CHIP_RSA || (key.asymmetricKeyDetails?.publicExponent ?? 0n) < 3n) refuse('CHIP_KEY');
    good = rsaAnswers(key, input.challenge, input.signature);
  } else if (key.asymmetricKeyType === 'ec') {
    if (!key.asymmetricKeyDetails?.namedCurve) refuse('CHIP_KEY');
    // r and s, each as long as the order of the curve.
    if (input.signature.length % 2 || input.signature.length * 4 < MIN_CHIP_EC_ORDER) refuse('CHIP_SIGNATURE');
    const hash = ecdsaHash(input.dg14 ?? refuse('CHIP_KEY'));
    try {
      good = verify(hash, input.challenge, { key, dsaEncoding: 'ieee-p1363' }, input.signature);
    } catch (e) {
      if (e instanceof DocError) throw e;
    }
  } else {
    refuse('CHIP_KEY');
  }
  if (!good) refuse('CHIP_SIGNATURE');
  return `chip-${sizeOf(key)}`;
}

export { MAX_DG };
