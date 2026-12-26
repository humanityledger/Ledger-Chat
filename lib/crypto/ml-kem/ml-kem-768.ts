/**
 * lib/crypto/ml-kem/ml-kem-768.ts: ML-KEM-768, written from NIST FIPS 203 (13 August 2024)
 * (3 Dec 2026).
 *
 * STATUS: in use since 24 December 2026, and not externally reviewed. Through X-Wing
 * (lib/crypto/pq-envelope/runtime.ts, its only importer) it takes part in the two moments when a secret
 * of an account leaves its device: adding a device and linking a computer (lib/crypto/hybrid-seal.ts).
 * It is never alone there: X25519 and P-256 must fail as well. Why ours and not a published one:
 * docs/ADR/010-una-sola-ml-kem.md. Compared with that one in test/unit/crypto/second-opinion.test.ts.
 * It is checked against OpenSSL 4.0's ML-KEM-768 (pyca/cryptography 50) with fixed vectors
 * (test/unit/crypto/ml-kem-768.test.ts): the same keys from the same seed, Ledger Chat decapsulating
 * what OpenSSL encapsulated, OpenSSL decapsulating what Ledger Chat encapsulated, and the same
 * implicit-rejection key for altered ciphertexts.
 *
 * Section and algorithm numbers below are those of FIPS 203. Parameter set ML-KEM-768:
 * k = 3, eta1 = eta2 = 2, du = 10, dv = 4. Sizes: encapsulation key 1184 bytes, decapsulation
 * key 2400 bytes, ciphertext 1088 bytes, shared secret 32 bytes.
 *
 * Side channels, as far as JavaScript allows (no engine promises constant time):
 *  - no secret value chooses a branch, a loop bound or an array index;
 *  - Compress (the KyberSlash case) uses a multiplication and a power-of-two scaling, never a
 *    division by q, and is checked exhaustively against exact rounding;
 *  - decapsulation compares the re-encrypted ciphertext with an OR of XORs and chooses the key
 *    with a mask, never with an early return;
 *  - secret intermediates are overwritten with zeros when they are no longer needed.
 * Hashing: SHA3-256, SHA3-512, SHAKE128 and SHAKE256 from @noble/hashes, already a dependency.
 */
import { sha3_256, sha3_512, shake128, shake256 } from '@noble/hashes/sha3';

const N = 256;
const Q = 3329;
const K = 3;
const ETA1 = 2;
const ETA2 = 2;
const DU = 10;
const DV = 4;

export const ML_KEM_768_SIZES = {
  publicKey: 384 * K + 32, // 1184
  secretKey: 768 * K + 96, // 2400
  cipherText: 32 * (DU * K + DV), // 1088
  sharedSecret: 32,
  seed: 64,
} as const;

type Poly = Int32Array;
const poly = (): Poly => new Int32Array(N);

/* ------------------------------------------------------------ §4.3 the NTT */

/** BitRev7(i): the 7-bit reversal of i. */
const bitRev7 = (i: number) => {
  let r = 0;
  for (let b = 0; b < 7; b++) r |= ((i >> b) & 1) << (6 - b);
  return r;
};
const powMod = (base: number, exp: number) => {
  let r = 1;
  let b = base % Q;
  let e = exp;
  while (e > 0) {
    if (e & 1) r = (r * b) % Q;
    b = (b * b) % Q;
    e >>= 1;
  }
  return r;
};
/** zeta^BitRev7(i) mod q, zeta = 17 (Algorithms 9 and 10). Public constants. */
const ZETAS = Int32Array.from({ length: 128 }, (_, i) => powMod(17, bitRev7(i)));
/** zeta^(2 BitRev7(i) + 1) mod q (Algorithm 11). Public constants. */
const GAMMAS = Int32Array.from({ length: 128 }, (_, i) => powMod(17, 2 * bitRev7(i) + 1));
/** 128^-1 mod q (Algorithm 10, last step). */
const N_INV = 3303;

