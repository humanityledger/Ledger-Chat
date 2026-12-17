/**
 * ML-KEM-768 written from FIPS 203 (lib/crypto/ml-kem/ml-kem-768.ts), 3 Dec 2026. Checked against
 * OpenSSL with fixed vectors (fixtures/ml-kem-768-openssl.json) and, for its arithmetic, against
 * exact results over every input. No external review is sought (ADR 007): outside its tests only the
 * importers listed by the internal release `pq-envelope` may import it.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { releaseEntry } from '@/lib/protocol/internal-release';
import { mlKem768, encapsulateInternal, keygenInternal, compress, decompress, modQ, ML_KEM_768_SIZES } from '@/lib/crypto/ml-kem/ml-kem-768';

const root = path.resolve(__dirname, '../../..');
const FIX = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/ml-kem-768-openssl.json'), 'utf8'));
const hx = (s: string) => Uint8Array.from(Buffer.from(s, 'hex'));
const hex = (b: Uint8Array) => Buffer.from(b).toString('hex');
const sha256 = (b: Uint8Array) => createHash('sha256').update(b).digest('hex');
const Q = 3329;

describe('ML-KEM-768 against OpenSSL', () => {
  it('has the FIPS 203 sizes', () => {
    expect(ML_KEM_768_SIZES).toEqual({ publicKey: 1184, secretKey: 2400, cipherText: 1088, sharedSecret: 32, seed: 64 });
    expect(FIX.vectors.length).toBe(16);
  });
  it('derives the same encapsulation key from the same seed', () => {
    for (const v of FIX.vectors) expect(sha256(mlKem768.keygen(hx(v.seed)).publicKey)).toBe(v.ekSha256);
  });
  it('decapsulates what OpenSSL encapsulated', () => {
    for (const v of FIX.vectors) expect(hex(mlKem768.decapsulate(hx(v.ct), mlKem768.keygen(hx(v.seed)).secretKey))).toBe(v.ss);
  });
  it('gives the same implicit-rejection key as OpenSSL for an altered ciphertext', () => {
    for (const v of FIX.vectors) {
      const bad = hx(v.ct);
      bad[v.flipAt] ^= v.flipXor;
      const k = mlKem768.decapsulate(bad, mlKem768.keygen(hx(v.seed)).secretKey);
      expect(hex(k)).toBe(v.rejectSs);
      expect(hex(k)).not.toBe(v.ss);
    }
  });
  it('encapsulates exactly what OpenSSL decapsulated', () => {
    for (const v of FIX.vectors) {
      const { publicKey } = mlKem768.keygen(hx(v.seed));
      const e = encapsulateInternal(publicKey, hx(v.m));
      expect(sha256(e.cipherText)).toBe(v.oursCtSha256);
      expect(hex(e.sharedSecret)).toBe(v.oursSs);
    }
  });
  it('round-trips with random keys and randomness', () => {
    for (let i = 0; i < 20; i++) {
      const { publicKey, secretKey } = mlKem768.keygen();
      const { cipherText, sharedSecret } = mlKem768.encapsulate(publicKey);
      expect(hex(mlKem768.decapsulate(cipherText, secretKey))).toBe(hex(sharedSecret));
    }
  });
});

describe('ML-KEM-768 input checks (FIPS 203 §7.2, §7.3)', () => {
  const { publicKey, secretKey } = keygenInternal(new Uint8Array(32).fill(1), new Uint8Array(32).fill(2));
  const throws = (f: () => unknown, re: RegExp) => {
    let msg = '';
    try { f(); } catch (e) { msg = String((e as Error).message); }
    expect(msg).toMatch(re);
  };
  it('refuses keys and ciphertexts of the wrong length', () => {
    throws(() => mlKem768.encapsulate(publicKey.subarray(1)), /encapsulation key length/);
    throws(() => mlKem768.decapsulate(new Uint8Array(1087), secretKey), /ciphertext length/);
    throws(() => mlKem768.decapsulate(new Uint8Array(1088), secretKey.subarray(1)), /decapsulation key length/);
    throws(() => mlKem768.keygen(new Uint8Array(63)), /64 bytes/);
  });
  it('refuses an encapsulation key with a coefficient of q or more (modulus check)', () => {
    const bad = Uint8Array.from(publicKey);
    bad[0] = 0xff;
    bad[1] |= 0x0f; // first 12-bit coefficient = 4095
    throws(() => mlKem768.encapsulate(bad), /modulus check/);
  });
  it('refuses a decapsulation key whose embedded hash does not match (hash check)', () => {
    const bad = Uint8Array.from(secretKey);
    bad[768 * 3 + 32] ^= 1;
    throws(() => mlKem768.decapsulate(new Uint8Array(1088), bad), /hash check/);
  });
});

describe('ML-KEM-768 arithmetic, exhaustively', () => {
  it('modQ equals a mod q for every a below 2^25', () => {
    let bad = -1;
    for (let a = 0; a < 2 ** 25; a++) if (modQ(a) !== a % Q) { bad = a; break; }
    expect(bad).toBe(-1);
  });
  it('Compress_d is exact rounding for every x < q and d in 1, 4, 10', () => {
    for (const d of [1, 4, 10]) {
      for (let x = 0; x < Q; x++) {
        // round(2^d x / q) mod 2^d, rounding half up, with integers only.
        const exact = Number(((BigInt(x) * (1n << BigInt(d + 1)) + BigInt(Q)) / BigInt(2 * Q)) % (1n << BigInt(d)));
        if (compress(x, d) !== exact) throw new Error(`compress(${x}, ${d})`);
      }
    }
  });
  it('Decompress_d is exact rounding for every y < 2^d', () => {
    for (const d of [1, 4, 10]) {
      for (let y = 0; y < 1 << d; y++) {
        const exact = Number((BigInt(Q) * BigInt(y) * 2n + (1n << BigInt(d))) / (1n << BigInt(d + 1)));
        if (decompress(y, d) !== exact) throw new Error(`decompress(${y}, ${d})`);
      }
    }
  });
});

describe('ML-KEM-768 importers', () => {
  it('outside its own tests, only the importers of the internal release pq-envelope import it', () => {
    const mainnet = JSON.parse(fs.readFileSync(path.join(root, 'deployments/aztec-mainnet.json'), 'utf8'));
    const allowed = new Set(releaseEntry(mainnet, 'pq-envelope')?.importers ?? []);
    const hits: string[] = [];
    const walk = (dir: string) => {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        if (['node_modules', '.next', '.git'].includes(e.name)) continue;
        const p = path.join(dir, e.name);
        if (e.isDirectory()) walk(p);
        else if (/\.(ts|tsx|js|mjs)$/.test(e.name) && !p.includes(`${path.sep}crypto${path.sep}ml-kem`) && /ml-kem-768['"]/.test(fs.readFileSync(p, 'utf8'))) hits.push(path.relative(root, p));
      }
    };
    ['lib', 'app', 'components', 'hooks', 'relay'].forEach((d) => fs.existsSync(path.join(root, d)) && walk(path.join(root, d)));
    expect(hits.map((h) => h.split(path.sep).join('/')).filter((h) => !allowed.has(h))).toEqual([]);
  });
});
