/**
 * lib/aztec/oxide/operation.ts — what an Oxide enclave signs for one payment, rebuilt by us.
 *
 * The enclave returns one signature per note the payment creates and one per withdrawal. Each is an
 * ECDSA signature (secp256k1) over Poseidon2 of the same list of fields: the kind, the anchor block,
 * the token, the portal, the registry, the one commitment being signed, and then every nullifier,
 * note hash and withdrawal of the whole operation. Read from Oxide's `tee-enclave/src/digest.ts` and
 * `TeeSignedData` (zkmoney-public d3b7ea0), whose reference value, also held by the Noir contract's own
 * test, is checked in test/unit/aztec/oxide/operation.test.ts.
 *
 * We compute the fields from *our* simulation and accept the answer only when its lists are exactly
 * ours and every signature verifies. A single missing, extra or foreign signature refuses it all.
 */
import { secp256k1 } from '@noble/curves/secp256k1';
import { bytesToBigInt, concatBytes } from './bytes';
import type { EnclaveKeys } from './enclave-keys';

/** Aztec 6.0.0 protocol limits (`@aztec-labs/constants`); they fix the length of the signed list. */
export const MAX_NULLIFIERS_PER_TX = 64;
export const MAX_NOTE_HASHES_PER_TX = 64;
export const MAX_L2_TO_L1_MSGS_PER_TX = 8;

/** `TEE_SIG_DOMAIN_*` in Oxide's generated constants. */
const DOMAIN = { note: 0n, withdrawal: 1n } as const;

/** The BN254 scalar field, in which every value below lives. */
const FR_MODULUS = 21888242871839275222246405745257275088548364400416034343698204186575808495617n;

/** Poseidon2 over BN254 fields with no separator (`poseidon2_hash` in aztec-nr). Injected, as in lib/g8. */
export type Poseidon2 = (fields: bigint[]) => Promise<bigint>;

export async function foundationPoseidon2(): Promise<Poseidon2> {
  const [{ poseidon2Hash }, { Fr }] = await Promise.all([
    import('@aztec-labs/foundation/crypto/poseidon'),
    import('@aztec-labs/aztec.js/fields'),
  ]);
  return async (fields) => BigInt((await poseidon2Hash(fields.map((x) => new Fr(x)) as never)).toString());
}

export interface OperationCommitments {
  anchorBlockHash: bigint;
  l2Token: `0x${string}`;
  l1Portal: `0x${string}`;
  teeRegistry: `0x${string}`;
  /** Nullifiers of the notes spent and the deposits claimed, in operation order. */
  requiredNullifiers: bigint[];
  /** Siloed hashes of the notes created, in operation order. */
  siloedNoteHashes: bigint[];
  withdrawalMessageHashes: bigint[];
}

export class OperationError extends Error {}

function field(v: bigint, what: string): bigint {
  if (v < 0n || v >= FR_MODULUS) throw new OperationError(`${what} is not a field element.`);
  return v;
}

function bounded(items: readonly bigint[], max: number, what: string): bigint[] {
  if (items.length > max) throw new OperationError(`Too many ${what}: ${items.length}, at most ${max}.`);
  if (new Set(items).size !== items.length) throw new OperationError(`Repeated ${what}.`);
  return [...items.map((v) => field(v, what)), ...Array<bigint>(max - items.length).fill(0n), BigInt(items.length)];
}

export function signedFields(kind: 'note' | 'withdrawal', c: OperationCommitments, commitment: bigint): bigint[] {
  return [
    DOMAIN[kind],
    field(c.anchorBlockHash, 'Anchor block hash'),
    field(BigInt(c.l2Token), 'Token address'),
    BigInt(c.l1Portal),
    BigInt(c.teeRegistry),
    field(commitment, 'Commitment'),
    ...bounded(c.requiredNullifiers, MAX_NULLIFIERS_PER_TX, 'nullifiers'),
    ...bounded(c.siloedNoteHashes, MAX_NOTE_HASHES_PER_TX, 'note hashes'),
    ...bounded(c.withdrawalMessageHashes, MAX_L2_TO_L1_MSGS_PER_TX, 'withdrawals'),
  ];
}

const be = (v: bigint, len: number): Uint8Array => {
  const out = new Uint8Array(len);
  for (let i = len - 1, x = v; i >= 0; i--, x >>= 8n) out[i] = Number(x & 0xffn);
  return out;
};