// a mod q for 0 <= a < 2^25 without a division instruction (integer division can take a time that
// depends on its operands): floor(a / q) = floor(a * MQ / 2^38), MQ = ceil(2^38 / q), exact because
// a * (MQ q - 2^38) < 2^38 for every a < 2^38 / q. a * MQ < 2^53, so the product is an exact
// double, and the scaling by 2^-38 is exact. Checked against `%` over the whole range in the tests.
const S38 = 2 ** 38;
const MQ = Math.ceil(S38 / Q);
/** a mod q, 0 <= a < 2^25. Exported for the tests only. */
export const modQ = (a: number) => a - Q * Math.floor((a * MQ) / S38);

/** Algorithm 9: NTT, in place. Coefficients stay in [0, q). */
function ntt(f: Poly): Poly {
  let i = 1;
  for (let len = 128; len >= 2; len >>= 1) {
    for (let start = 0; start < N; start += 2 * len) {
      const zeta = ZETAS[i++];
      for (let j = start; j < start + len; j++) {
        const t = modQ(zeta * f[j + len]);
        f[j + len] = modQ(f[j] - t + Q);
        f[j] = modQ(f[j] + t);
      }
    }
  }
  return f;
}

/** Algorithm 10: inverse NTT, in place. */
function nttInverse(f: Poly): Poly {
  let i = 127;
  for (let len = 2; len <= 128; len <<= 1) {
    for (let start = 0; start < N; start += 2 * len) {
      const zeta = ZETAS[i--];
      for (let j = start; j < start + len; j++) {
        const t = f[j];
        f[j] = modQ(t + f[j + len]);
        f[j + len] = modQ(zeta * modQ(f[j + len] - t + Q));
      }
    }
  }
  for (let j = 0; j < N; j++) f[j] = modQ(f[j] * N_INV);
  return f;
}

/** Algorithms 11 and 12: product of two polynomials in the NTT domain, added into `acc`. */
function multiplyNttsInto(acc: Poly, f: Poly, g: Poly): void {
  for (let i = 0; i < 128; i++) {
    const a0 = f[2 * i], a1 = f[2 * i + 1], b0 = g[2 * i], b1 = g[2 * i + 1];
    // Every operand of modQ stays below 2 q^2 < 2^25.
    const c0 = modQ(a0 * b0 + modQ(a1 * b1) * GAMMAS[i]);
    const c1 = modQ(a0 * b1 + a1 * b0);
    acc[2 * i] = modQ(acc[2 * i] + c0);
    acc[2 * i + 1] = modQ(acc[2 * i + 1] + c1);
  }
}

const addInto = (a: Poly, b: Poly) => {
  for (let j = 0; j < N; j++) a[j] = modQ(a[j] + b[j]);
};

/* --------------------------------------------- §4.2.1 compression, encoding */

// round(2^d x / q) = floor((2^(d+1) x + q) / 2q). The division by 2q is a multiplication by
// M = ceil(2^36 / 2q) and an exact scaling by 2^-36: exact for every numerator below 2^23, which
// covers d = 1, 4 and 10, the only ones ML-KEM-768 compresses with (checked for every x, in the tests).
const TWO_Q = 2 * Q;
const SHIFT = 2 ** 36;
const M_2Q = Math.ceil(SHIFT / TWO_Q);
const div2q = (a: number) => Math.floor((a * M_2Q) / SHIFT);

/** Compress_d (§4.2.1). Exported for the exhaustive rounding test only. */
export const compress = (x: number, d: number) => div2q(x * (1 << (d + 1)) + Q) & ((1 << d) - 1);
/** Decompress_d (§4.2.1): round(q y / 2^d), by a shift. */
export const decompress = (y: number, d: number) => (Q * y + (1 << (d - 1))) >> d;

/** Algorithm 5: ByteEncode_d of one polynomial, written at `out[offset]`. */
function byteEncode(f: Poly, d: number, out: Uint8Array, offset: number): void {
  let acc = 0;
  let bits = 0;
  let o = offset;
  for (let i = 0; i < N; i++) {
    acc |= f[i] << bits;
    bits += d;
    while (bits >= 8) {
      out[o++] = acc & 0xff;
      acc >>>= 8;
      bits -= 8;
    }
  }
}

