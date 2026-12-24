/**
 * lib/document/legacy-id.ts: the identifier ZKPassport gave this document, computed from the chip.
 *
 * Every account verified until now is remembered by a keyed fingerprint of that identifier
 * (lib/personhood/keys.ts docKey). Reading the same document ourselves gives the same identifier, so the
 * person is recognised and keeps their account, with no migration and no second account.
 *
 *   private = Poseidon2( DG1 padded to 95 | signed hashes padded to 700 | signature )   31 bytes per field
 *   scoped  = Poseidon2( private, SHA-256(domain)[0..31], SHA-256(scope)[0..31] )
 *
 * Source: zkpassport/circuits, src/noir/lib/commitment/common (Apache-2.0). Poseidon2 is a hash here: its
 * field has the size of BN254's order, but no curve takes part, and nothing is proved with it.
 *
 * It is only ever used to recognise. A signature on a curve has a twin that verifies as well, so an
 * identifier made from one is not unique: two exist for the same document (attack A19). ZKPassport's app
 * takes the smaller of the two, and so does this file, whichever the phone sent. What makes one document
 * open one account is documentKeyV2 (lib/personhood/keys.ts), which no signature enters.
 */
import type { KeyObject } from 'node:crypto';
import { createHash } from 'node:crypto';
import * as asn1js from 'asn1js';
import { guarded, refuse } from './errors';

const DG1_BYTES = 95;
const ECONTENT_BYTES = 700;

/** Order of each curve a country may sign with, to tell a signature from its twin. */
const ORDER: Record<string, bigint> = {
  prime256v1: 0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551n,
  secp384r1: 0xffffffffffffffffffffffffffffffffffffffffffffffffc7634d81f4372ddf581a0db248b0a77aecec196accc52973n,
  secp521r1: 0x1fffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffa51868783bf2f966b7fcc0148f709a5d03bb5c9b8899c47aebb6fb71e91386409n,
  brainpoolP256r1: 0xa9fb57dba1eea9bc3e660a909d838d718c397aa3b561a6f7901e0e82974856a7n,
  brainpoolP320r1: 0xd35e472036bc4fb7e13c785ed201e065f98fcfa5b68f12a32d482ec7ee8658e98691555b44c59311n,
  brainpoolP384r1: 0x8cb91e82a3386d280f5d6f7e50e641df152f7109ed5456b31f166e6cac0425a7cf3ab6af6b7fc3103b883202e9046565n,
  brainpoolP512r1: 0xaadd9db8dbe9c48b3fd4e6ae33c9fc07cb308db3b3c9d20ed6639cca70330870553e5c414ca92619418661197fac10471db1d381085ddaddb58796829ca90069n,
};
const FIELD_BYTES: Record<string, number> = { prime256v1: 32, secp384r1: 48, secp521r1: 66, brainpoolP256r1: 32, brainpoolP320r1: 40, brainpoolP384r1: 48, brainpoolP512r1: 64 };

export type Poseidon2 = (fields: bigint[]) => Promise<bigint>;
let cached: Poseidon2 | null = null;
/** Noir's Poseidon2::hash, the same function aztec-nr calls poseidon2_hash. Loaded on first use. */
export async function poseidon2(): Promise<Poseidon2> {
  if (cached) return cached;
  const [{ poseidon2Hash }, { Fr }] = await Promise.all([import('@aztec-labs/foundation/crypto/poseidon'), import('@aztec-labs/aztec.js/fields')]);
  cached = async (fields) => BigInt((await poseidon2Hash(fields.map((x) => new Fr(x)) as never)).toString());
  return cached;
}

const big = (b: Uint8Array): bigint => (b.length ? BigInt('0x' + Buffer.from(b).toString('hex')) : 0n);

/** 31 bytes to a field, last chunk first, the short one at the end: the order the circuits use. */
export function packFields(b: Uint8Array): bigint[] {
  const out: bigint[] = [];
  for (let end = b.length; end > 0; end -= 31) out.push(big(b.subarray(Math.max(0, end - 31), end)));
  return out;
}

function padded(b: Uint8Array, size: number): Uint8Array {
  if (b.length > size) refuse('TOO_LARGE');
  const out = new Uint8Array(size);
  out.set(b);
  return out;
}

/** RSA: as it is. Curves: r and s, each as long as the field, with the smaller of the two valid s. */
export function canonicalSignature(key: KeyObject, signature: Uint8Array): Uint8Array {
  if (key.asymmetricKeyType !== 'ec') return signature;
  const curve = key.asymmetricKeyDetails?.namedCurve ?? '';
  const n = ORDER[curve] ?? refuse('UNKNOWN_CURVE');
  const [r, s] = guarded('SOD_SIGNATURE', () => {
    const v = (asn1js.fromBER(new Uint8Array(signature).slice().buffer).result as unknown as { valueBlock: { value: { valueBlock: { valueHexView: Uint8Array } }[] } }).valueBlock.value;
    return [big(v[0].valueBlock.valueHexView), big(v[1].valueBlock.valueHexView)];
  });
  const low = s > n / 2n ? n - s : s;
  const hex = (x: bigint) => x.toString(16).padStart(FIELD_BYTES[curve] * 2, '0');
  return Buffer.from(hex(r) + hex(low), 'hex');
}

const scopeField = (s: string): bigint => big(createHash('sha256').update(s, 'utf8').digest().subarray(0, 31));

export async function legacyIdentifier(input: { dg1: Uint8Array; eContent: Uint8Array; signature: Uint8Array; signerKey: KeyObject; domain: string; scope: string }, hash?: Poseidon2): Promise<string> {
  const p2 = hash ?? (await poseidon2());
  const own = await p2([
    ...packFields(padded(input.dg1, DG1_BYTES)),
    ...packFields(padded(input.eContent, ECONTENT_BYTES)),
    ...packFields(canonicalSignature(input.signerKey, input.signature)),
  ]);
  return (await p2([own, scopeField(input.domain), scopeField(input.scope)])).toString(10);
}
