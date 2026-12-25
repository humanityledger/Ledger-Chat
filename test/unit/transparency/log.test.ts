import { describe, expect, it } from 'vitest';
import { sha256 } from '@noble/hashes/sha2';
import { bytesToHex, concatBytes, hexToBytes, utf8ToBytes } from '@noble/hashes/utils';
import { EMPTY_ROOT, MerkleLog, verifyConsistency, verifyInclusion } from '@/lib/transparency/log';

/** The entries and roots of the RFC 6962 reference tests (certificate-transparency, merkle_tree_test). */
const ENTRIES = ['', '00', '10', '2021', '3031', '40414243', '5051525354555657', '606162636465666768696a6b6c6d6e6f'].map(hexToBytes);
const ROOTS = [
  '6e340b9cffb37a989ca544e6bb780a2c78901d3fb33738768511a30617afa01d', 'fac54203e7cc696cf0dfcb42c92a1d9dbaf70ad9e621f4bd8d98662f00e3c125',
  'aeb6bcfe274b70a14fb067a5e5578264db0fa9b51af5e0ba159158f329e06e77', 'd37ee418976dd95753c1c73862b9398fa2a2cf9b4ff0fdfe8b30cd95209614b7',
  '4e3bbb1f7b478dcfe71fb631631519a3bca12c9aefca1612bfce4c13a86264d4', '76e67dadbcdf1e10e1b74ddc608abd2f98dfb16fbce75277b5232a127f2087ef',
  'ddb89be403809e325750d3d263cd78929c2942b7942a34b77e122c9594a74c8c', '5dc9da79a70659a9ad559cb701ded9a2ab9d823aad2f4960cfe370eff4604328',
];
/** The definition of the RFC, written again and slowly: nothing in common with the code under test. */
const plain = (d: Uint8Array[]): Uint8Array => {
  if (d.length === 1) return sha256(concatBytes(Uint8Array.of(0), d[0]));
  let k = 1;
  while (k * 2 < d.length) k *= 2;
  return sha256(concatBytes(Uint8Array.of(1), plain(d.slice(0, k)), plain(d.slice(k))));
};
const flip = (hex: string) => (hex[0] === '0' ? '1' : '0') + hex.slice(1);

describe('the append-only log of names', () => {
  it('gives the reference roots of RFC 6962 for every size', () => {
    const log = new MerkleLog();
    expect(log.root()).toBe(EMPTY_ROOT);
    ENTRIES.forEach((e, i) => { log.append(e); expect(log.root()).toBe(ROOTS[i]); });
    ROOTS.forEach((r, i) => expect(log.root(i + 1)).toBe(r));
  });

  const N = 130;
  const data = Array.from({ length: N }, (_, i) => utf8ToBytes(`entry ${i}`));
  const log = new MerkleLog();
  data.forEach((d) => log.append(d));

  it('agrees with the plain definition up to 130 entries', () => {
    for (let n = 1; n <= N; n++) expect(log.root(n)).toBe(bytesToHex(plain(data.slice(0, n))));
  });

  it('every entry of every size has a proof, and only that entry', () => {
    for (let n = 1; n <= N; n++) for (let i = 0; i < n; i++) {
      const p = log.inclusion(i, n);
      if (!verifyInclusion(data[i], i, n, p, log.root(n))) throw new Error(`inclusion ${i}/${n}`);
      if (verifyInclusion(data[(i + 1) % N], i, n, p, log.root(n))) throw new Error(`another entry passed at ${i}/${n}`);
      if (n > 1 && verifyInclusion(data[i], (i + 1) % n, n, p, log.root(n))) throw new Error(`another place passed at ${i}/${n}`);
    }
  });

  it('every size starts with every smaller one, and with nothing else', () => {
    for (let n = 1; n <= N; n++) for (let m = 1; m <= n; m++) {
      const p = log.consistency(m, n);
      if (!verifyConsistency(m, log.root(m), n, log.root(n), p)) throw new Error(`consistency ${m}/${n}`);
      if (verifyConsistency(m, flip(log.root(m)), n, log.root(n), p)) throw new Error(`another past passed at ${m}/${n}`);
      if (p.length && verifyConsistency(m, log.root(m), n, log.root(n), [...p.slice(0, -1), flip(p[p.length - 1])])) throw new Error(`a changed proof passed at ${m}/${n}`);
    }
  });

  it('a log that rewrote one entry of the past has no proof to give', () => {
    const forked = new MerkleLog();
    data.forEach((d, i) => forked.append(i === 40 ? utf8ToBytes('somebody else') : d));
    for (const m of [41, 64, 100, 129]) {
      expect(verifyConsistency(m, log.root(m), N, forked.root(), forked.consistency(m))).toBe(false);
      expect(verifyConsistency(m, log.root(m), N, forked.root(), log.consistency(m))).toBe(false);
    }
  });

  it('rejects what is not a proof without throwing', () => {
    const root = log.root();
    for (const bad of [null, undefined, 'x', {}, [1], ['zz'], [root.toUpperCase()], Array(65).fill(root), [...log.inclusion(3), root]]) {
      expect(verifyInclusion(data[3], 3, N, bad, root)).toBe(false);
      expect(verifyConsistency(3, log.root(3), N, root, bad)).toBe(false);
    }
    expect(verifyInclusion(data[3], -1, N, [], root)).toBe(false);
    expect(verifyInclusion(data[3], 1.5, N, [], root)).toBe(false);
    expect(verifyConsistency(N, root, 3, log.root(3), [])).toBe(false);
    expect(() => log.inclusion(N)).toThrow();
    expect(() => log.consistency(3, N + 1)).toThrow();
  });
});