/** Algorithm 6: ByteDecode_d of one polynomial read at `bytes[offset]`. Values are < 2^d. */
function byteDecode(bytes: Uint8Array, offset: number, d: number): Poly {
  const f = poly();
  const mask = (1 << d) - 1;
  let acc = 0;
  let bits = 0;
  let o = offset;
  for (let i = 0; i < N; i++) {
    while (bits < d) {
      acc |= bytes[o++] << bits;
      bits += 8;
    }
    f[i] = acc & mask;
    acc >>>= d;
    bits -= d;
  }
  return f;
}

/* ------------------------------------------------------------- §4.2.2 sampling */

/** Algorithm 7: SampleNTT from SHAKE128(rho || j || i). Rejection on public data only. */
function sampleNtt(rho: Uint8Array, j: number, i: number): Poly {
  const seed = new Uint8Array(34);
  seed.set(rho, 0);
  seed[32] = j;
  seed[33] = i;
  const xof = shake128.create({}).update(seed);
  const a = poly();
  let n = 0;
  while (n < N) {
    const c = xof.xof(168); // one SHAKE128 block
    for (let p = 0; p + 2 < c.length && n < N; p += 3) {
      const d1 = c[p] + 256 * (c[p + 1] & 15);
      const d2 = (c[p + 1] >> 4) + 16 * c[p + 2];
      if (d1 < Q) a[n++] = d1;
      if (d2 < Q && n < N) a[n++] = d2;
    }
  }
  return a;
}

/** Algorithm 8: SamplePolyCBD_eta from 64*eta bytes. No branch on the secret bits. */
function samplePolyCbd(b: Uint8Array, eta: number): Poly {
  const f = poly();
  for (let i = 0; i < N; i++) {
    let x = 0;
    let y = 0;
    for (let j = 0; j < eta; j++) {
      const bx = 2 * i * eta + j;
      const by = 2 * i * eta + eta + j;
      x += (b[bx >> 3] >> (bx & 7)) & 1;
      y += (b[by >> 3] >> (by & 7)) & 1;
    }
    f[i] = modQ(x - y + Q);
  }
  return f;
}

/* -------------------------------------------------------------- §4.1 hashes */

const prf = (eta: number, s: Uint8Array, b: number) => shake256(concat(s, Uint8Array.of(b)), { dkLen: 64 * eta });
const G = (c: Uint8Array) => {
  const out = sha3_512(c);
  return [out.subarray(0, 32), out.subarray(32, 64)] as const;
};
const H = (s: Uint8Array) => sha3_256(s);
const J = (s: Uint8Array) => shake256(s, { dkLen: 32 });