export async function signedDigest(kind: 'note' | 'withdrawal', c: OperationCommitments, commitment: bigint, hash: Poseidon2): Promise<Uint8Array> {
  return be(await hash(signedFields(kind, c, commitment)), 32);
}

/** The enclave's `signTokenOperation` result, as JSON (every value a 0x field). */
export interface SignAnswer {
  /** r ‖ s, one per created note. */
  signatures: Uint8Array[];
  withdrawalSignatures: Uint8Array[];
  requiredNullifiers: bigint[];
  teeNotes: bigint[];
  withdrawalMessageHashes: bigint[];
}

function hexField(v: unknown): bigint {
  if (typeof v !== 'string' || !/^0x[0-9a-fA-F]{1,64}$/.test(v)) throw new OperationError('The answer holds something that is not a field.');
  return field(BigInt(v), 'A value in the answer');
}

/** Oxide splits r and s into two 128-bit halves, each carried as a field. */
function half(v: unknown): Uint8Array {
  const x = hexField(v);
  if (x >= 1n << 128n) throw new OperationError('Half of a signature is longer than 128 bits.');
  return be(x, 16);
}

export function parseSignAnswer(result: unknown): SignAnswer {
  if (!result || typeof result !== 'object') throw new OperationError('The answer is not an object.');
  const r = result as Record<string, unknown>;
  const list = (k: string): unknown[] => {
    const v = r[k];
    if (!Array.isArray(v)) throw new OperationError(`The answer has no ${k}.`);
    return v;
  };
  const signature = (v: unknown): Uint8Array => {
    if (!v || typeof v !== 'object') throw new OperationError('A signature is not an object.');
    const s = v as Record<string, unknown>;
    return concatBytes(half(s.rHi), half(s.rLo), half(s.sHi), half(s.sLo));
  };
  return {
    signatures: list('signatures').map(signature),
    withdrawalSignatures: list('withdrawalSignatures').map(signature),
    requiredNullifiers: list('requiredNullifiers').map(hexField),
    teeNotes: list('teeNotes').map(hexField),
    withdrawalMessageHashes: list('withdrawalMessageHashes').map(hexField),
  };
}

/** ECDSA over secp256k1 of a 32-byte digest, r ‖ s, with low s as Oxide's contract requires. */
export function enclaveSignatureValid(keys: Pick<EnclaveKeys, 'pubKeyX' | 'pubKeyY'>, digest: Uint8Array, signature: Uint8Array): boolean {
  if (digest.length !== 32 || signature.length !== 64) return false;
  try {
    // Building the signature first rejects r or s outside 1..n-1.
    const compact = new secp256k1.Signature(bytesToBigInt(signature.subarray(0, 32)), bytesToBigInt(signature.subarray(32))).toBytes('compact');
    return secp256k1.verify(compact, digest, concatBytes(Uint8Array.of(4), keys.pubKeyX, keys.pubKeyY), { prehash: false, lowS: true, format: 'compact' });
  } catch {
    return false;
  }
}

const same = (a: readonly bigint[], b: readonly bigint[]) => a.length === b.length && a.every((v, i) => v === b[i]);

/** True only when the answer is about exactly this operation and every signature in it verifies. */
export async function answerMatches(keys: EnclaveKeys, c: OperationCommitments, a: SignAnswer, hash: Poseidon2): Promise<boolean> {
  // An operation that creates no note and withdraws nothing would need no signature at all.
  if (c.siloedNoteHashes.length + c.withdrawalMessageHashes.length === 0) return false;
  if (!same(a.requiredNullifiers, c.requiredNullifiers) || !same(a.teeNotes, c.siloedNoteHashes) || !same(a.withdrawalMessageHashes, c.withdrawalMessageHashes)) return false;
  if (a.signatures.length !== c.siloedNoteHashes.length || a.withdrawalSignatures.length !== c.withdrawalMessageHashes.length) return false;
  for (const [i, h] of c.siloedNoteHashes.entries()) {
    if (!enclaveSignatureValid(keys, await signedDigest('note', c, h, hash), a.signatures[i])) return false;
  }
  for (const [i, h] of c.withdrawalMessageHashes.entries()) {
    if (!enclaveSignatureValid(keys, await signedDigest('withdrawal', c, h, hash), a.withdrawalSignatures[i])) return false;
  }
  return true;
}
