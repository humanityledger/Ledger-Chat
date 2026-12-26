/**
 * Our ML-KEM-768 and X-Wing (lib/crypto/ml-kem, lib/crypto/pq-envelope/xwing.ts) against a third implementation, written by other
 * people: @noble/post-quantum (26 Dec 2026, docs/ADR/010). The vectors of NIST and OpenSSL are fixed; here the keys are new every
 * time, and so are the mistakes. The three run together in scripts/security/pq-reverify.mjs, every week and with more keys.
 */
import { describe, expect, it } from 'vitest';
import { randomBytes } from 'node:crypto';
import { ml_kem768 } from '@noble/post-quantum/ml-kem.js';
import { ml_kem768_x25519 as theirXWing } from '@noble/post-quantum/hybrid.js';
import { encapsulateInternal, keygenInternal, mlKem768 } from '@/lib/crypto/ml-kem/ml-kem-768';
import { getXWing } from '@/lib/crypto/pq-envelope/runtime';

const some = (n: number) => new Uint8Array(randomBytes(n));
const hex = (b: Uint8Array) => Buffer.from(b).toString('hex');
/** One bit, anywhere. */
const altered = (b: Uint8Array) => { const c = Uint8Array.from(b); c[randomBytes(4).readUInt32BE() % c.length] ^= 1 << (randomBytes(1)[0] % 8); return c; };
const outcome = (f: () => Uint8Array) => { try { return hex(f()); } catch { return 'refused'; } };
/** The points of X25519 whose product is zero for every secret (RFC 7748 §6.1). */
const LOW_ORDER = ['00'.repeat(32), '01' + '00'.repeat(31), 'e0eb7a7c3b41b8ae1656e3faf19fc46ada098deb9c32b1fd866205165f49b800', '5f9c95bca3508c24b1d0b1559c83ef5b04445cc4581c8e86d8224eddd09f1157', 'ecffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff7f']
  .map((h) => new Uint8Array(Buffer.from(h, 'hex')));

describe('ML-KEM-768, two implementations', () => {
  it('the same keys, the same ciphertexts and the same secrets, also for an altered ciphertext', { timeout: 60_000 }, () => {
    for (let i = 0; i < 150; i++) {
      const seed = some(64), m = some(32);
      const a = keygenInternal(seed.subarray(0, 32), seed.subarray(32)), b = ml_kem768.keygen(seed);
      expect(hex(a.publicKey)).toBe(hex(b.publicKey));
      expect(hex(a.secretKey)).toBe(hex(b.secretKey));
      const ea = encapsulateInternal(a.publicKey, m), eb = ml_kem768.encapsulate(b.publicKey, m);
      expect(hex(ea.cipherText)).toBe(hex(eb.cipherText));
      expect(hex(ea.sharedSecret)).toBe(hex(eb.sharedSecret));
      const wrong = altered(ea.cipherText);
      expect(hex(mlKem768.decapsulate(ea.cipherText, a.secretKey))).toBe(hex(eb.sharedSecret));
      const rejected = hex(mlKem768.decapsulate(wrong, a.secretKey));
      expect(rejected).toBe(hex(ml_kem768.decapsulate(wrong, b.secretKey)));
      expect(rejected).not.toBe(hex(ea.sharedSecret));
    }
  });
  it('refuse the same keys', () => {
    let refused = 0;
    for (let i = 0; i < 60; i++) {
      const { publicKey, secretKey } = keygenInternal(some(32), some(32)), m = some(32);
      // Three bytes of the key hold two numbers below q: set to ones, they are not.
      const bad = Uint8Array.from(publicKey), at = 3 * (randomBytes(2).readUInt16BE() % 384);
      bad.fill(0xff, at, at + 3);
      for (const pk of [bad, altered(publicKey)]) {
        const ours = outcome(() => encapsulateInternal(pk, m).cipherText);
        expect(ours).toBe(outcome(() => ml_kem768.encapsulate(pk, m).cipherText));
        if (ours === 'refused') refused++;
      }
      const sk = altered(secretKey), c = some(1088);
      expect(outcome(() => mlKem768.decapsulate(c, sk))).toBe(outcome(() => ml_kem768.decapsulate(c, sk)));
    }
    expect(refused).toBeGreaterThanOrEqual(60);
  });
});

describe('X-Wing, two implementations', () => {
  const ours = getXWing();
  it('the same keys, ciphertexts and secrets, with any bit altered', { timeout: 60_000 }, () => {
    for (let i = 0; i < 40; i++) {
      const seed = some(32), eseed = some(64);
      const a = ours.keygen(seed), b = theirXWing.keygen(seed);
      expect(hex(a.publicKey)).toBe(hex(b.publicKey));
      const ea = ours.encapsulate(a.publicKey, eseed), eb = theirXWing.encapsulate(b.publicKey, eseed);
      expect(hex(ea.cipherText)).toBe(hex(eb.cipherText));
      expect(hex(ea.sharedSecret)).toBe(hex(eb.sharedSecret));
      const wrong = altered(ea.cipherText);
      expect(outcome(() => ours.decapsulate(wrong, a.secretKey))).toBe(outcome(() => theirXWing.decapsulate(wrong, b.secretKey)));
      expect(outcome(() => ours.decapsulate(wrong, a.secretKey))).not.toBe(hex(ea.sharedSecret));
    }
  });
  it('a point of low order, which would leave ML-KEM alone, is refused on both sides', () => {
    const { publicKey, secretKey } = ours.keygen();
    const { cipherText } = ours.encapsulate(publicKey);
    for (const point of LOW_ORDER) {
      const pk = Uint8Array.from(publicKey), ct = Uint8Array.from(cipherText);
      pk.set(point, 1184); ct.set(point, 1088);
      expect(outcome(() => ours.encapsulate(pk).cipherText), hex(point)).toBe('refused');
      expect(outcome(() => ours.decapsulate(ct, secretKey)), hex(point)).toBe('refused');
    }
  });
});