function concat(...parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

const wipe = (...xs: (Uint8Array | Int32Array)[]) => xs.forEach((x) => x.fill(0));

/** Â from rho: Â[i][j] = SampleNTT(rho || j || i). */
function matrixA(rho: Uint8Array): Poly[][] {
  return Array.from({ length: K }, (_, i) => Array.from({ length: K }, (_, j) => sampleNtt(rho, j, i)));
}

/* ------------------------------------------------------------------- §5 K-PKE */

/** Algorithm 13: K-PKE.KeyGen. */
function kpkeKeyGen(d: Uint8Array): { ek: Uint8Array; dk: Uint8Array } {
  const [rho, sigma] = G(concat(d, Uint8Array.of(K)));
  const A = matrixA(rho);
  let nonce = 0;
  const s = Array.from({ length: K }, () => ntt(samplePolyCbd(prf(ETA1, sigma, nonce++), ETA1)));
  const e = Array.from({ length: K }, () => ntt(samplePolyCbd(prf(ETA1, sigma, nonce++), ETA1)));
  const ek = new Uint8Array(384 * K + 32);
  const dk = new Uint8Array(384 * K);
  for (let i = 0; i < K; i++) {
    const t = poly();
    for (let j = 0; j < K; j++) multiplyNttsInto(t, A[i][j], s[j]);
    addInto(t, e[i]);
    byteEncode(t, 12, ek, 384 * i);
    byteEncode(s[i], 12, dk, 384 * i);
  }
  ek.set(rho, 384 * K);
  wipe(sigma, ...s, ...e);
  return { ek, dk };
}

/** Algorithm 14: K-PKE.Encrypt. */
function kpkeEncrypt(ek: Uint8Array, m: Uint8Array, r: Uint8Array): Uint8Array {
  const t = Array.from({ length: K }, (_, i) => byteDecode(ek, 384 * i, 12));
  const rho = ek.subarray(384 * K, 384 * K + 32);
  const A = matrixA(rho);
  let nonce = 0;
  const y = Array.from({ length: K }, () => ntt(samplePolyCbd(prf(ETA1, r, nonce++), ETA1)));
  const e1 = Array.from({ length: K }, () => samplePolyCbd(prf(ETA2, r, nonce++), ETA2));
  const e2 = samplePolyCbd(prf(ETA2, r, nonce++), ETA2);
  const c = new Uint8Array(ML_KEM_768_SIZES.cipherText);
  for (let i = 0; i < K; i++) {
    const u = poly();
    for (let j = 0; j < K; j++) multiplyNttsInto(u, A[j][i], y[j]); // Â transposed
    nttInverse(u);
    addInto(u, e1[i]);
    for (let n = 0; n < N; n++) u[n] = compress(u[n], DU);
    byteEncode(u, DU, c, 32 * DU * i);
    wipe(u);
  }
  const v = poly();
  for (let j = 0; j < K; j++) multiplyNttsInto(v, t[j], y[j]);
  nttInverse(v);
  addInto(v, e2);
  const mu = byteDecode(m, 0, 1);
  for (let n = 0; n < N; n++) mu[n] = decompress(mu[n], 1);
  addInto(v, mu);
  for (let n = 0; n < N; n++) v[n] = compress(v[n], DV);
  byteEncode(v, DV, c, 32 * DU * K);
  wipe(v, mu, e2, ...y, ...e1);
  return c;
}

/** Algorithm 15: K-PKE.Decrypt. */
function kpkeDecrypt(dk: Uint8Array, c: Uint8Array): Uint8Array {
  const w = poly();
  for (let i = 0; i < K; i++) {
    const u = byteDecode(c, 32 * DU * i, DU);
    for (let n = 0; n < N; n++) u[n] = decompress(u[n], DU);
    const s = byteDecode(dk, 384 * i, 12);
    multiplyNttsInto(w, s, ntt(u));
    wipe(s, u);
  }
  nttInverse(w);
  const v = byteDecode(c, 32 * DU * K, DV);
  for (let n = 0; n < N; n++) w[n] = compress(modQ(decompress(v[n], DV) - w[n] + Q), 1);
  const m = new Uint8Array(32);
  byteEncode(w, 1, m, 0);
  wipe(w);
  return m;
}

/* --------------------------------------------------------- §6 and §7 ML-KEM */

/** Algorithm 16: ML-KEM.KeyGen_internal(d, z). Deterministic, for tests and seeded keys. */
export function keygenInternal(d: Uint8Array, z: Uint8Array): { publicKey: Uint8Array; secretKey: Uint8Array } {
  if (d.length !== 32 || z.length !== 32) throw new Error('ML-KEM: d and z must be 32 bytes.');
  const { ek, dk } = kpkeKeyGen(d);
  const secretKey = concat(dk, ek, H(ek), z);
  wipe(dk);
  return { publicKey: ek, secretKey };
}

/** Algorithm 17: ML-KEM.Encaps_internal(ek, m). Deterministic, for tests only. */
export function encapsulateInternal(publicKey: Uint8Array, m: Uint8Array): { cipherText: Uint8Array; sharedSecret: Uint8Array } {
  if (m.length !== 32) throw new Error('ML-KEM: m must be 32 bytes.');
  checkPublicKey(publicKey);
  const [k, r] = G(concat(m, H(publicKey)));
  const cipherText = kpkeEncrypt(publicKey, m, r);
  const sharedSecret = Uint8Array.from(k);
  wipe(r, k);
  return { cipherText, sharedSecret };
}

/** §7.2 input checking: length, and every coefficient of t below q (the modulus check). */
function checkPublicKey(ek: Uint8Array): void {
  if (!(ek instanceof Uint8Array) || ek.length !== ML_KEM_768_SIZES.publicKey) throw new Error('ML-KEM: invalid encapsulation key length.');
  for (let i = 0; i < K; i++) {
    const t = byteDecode(ek, 384 * i, 12);
    for (let n = 0; n < N; n++) if (t[n] >= Q) throw new Error('ML-KEM: invalid encapsulation key (modulus check).');
  }
}

/** §7.3 input checking: lengths, and the hash of ek inside dk. */
function checkSecretKey(dk: Uint8Array): void {
  if (!(dk instanceof Uint8Array) || dk.length !== ML_KEM_768_SIZES.secretKey) throw new Error('ML-KEM: invalid decapsulation key length.');
  const ek = dk.subarray(384 * K, 768 * K + 32);
  const h = dk.subarray(768 * K + 32, 768 * K + 64);
  if (!bytesEqualCt(H(ek), h)) throw new Error('ML-KEM: invalid decapsulation key (hash check).');
}

/** OR of XORs: 0 when equal. No early exit. */
function diffCt(a: Uint8Array, b: Uint8Array): number {
  let d = a.length ^ b.length;
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) d |= a[i] ^ b[i];
  return d;
}
const bytesEqualCt = (a: Uint8Array, b: Uint8Array) => diffCt(a, b) === 0;

