/**
 * ML-KEM-768 (lib/crypto/ml-kem) against NIST's own ACVP vectors for FIPS 203 (4 Dec 2026), in
 * addition to the OpenSSL cross-check (ml-kem-768.test.ts): key generation from (d, z),
 * deterministic encapsulation from m, decapsulation including implicit rejection, and the §7.2 /
 * §7.3 input checks. Passing these is necessary, not sufficient: the implementation still protects
 * no data until an external cryptographic review (lib/security/post-quantum.ts, phase 1).
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { encapsulateInternal, keygenInternal, mlKem768 } from '@/lib/crypto/ml-kem/ml-kem-768';

type V = Record<string, any>;
const A = JSON.parse(fs.readFileSync('test/unit/crypto/fixtures/ml-kem-768-acvp.json', 'utf8')) as { keyGen: V[]; encap: V[]; decap: V[]; ekCheck: V[]; dkCheck: V[] };
const h = (s: string) => Uint8Array.from(Buffer.from(s, 'hex'));
const x = (b: Uint8Array) => Buffer.from(b).toString('hex').toUpperCase();

describe('ML-KEM-768 = NIST ACVP (FIPS 203)', () => {
  it('has the published ML-KEM-768 groups', () => {
    expect([A.keyGen.length, A.encap.length, A.decap.length, A.ekCheck.length, A.dkCheck.length]).toEqual([25, 25, 10, 10, 10]);
  });
  it('key generation (Algorithm 16) from d and z: 25 of 25', () => {
    for (const t of A.keyGen) {
      const { publicKey, secretKey } = keygenInternal(h(t.d), h(t.z));
      expect(x(publicKey), `tc ${t.tcId} ek`).toBe(t.ek.toUpperCase());
      expect(x(secretKey), `tc ${t.tcId} dk`).toBe(t.dk.toUpperCase());
    }
  });
  it('encapsulation (Algorithm 17) from m: 25 of 25', () => {
    for (const t of A.encap) {
      const { cipherText, sharedSecret } = encapsulateInternal(h(t.ek), h(t.m));
      expect(x(cipherText), `tc ${t.tcId} c`).toBe(t.c.toUpperCase());
      expect(x(sharedSecret), `tc ${t.tcId} k`).toBe(t.k.toUpperCase());
    }
  });
  it('decapsulation, valid and modified ciphertexts (implicit rejection): 10 of 10', () => {
    for (const t of A.decap) expect(x(mlKem768.decapsulate(h(t.c), h(t.dk))), `tc ${t.tcId} ${t.reason}`).toBe(t.k.toUpperCase());
  });
  it('encapsulation key check (§7.2): accepts exactly the valid keys', () => {
    for (const t of A.ekCheck) {
      let ok = true;
      try { encapsulateInternal(h(t.ek), new Uint8Array(32)); } catch { ok = false; }
      expect(ok, `tc ${t.tcId} ${t.reason}`).toBe(t.testPassed);
    }
  });
  it('decapsulation key check (§7.3): accepts exactly the valid keys', () => {
    for (const t of A.dkCheck) {
      let ok = true;
      try { mlKem768.decapsulate(new Uint8Array(mlKem768.sizes.cipherText), h(t.dk)); } catch { ok = false; }
      expect(ok, `tc ${t.tcId} ${t.reason}`).toBe(t.testPassed);
    }
  });
});
