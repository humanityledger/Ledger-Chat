/**
 * lib/transparency/log.ts: an append-only Merkle log, exactly the tree of RFC 9162 §2.1 (Certificate
 * Transparency), with its two proofs:
 *
 *   inclusion    this entry is in the log of size n
 *   consistency  the log of size n starts with the whole log of size m: nothing was removed or rewritten
 *
 * Pure: used by the server to make proofs and by the browser to check them. Checked against the reference
 * roots of the RFC 6962 test suite and, for every size up to 130, against a plain recursive definition
 * (test/unit/transparency/log.test.ts).
 */
import { sha256 } from '@noble/hashes/sha2';
import { bytesToHex, concatBytes, hexToBytes } from '@noble/hashes/utils';

const LEAF = Uint8Array.of(0);
const NODE = Uint8Array.of(1);
const HEX64 = /^[0-9a-f]{64}$/;
/** More than any log of 2^53 entries needs: a longer proof is not a proof. */
const MAX_PROOF = 64;

export const leafHash = (data: Uint8Array): Uint8Array => sha256(concatBytes(LEAF, data));
const nodeHash = (l: Uint8Array, r: Uint8Array): Uint8Array => sha256(concatBytes(NODE, l, r));
export const EMPTY_ROOT = bytesToHex(sha256(new Uint8Array(0)));

/** The largest power of two smaller than n (n > 1). Not a shift: sizes may pass 2^31. */
const split = (n: number): number => { let k = 1; while (k * 2 < n) k *= 2; return k; };
const isSize = (n: unknown): n is number => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0;

export class MerkleLog {
  /** levels[h][i]: the hash of the complete subtree over the leaves [i·2^h, (i+1)·2^h). */
  private readonly levels: Uint8Array[][] = [[]];

  get size(): number { return this.levels[0].length; }

  append(leaf: Uint8Array): number {
    this.levels[0].push(leafHash(leaf));
    for (let h = 0; this.levels[h].length % 2 === 0; h++) {
      const row = this.levels[h];
      (this.levels[h + 1] ??= []).push(nodeHash(row[row.length - 2], row[row.length - 1]));
    }
    return this.size - 1;
  }

  /** MTH(D[start:end]). A complete, aligned subtree is read; the rest is at most one path. */
  private range(start: number, end: number): Uint8Array {
    const n = end - start;
    const h = Math.log2(n);
    if (Number.isInteger(h) && start % n === 0) return this.levels[h][start / n];
    const k = split(n);
    return nodeHash(this.range(start, start + k), this.range(start + k, end));
  }

  root(size = this.size): string {
    if (!isSize(size) || size > this.size) throw new RangeError('No such size.');
    return size === 0 ? EMPTY_ROOT : bytesToHex(this.range(0, size));
  }

  inclusion(index: number, size = this.size): string[] {
    if (!isSize(index) || !isSize(size) || index >= size || size > this.size) throw new RangeError('No such entry.');
    const path = (m: number, start: number, end: number): Uint8Array[] => {
      if (end - start === 1) return [];
      const k = split(end - start);
      return m < k
        ? [...path(m, start, start + k), this.range(start + k, end)]
        : [...path(m - k, start + k, end), this.range(start, start + k)];
    };
    return path(index, 0, size).map(bytesToHex);
  }

  consistency(from: number, to = this.size): string[] {
    if (!isSize(from) || !isSize(to) || from > to || to > this.size) throw new RangeError('No such size.');
    if (from === 0 || from === to) return [];
    const sub = (m: number, start: number, end: number, whole: boolean): Uint8Array[] => {
      if (m === end - start) return whole ? [] : [this.range(start, end)];
      const k = split(end - start);
      return m <= k
        ? [...sub(m, start, start + k, whole), this.range(start + k, end)]
        : [...sub(m - k, start + k, end, false), this.range(start, start + k)];
    };
    return sub(from, 0, to, true).map(bytesToHex);
  }
}

const readProof = (proof: unknown): Uint8Array[] | null =>
  Array.isArray(proof) && proof.length <= MAX_PROOF && proof.every((p) => typeof p === 'string' && HEX64.test(p)) ? proof.map(hexToBytes) : null;

/** RFC 9162 §2.1.3.2. Never throws: anything that is not a valid proof is false. */
export function verifyInclusion(leaf: Uint8Array, index: number, size: number, proof: unknown, root: string): boolean {
  const path = readProof(proof);
  if (!path || !isSize(index) || !isSize(size) || index >= size || !HEX64.test(root)) return false;
  let fn = index;
  let sn = size - 1;
  let r = leafHash(leaf);
  for (const p of path) {
    if (sn === 0) return false;
    if (fn % 2 === 1 || fn === sn) {
      r = nodeHash(p, r);
      while (fn % 2 === 0 && fn !== 0) { fn = Math.floor(fn / 2); sn = Math.floor(sn / 2); }
    } else {
      r = nodeHash(r, p);
    }
    fn = Math.floor(fn / 2);
    sn = Math.floor(sn / 2);
  }
  return sn === 0 && bytesToHex(r) === root;
}

/** RFC 9162 §2.1.4.2: the log (size, root) starts with the whole log (from, fromRoot). Never throws. */
export function verifyConsistency(from: number, fromRoot: string, size: number, root: string, proof: unknown): boolean {
  const given = readProof(proof);
  if (!given || !isSize(from) || !isSize(size) || from > size || !HEX64.test(fromRoot) || !HEX64.test(root)) return false;
  if (from === 0) return given.length === 0 && fromRoot === EMPTY_ROOT;
  if (from === size) return given.length === 0 && fromRoot === root;
  if (given.length === 0) return false;
  const path = Number.isInteger(Math.log2(from)) ? [hexToBytes(fromRoot), ...given] : given;
  let fn = from - 1;
  let sn = size - 1;
  while (fn % 2 === 1) { fn = Math.floor(fn / 2); sn = Math.floor(sn / 2); }
  let fr = path[0];
  let sr = path[0];
  for (const c of path.slice(1)) {
    if (sn === 0) return false;
    if (fn % 2 === 1 || fn === sn) {
      fr = nodeHash(c, fr);
      sr = nodeHash(c, sr);
      while (fn % 2 === 0 && fn !== 0) { fn = Math.floor(fn / 2); sn = Math.floor(sn / 2); }
    } else {
      sr = nodeHash(sr, c);
    }
    fn = Math.floor(fn / 2);
    sn = Math.floor(sn / 2);
  }
  return sn === 0 && bytesToHex(fr) === fromRoot && bytesToHex(sr) === root;
}
