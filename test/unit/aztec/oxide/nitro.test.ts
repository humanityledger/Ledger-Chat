/**
 * Our check of an AWS Nitro attestation (lib/aztec/oxide/nitro.ts), against a real document from an
 * Oxide enclave (test/fixtures/oxide/sample-attestation.json, 28 May 2026), and the ways it must fail.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { sha256 } from '@noble/hashes/sha2';
import { base64ToBytes, bytesToHex, hexToBytes } from '@/lib/aztec/oxide/bytes';
import { decodeCbor } from '@/lib/aztec/oxide/cbor';
import { AWS_NITRO_ROOT_G1_SHA256, NitroError, verifyNitroAttestation } from '@/lib/aztec/oxide/nitro';
import { keysFromHex, pcr0Hash, teeAddress, userDataCommitment } from '@/lib/aztec/oxide/enclave-keys';
import { parseCertificate, validAt } from '@/lib/aztec/oxide/x509';
import { oxidePins } from '@/lib/aztec/oxide/pins';

const fx = JSON.parse(fs.readFileSync('test/fixtures/oxide/sample-attestation.json', 'utf8'));
const doc = base64ToBytes(fx.attestation);
const samplePcr0 = hexToBytes(fx.pcr0);
const keys = keysFromHex(fx.userData);
const today = new Date('2026-12-07T12:00:00Z');

const reason = (f: () => unknown) => {
  try {
    f();
  } catch (e) {
    return e instanceof NitroError ? e.reason : `other: ${(e as Error).message}`;
  }
  return 'passed';
};

describe('a real Oxide attestation', () => {
  it('verifies: AWS root, chain, ES384 signature, PCR0 and the commitment to its keys', () => {
    const r = verifyNitroAttestation(doc, { expectedPcr0: samplePcr0, expectedUserData: userDataCommitment(keys), now: today });
    expect(r.timestamp.getTime()).toBe(fx.timestampMs);
    expect(r.moduleId).toMatch(/^i-[0-9a-f]+-enc[0-9a-f]+$/);
    expect(bytesToHex(r.userData!)).toBe(fx.userDataHex);
    expect(r.leaf.curve).toBe('P-384');
  });
  it('the commitment and address follow Oxide\'s contract (TEERegistrationLib)', () => {
    expect(bytesToHex(userDataCommitment(keys))).toBe(fx.userDataHex);
    expect(teeAddress(keys)).toMatch(/^0x[0-9a-f]{40}$/);
    expect(pcr0Hash(samplePcr0)).toMatch(/^0x[0-9a-f]{64}$/);
  });
  it('is checked against the date it was made: valid in May, though its leaf has long expired', () => {
    const payload = decodeCbor((decodeCbor(doc) as Uint8Array[])[2]) as Map<string, unknown>;
    const leaf = parseCertificate(payload.get('certificate') as Uint8Array);
    expect(validAt(leaf, new Date(fx.timestampMs))).toBe(true);
    expect(validAt(leaf, today)).toBe(false);
  });
  it('pins the real AWS Nitro root', () => {
    const payload = decodeCbor((decodeCbor(doc) as Uint8Array[])[2]) as Map<string, unknown>;
    const root = (payload.get('cabundle') as Uint8Array[])[0];
    expect(bytesToHex(sha256(root))).toBe(AWS_NITRO_ROOT_G1_SHA256);
  });
});

describe('and every way it must be refused', () => {
  const ok = { expectedPcr0: samplePcr0, expectedUserData: userDataCommitment(keys), now: today };
  it('another PCR0: this sample is not the release we pin', () => {
    const release = hexToBytes(oxidePins()!.releasePcr0);
    expect(reason(() => verifyNitroAttestation(doc, { ...ok, expectedPcr0: release }))).toBe('pcr0');
  });
  it('keys it does not commit to', () => {
    const other = { ...keys, encPubKeyX: new Uint8Array(32).fill(7) };
    expect(reason(() => verifyNitroAttestation(doc, { ...ok, expectedUserData: userDataCommitment(other) }))).toBe('user-data');
  });
  it('a root other than the one we pin', () => {
    expect(reason(() => verifyNitroAttestation(doc, { ...ok, trustedRootSha256: '00'.repeat(32) }))).toBe('root');
  });
  it('one changed byte anywhere in the signed payload', () => {
    const outer = decodeCbor(doc) as Uint8Array[];
    const payloadStart = bytesToHex(doc).indexOf(bytesToHex(outer[2]).slice(0, 64)) / 2;
    for (const off of [10, 200, 1000, outer[2].length - 5]) {
      const t = doc.slice();
      t[payloadStart + off] ^= 0x01;
      expect(['signature', 'malformed', 'chain', 'root', 'algorithm']).toContain(reason(() => verifyNitroAttestation(t, ok)));
    }
  });
  it('a changed signature', () => {
    const t = doc.slice();
    t[t.length - 3] ^= 0x01;
    expect(reason(() => verifyNitroAttestation(t, ok))).toBe('signature');
  });
  it('too old, when an age limit is asked for; from the future', () => {
    expect(reason(() => verifyNitroAttestation(doc, { ...ok, maxAgeMs: 3_600_000 }))).toBe('stale');
    expect(reason(() => verifyNitroAttestation(doc, { ...ok, now: new Date(fx.timestampMs - 86_400_000) }))).toBe('future');
  });
  it('not CBOR, not COSE, truncated', () => {
    expect(reason(() => verifyNitroAttestation(new Uint8Array([1, 2, 3]), ok))).toBe('malformed');
    expect(reason(() => verifyNitroAttestation(doc.subarray(0, doc.length - 10), ok))).toBe('malformed');
    expect(reason(() => verifyNitroAttestation(Uint8Array.of(0x80), ok))).toBe('malformed');
  });
});
