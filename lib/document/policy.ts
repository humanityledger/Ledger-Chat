/**
 * lib/document/policy.ts: which algorithms are enough. The only file that decides it (§T5).
 *
 * A document is as strong as the weakest signature between it and the root of its country, so every key
 * and hash of the chain is asked here and the lowest answer wins.
 *
 *   strong   RSA of 3072 bits or more, or a named curve of 384 bits or more, with SHA-256 or better.
 *   legacy   RSA of 2048 to 3071 bits, or a named curve of 256 to 383 bits.
 *   refused  SHA-1, anything smaller, and any curve OpenSSL does not recognise by its parameters. That
 *            last rule is what stops a known curve with a changed generator (attack A11): once a
 *            parameter differs, the curve has no name.
 *
 * What `legacy` is allowed to do is the operator's decision D3 (lib/document/config.ts), not this file's.
 */
import type { KeyObject } from 'node:crypto';
import { refuse } from './errors';

export type Level = 'strong' | 'legacy';

/** SHA-2 only. SHA-1 and SHA-224 are absent on purpose. */
export const HASHES: Readonly<Record<string, 'sha256' | 'sha384' | 'sha512'>> = {
  '2.16.840.1.101.3.4.2.1': 'sha256',
  '2.16.840.1.101.3.4.2.2': 'sha384',
  '2.16.840.1.101.3.4.2.3': 'sha512',
};
export const hashOf = (oid: string): 'sha256' | 'sha384' | 'sha512' => HASHES[oid] ?? refuse('HASH_WEAK');

const CURVE_BITS: Readonly<Record<string, number>> = {
  prime256v1: 256, brainpoolP256r1: 256, brainpoolP320r1: 320,
  secp384r1: 384, brainpoolP384r1: 384, brainpoolP512r1: 512, secp521r1: 521,
};
/** Known and too small: told apart from an unknown curve only to say why. */
const SMALL_CURVES = new Set(['prime192v1', 'secp224r1', 'brainpoolP160r1', 'brainpoolP192r1', 'brainpoolP224r1']);

export function levelOfKey(key: KeyObject): Level {
  if (key.type !== 'public') refuse('KEY_WEAK');
  if (key.asymmetricKeyType === 'rsa' || key.asymmetricKeyType === 'rsa-pss') {
    const bits = key.asymmetricKeyDetails?.modulusLength ?? 0;
    if (bits < 2048 || (key.asymmetricKeyDetails?.publicExponent ?? 0n) < 3n) refuse('KEY_WEAK');
    return bits >= 3072 ? 'strong' : 'legacy';
  }
  if (key.asymmetricKeyType !== 'ec') refuse('SIGNATURE_ALGORITHM');
  const name = key.asymmetricKeyDetails?.namedCurve ?? '';
  if (SMALL_CURVES.has(name)) refuse('KEY_WEAK');
  const bits = CURVE_BITS[name] ?? refuse('UNKNOWN_CURVE');
  return bits >= 384 ? 'strong' : 'legacy';
}

/** "rsa4096", "ec384": the size and not the name of the curve, which would point at a few countries. */
export const sizeOf = (key: KeyObject): string => (key.asymmetricKeyType === 'ec' ? `ec${CURVE_BITS[key.asymmetricKeyDetails?.namedCurve ?? ''] ?? 0}` : `rsa${key.asymmetricKeyDetails?.modulusLength ?? 0}`);

export const weakest = (levels: readonly Level[]): Level => (levels.includes('legacy') ? 'legacy' : 'strong');
