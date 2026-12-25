/**
 * ML-DSA-65 (lib/crypto/mldsa65.ts, @noble/post-quantum) against NIST's own ACVP vectors for FIPS 204 (24 Dec 2026): key
 * generation from the seed, and signatures with a context, valid and altered. The comparison with OpenSSL runs every
 * week on Node 24 (scripts/security/pq-reverify.mjs). Passing them is necessary, not a review of the library.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { ml_dsa65 } from '@noble/post-quantum/ml-dsa.js';
import { MLDSA65, mldsaKeyPair, mldsaSign, mldsaVerify } from '@/lib/crypto/mldsa65';

const A = JSON.parse(fs.readFileSync('test/unit/crypto/fixtures/ml-dsa-65-acvp.json', 'utf8')) as { keyGen: { tcId: number; seed: string; pkSha256: string; skSha256: string }[]; sigVer: { tcId: number; testPassed: boolean; reason: string; pk: string; message: string; context: string; signature: string }[] };
const h = (s: string) => Uint8Array.from(Buffer.from(s, 'hex'));
const sha = (b: Uint8Array) => createHash('sha256').update(b).digest('hex');

describe('ML-DSA-65 = NIST ACVP (FIPS 204)', () => {
  it('key generation from the seed: 25 of 25', async () => {
    expect(A.keyGen).toHaveLength(25);
    for (const t of A.keyGen) {
      const k = await mldsaKeyPair(h(t.seed));
      expect([sha(k.publicKey), sha(k.secretKey)], `tc ${t.tcId}`).toEqual([t.pkSha256, t.skSha256]);
    }
  });
  it('signatures with a context: accepts the valid ones and refuses every altered one', () => {
    expect([A.sigVer.length, A.sigVer.some((t) => t.testPassed), A.sigVer.some((t) => !t.testPassed)]).toEqual([15, true, true]);
    for (const t of A.sigVer) {
      let ok = false;
      try { ok = ml_dsa65.verify(h(t.signature), h(t.message), h(t.pk), { context: h(t.context) }); } catch { ok = false; }
      expect(ok, `tc ${t.tcId}: ${t.reason}`).toBe(t.testPassed);
    }
  });
  it('our wrapper: sizes, context, and an answer instead of an error for anything malformed', async () => {
    const k = await mldsaKeyPair(h(A.keyGen[0].seed)), s = await mldsaSign(k.secretKey, 'hello', 'a');
    expect([k.publicKey.length, s.length]).toEqual([MLDSA65.publicKey, MLDSA65.signature]);
    expect(await mldsaVerify(k.publicKey, 'hello', s, 'a')).toBe(true);
    expect(await mldsaVerify(k.publicKey, 'hello', s, 'b')).toBe(false);
    expect(await mldsaVerify(k.publicKey, 'hellp', s, 'a')).toBe(false);
    expect(await mldsaVerify(k.publicKey.slice(1), 'hello', s, 'a')).toBe(false);
    expect(await mldsaVerify(k.publicKey, 'hello', s.slice(1), 'a')).toBe(false);
    expect(await mldsaVerify(new Uint8Array(MLDSA65.publicKey).fill(255), 'hello', new Uint8Array(MLDSA65.signature).fill(255), 'a')).toBe(false);
    await expect(mldsaKeyPair(new Uint8Array(31))).rejects.toThrow('32 bytes');
  });
});