/** Algorithm 18: ML-KEM.Decaps_internal, with implicit rejection chosen by a mask. */
function decapsulateInternal(c: Uint8Array, dk: Uint8Array): Uint8Array {
  const dkPke = dk.subarray(0, 384 * K);
  const ek = dk.subarray(384 * K, 768 * K + 32);
  const h = dk.subarray(768 * K + 32, 768 * K + 64);
  const z = dk.subarray(768 * K + 64, 768 * K + 96);
  const m = kpkeDecrypt(dkPke, c);
  const [k, r] = G(concat(m, h));
  const kBar = J(concat(z, c));
  const cPrime = kpkeEncrypt(ek, m, r);
  // diff is 0..255 (a length difference cannot occur: both are 1088 bytes). keep = 0xff when equal.
  const diff = diffCt(c, cPrime) & 0xff;
  const keep = ((diff - 1) >> 8) & 0xff;
  const out = new Uint8Array(32);
  for (let i = 0; i < 32; i++) out[i] = (k[i] & keep) | (kBar[i] & ~keep & 0xff);
  wipe(m, k, r, kBar);
  return out;
}

const random = (n: number) => {
  const b = new Uint8Array(n);
  globalThis.crypto.getRandomValues(b);
  return b;
};

/**
 * ML-KEM-768 (FIPS 203). Not externally reviewed: see the status at the top of this file before
 * using it for anything.
 */
export const mlKem768 = {
  sizes: ML_KEM_768_SIZES,
  /** Algorithm 19: a key pair, from 64 random bytes or from a given seed d || z. */
  keygen(seed?: Uint8Array): { publicKey: Uint8Array; secretKey: Uint8Array } {
    const s = seed ?? random(64);
    if (s.length !== 64) throw new Error('ML-KEM: the seed must be 64 bytes (d || z).');
    const out = keygenInternal(s.subarray(0, 32), s.subarray(32, 64));
    if (!seed) wipe(s);
    return out;
  },
  /** Algorithm 20: a ciphertext and a 32-byte shared secret for `publicKey`. */
  encapsulate(publicKey: Uint8Array): { cipherText: Uint8Array; sharedSecret: Uint8Array } {
    const m = random(32);
    const out = encapsulateInternal(publicKey, m);
    wipe(m);
    return out;
  },
  /** Algorithm 21: the shared secret; an altered ciphertext yields an unrelated key, never an error. */
  decapsulate(cipherText: Uint8Array, secretKey: Uint8Array): Uint8Array {
    if (!(cipherText instanceof Uint8Array) || cipherText.length !== ML_KEM_768_SIZES.cipherText) throw new Error('ML-KEM: invalid ciphertext length.');
    checkSecretKey(secretKey);
    return decapsulateInternal(cipherText, secretKey);
  },
};
