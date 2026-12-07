/** An Oxide enclave double for the tests: our own keys, the real sealing and the real answer shape. */
import { p256 } from '@noble/curves/nist';
import { secp256k1 } from '@noble/curves/secp256k1';
import { bytesToHex, utf8 } from '@/lib/aztec/oxide/bytes';
import { teeAddress, type EnclaveKeys } from '@/lib/aztec/oxide/enclave-keys';
import type { PinnedEnclave } from '@/lib/aztec/oxide/enclave';
import { aesGcmSeal, exportSecret, openWith, setupBaseR } from '@/lib/aztec/oxide/hpke';
import { signedDigest, type OperationCommitments, type Poseidon2 } from '@/lib/aztec/oxide/operation';
import { TRANSPORT_LABELS } from '@/lib/aztec/oxide/transport';

const hex = (v: bigint) => `0x${v.toString(16).padStart(64, '0')}`;

/** The result of `signTokenOperation`, as the enclave serialises it. */
export async function signAnswerJson(sk: Uint8Array, c: OperationCommitments, hash: Poseidon2): Promise<unknown> {
  const sign = async (kind: 'note' | 'withdrawal', commitment: bigint) => {
    const b = secp256k1.sign(await signedDigest(kind, c, commitment, hash), sk, { prehash: false, lowS: true }).toBytes('compact');
    const half = (i: number) => `0x${bytesToHex(b.subarray(i * 16, i * 16 + 16)).padStart(64, '0')}`;
    return { rHi: half(0), rLo: half(1), sHi: half(2), sLo: half(3) };
  };
  return {
    signatures: await Promise.all(c.siloedNoteHashes.map((h) => sign('note', h))),
    withdrawalSignatures: await Promise.all(c.withdrawalMessageHashes.map((h) => sign('withdrawal', h))),
    requiredNullifiers: c.requiredNullifiers.map(hex),
    teeNotes: c.siloedNoteHashes.map(hex),
    withdrawalMessageHashes: c.withdrawalMessageHashes.map(hex),
  };
}

export function enclaveDouble() {
  const signSk = secp256k1.utils.randomPrivateKey();
  const signPk = secp256k1.getPublicKey(signSk, false);
  const encSk = p256.utils.randomPrivateKey();
  const encPk = p256.getPublicKey(encSk, false);
  const keys: EnclaveKeys = { pubKeyX: signPk.slice(1, 33), pubKeyY: signPk.slice(33), encPubKeyX: encPk.slice(1, 33), encPubKeyY: encPk.slice(33) };
  const pinned: PinnedEnclave = { tee: teeAddress(keys), keys, encKey: encPk, attestedAt: new Date('2026-12-07T12:00:00Z'), moduleId: 'test', registrationLeafIndex: 7n };
  /** Opens a sealed request, hands its JSON to `answer` and seals what it returns. */
  const respond = async (wire: Uint8Array, answer: (request: any) => unknown): Promise<Uint8Array> => {
    const r = setupBaseR(wire.subarray(0, 65), encSk);
    const request = JSON.parse(new TextDecoder().decode(await openWith(r, TRANSPORT_LABELS.REQ_AAD, wire.subarray(65))));
    const key = exportSecret(r, TRANSPORT_LABELS.RESP_EXPORT, 16);
    return aesGcmSeal(key, TRANSPORT_LABELS.RESP_NONCE, TRANSPORT_LABELS.RESP_AAD, utf8(JSON.stringify(await answer(request))));
  };
  return { pinned, signSk, respond };
}
