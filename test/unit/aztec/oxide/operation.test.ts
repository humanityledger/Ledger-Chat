/**
 * What an Oxide enclave signs, rebuilt by us (lib/aztec/oxide/operation.ts). The reference digest is
 * Oxide's own: `TeeSignedData TS ↔ Noir parity` in zkmoney-public d3b7ea0
 * (vendor/oxide/yarn-project/oxide-lib/src/types.test.ts), the same value its Noir contract asserts in
 * oxide_token_contract/src/validation.nr.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { secp256k1 } from '@noble/curves/secp256k1';
import * as constants from '@aztec-labs/constants';
import { bytesToHex } from '@/lib/aztec/oxide/bytes';
import {
  MAX_L2_TO_L1_MSGS_PER_TX, MAX_NOTE_HASHES_PER_TX, MAX_NULLIFIERS_PER_TX, OperationError,
  answerMatches, enclaveSignatureValid, foundationPoseidon2, parseSignAnswer, signedDigest, signedFields,
  type OperationCommitments, type Poseidon2,
} from '@/lib/aztec/oxide/operation';
import { TX_LIFETIME_MS } from '@/lib/aztec/oxide/journal';
import { enclaveDouble, signAnswerJson } from './double';

const addr = (n: number, bytes: number) => `0x${n.toString(16).padStart(bytes * 2, '0')}` as `0x${string}`;
const ref: OperationCommitments = {
  anchorBlockHash: 1n, l2Token: addr(2, 32), l1Portal: addr(3, 20), teeRegistry: addr(7, 20),
  requiredNullifiers: [5n], siloedNoteHashes: [4n], withdrawalMessageHashes: [6n],
};
let hash: Poseidon2;
beforeAll(async () => { hash = await foundationPoseidon2(); }, 60_000);

describe('the signed message', () => {
  it('is the one Oxide and its Noir contract pin', async () => {
    expect(bytesToHex(await signedDigest('note', ref, 4n, hash))).toBe('005e3bf1161b9788b3cbefb5df256aa5d4846903a4469a819e7274c22933f6a7');
  });
  it('uses the protocol limits of the Aztec version we pin', () => {
    expect(MAX_NULLIFIERS_PER_TX).toBe(constants.MAX_NULLIFIERS_PER_TX);
    expect(MAX_NOTE_HASHES_PER_TX).toBe(constants.MAX_NOTE_HASHES_PER_TX);
    expect(MAX_L2_TO_L1_MSGS_PER_TX).toBe(constants.MAX_L2_TO_L1_MSGS_PER_TX);
    expect(TX_LIFETIME_MS).toBeGreaterThan(constants.MAX_TX_LIFETIME * 1000);
    expect(signedFields('note', ref, 4n)).toHaveLength(6 + 65 + 65 + 9);
  });
  it('differs for a withdrawal and for any changed value', async () => {
    const base = bytesToHex(await signedDigest('note', ref, 4n, hash));
    const others = await Promise.all([
      signedDigest('withdrawal', ref, 4n, hash),
      signedDigest('note', ref, 5n, hash),
      signedDigest('note', { ...ref, l1Portal: addr(8, 20) }, 4n, hash),
      signedDigest('note', { ...ref, teeRegistry: addr(8, 20) }, 4n, hash),
      signedDigest('note', { ...ref, requiredNullifiers: [5n, 9n] }, 4n, hash),
      signedDigest('note', { ...ref, siloedNoteHashes: [4n, 9n] }, 4n, hash),
    ]);
    for (const o of others) expect(bytesToHex(o)).not.toBe(base);
  });
  it('refuses repeated values, too many of them and values outside the field', () => {
    expect(() => signedFields('note', { ...ref, requiredNullifiers: [5n, 5n] }, 4n)).toThrow(OperationError);
    expect(() => signedFields('note', { ...ref, withdrawalMessageHashes: Array.from({ length: 9 }, (_, i) => BigInt(i + 1)) }, 4n)).toThrow(/at most 8/);
    expect(() => signedFields('note', { ...ref, anchorBlockHash: 1n << 254n }, 4n)).toThrow(OperationError);
    expect(() => signedFields('note', ref, -1n)).toThrow(OperationError);
  });
});

describe('the answer', () => {
  const c: OperationCommitments = { ...ref, siloedNoteHashes: [4n, 10n], withdrawalMessageHashes: [6n] };

  it('is accepted when its lists are ours and every signature verifies', async () => {
    const d = enclaveDouble();
    expect(await answerMatches(d.pinned.keys, c, parseSignAnswer(await signAnswerJson(d.signSk, c, hash)), hash)).toBe(true);
  });
  it('is refused when one signature is missing, swapped, extra, or by another key', async () => {
    const d = enclaveDouble();
    const good = parseSignAnswer(await signAnswerJson(d.signSk, c, hash));
    const bad = [
      { ...good, signatures: good.signatures.slice(0, 1) },
      { ...good, signatures: [good.signatures[1], good.signatures[0]] },
      { ...good, signatures: [...good.signatures, good.signatures[0]] },
      { ...good, withdrawalSignatures: [] },
      { ...good, withdrawalSignatures: [good.signatures[0]] },
      parseSignAnswer(await signAnswerJson(enclaveDouble().signSk, c, hash)),
    ];
    for (const [i, a] of bad.entries()) expect(await answerMatches(d.pinned.keys, c, a, hash), String(i)).toBe(false);
  });
  it('is refused when the enclave signed another operation, however valid its signatures', async () => {
    const d = enclaveDouble();
    for (const over of [{ siloedNoteHashes: [4n, 11n] }, { requiredNullifiers: [8n] }, { withdrawalMessageHashes: [12n] }]) {
      const a = parseSignAnswer(await signAnswerJson(d.signSk, { ...c, ...over }, hash));
      expect(await answerMatches(d.pinned.keys, c, a, hash)).toBe(false);
      // Even when the lists are rewritten to look like ours.
      const dressed = { ...a, teeNotes: c.siloedNoteHashes, requiredNullifiers: c.requiredNullifiers, withdrawalMessageHashes: c.withdrawalMessageHashes };
      expect(await answerMatches(d.pinned.keys, c, dressed, hash)).toBe(false);
    }
  });
  it('an operation that would need no signature never passes', async () => {
    const empty = { ...c, siloedNoteHashes: [], withdrawalMessageHashes: [] };
    const none = { signatures: [], withdrawalSignatures: [], requiredNullifiers: [5n], teeNotes: [], withdrawalMessageHashes: [] };
    expect(await answerMatches(enclaveDouble().pinned.keys, empty, none, hash)).toBe(false);
  });
  it('is refused when its JSON is not the shape Oxide returns', async () => {
    const good = (await signAnswerJson(enclaveDouble().signSk, c, hash)) as Record<string, any>;
    const bad = [null, [], {}, { ...good, signatures: 'x' }, { ...good, teeNotes: ['4'] }, { ...good, signatures: [{ ...good.signatures[0], rHi: '0x1' + '0'.repeat(32) }] }, { ...good, signatures: [null] }];
    for (const b of bad) expect(() => parseSignAnswer(b)).toThrow(OperationError);
  });
  it('signature checks reject wrong lengths, values out of range and a high s', async () => {
    const d = enclaveDouble();
    const digest = await signedDigest('note', c, 4n, hash);
    const sig = secp256k1.sign(digest, d.signSk, { prehash: false, lowS: true });
    expect(enclaveSignatureValid(d.pinned.keys, digest, sig.toBytes('compact'))).toBe(true);
    const high = new secp256k1.Signature(sig.r, secp256k1.CURVE.n - sig.s).toBytes('compact');
    for (const s of [high, new Uint8Array(10), new Uint8Array(65), new Uint8Array(64), new Uint8Array(64).fill(0xff)]) expect(enclaveSignatureValid(d.pinned.keys, digest, s)).toBe(false);
    expect(enclaveSignatureValid(d.pinned.keys, digest.subarray(1), sig.toBytes('compact'))).toBe(false);
  });
});
