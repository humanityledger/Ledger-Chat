/**
 * lib/document/signature.ts: one signature check for the three places that need it: the SOD, the
 * certificate of its signer and the lists we import. OpenSSL does the mathematics; this file only reads
 * which algorithm was named, and refuses what the policy does not list.
 */
import { constants, verify, type KeyObject } from 'node:crypto';
import * as asn1js from 'asn1js';
import { guarded, refuse } from './errors';
import { hashOf, HASHES } from './policy';

const RSA_PKCS1: Record<string, 'sha256' | 'sha384' | 'sha512'> = {
  '1.2.840.113549.1.1.11': 'sha256', '1.2.840.113549.1.1.12': 'sha384', '1.2.840.113549.1.1.13': 'sha512',
};
const ECDSA: Record<string, 'sha256' | 'sha384' | 'sha512'> = {
  '1.2.840.10045.4.3.2': 'sha256', '1.2.840.10045.4.3.3': 'sha384', '1.2.840.10045.4.3.4': 'sha512',
};
const RSA_KEY = '1.2.840.113549.1.1.1';
const RSA_PSS = '1.2.840.113549.1.1.10';
/** Hash inside the name: SHA-1 and SHA-224 with RSA or ECDSA, and MD5. Named so the refusal says why. */
const WEAK = new Set(['1.2.840.113549.1.1.4', '1.2.840.113549.1.1.5', '1.2.840.113549.1.1.14', '1.2.840.10045.4.1', '1.2.840.10045.4.3.1']);

type Hash = 'sha256' | 'sha384' | 'sha512';
type Node = { idBlock: { tagClass: number; tagNumber: number }; valueBlock: { value: Node[]; valueDec: number; toString(): string } };

/** RSASSA-PSS-params (RFC 4055). Absent fields mean SHA-1 and a salt of 20, so they are read, never assumed. */
function pssParams(params: ArrayBuffer | null | undefined): { hash: Hash; saltLength: number } {
  return guarded('SIGNATURE_ALGORITHM', () => {
    if (!params) refuse('HASH_WEAK');
    const root = asn1js.fromBER(params).result as unknown as Node;
    const field = (n: number) => root.valueBlock.value.find((x) => x.idBlock.tagClass === 3 && x.idBlock.tagNumber === n)?.valueBlock.value[0];
    const hash = hashOf(field(0)?.valueBlock.value[0]?.valueBlock.toString() ?? 'sha1');
    // MGF1 takes a hash of its own, and OpenSSL would use the message's: a document that mixes two is refused.
    const mgf = field(1)?.valueBlock.value[1]?.valueBlock.value[0]?.valueBlock.toString() ?? 'sha1';
    if (HASHES[mgf] !== hash) refuse('HASH_WEAK');
    const salt = field(2)?.valueBlock.valueDec ?? 20;
    if (!Number.isInteger(salt) || salt < 0 || salt > 256) refuse('SIGNATURE_ALGORITHM');
    return { hash, saltLength: salt };
  });
}

export interface NamedAlgorithm { algorithm: string; parameters?: ArrayBuffer | null }

/**
 * True when `signature` over `data` is good. `digest`: the hash the container names apart from the
 * signature (CMS does; a certificate does not), which must agree with the one in the algorithm.
 */
export function checkSignature(key: KeyObject, alg: NamedAlgorithm, data: Uint8Array, signature: Uint8Array, digest?: Hash): boolean {
  if (WEAK.has(alg.algorithm)) refuse('HASH_WEAK');
  const rsa = key.asymmetricKeyType === 'rsa' || key.asymmetricKeyType === 'rsa-pss';
  let hash: Hash;
  let options: Parameters<typeof verify>[2];
  if (alg.algorithm === RSA_PSS && rsa) {
    const p = pssParams(alg.parameters);
    hash = p.hash;
    options = { key, padding: constants.RSA_PKCS1_PSS_PADDING, saltLength: p.saltLength };
  } else if (key.asymmetricKeyType === 'rsa' && (alg.algorithm === RSA_KEY || RSA_PKCS1[alg.algorithm])) {
    // "RSA" alone names no hash: only a container that names one may use it.
    hash = RSA_PKCS1[alg.algorithm] ?? digest ?? refuse('SIGNATURE_ALGORITHM');
    options = { key, padding: constants.RSA_PKCS1_PADDING };
  } else if (key.asymmetricKeyType === 'ec' && ECDSA[alg.algorithm]) {
    hash = ECDSA[alg.algorithm];
    options = { key, dsaEncoding: 'der' };
  } else {
    refuse('SIGNATURE_ALGORITHM');
  }
  if (digest && digest !== hash!) refuse('SIGNATURE_ALGORITHM');
  try {
    return verify(hash!, data, options!, signature);
  } catch {
    return false; // a malformed signature is a wrong signature
  }
}
