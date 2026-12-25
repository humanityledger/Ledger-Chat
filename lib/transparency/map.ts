/**
 * lib/transparency/map.ts: a sparse Merkle map from 256-bit indexes to 256-bit values, with proofs that an
 * index has a value or that it has none. The construction is the known one of Merkle maps whose subtrees of
 * a single entry collapse into that entry (as in Jellyfish Merkle trees): about 2·n hashes for n entries.
 *
 * Why the log alone is not enough: a log proves that an entry exists, not that it is the last one. The map
 * holds one value per name, so for one root there is one answer. The place of an index is fixed by its own
 * bits, and an entry's hash covers its whole index, so an entry in the wrong place proves nothing.
 *
 * Immutable: set() gives a new map and shares the rest. A server can keep answering from the one before.
 */
import { sha256 } from '@noble/hashes/sha2';
import { bytesToHex, concatBytes, hexToBytes } from '@noble/hashes/utils';

const ENTRY = Uint8Array.of(0x10);
const INNER = Uint8Array.of(0x11);
const EMPTY = new Uint8Array(32);
const HEX64 = /^[0-9a-f]{64}$/;
export const EMPTY_MAP_ROOT = bytesToHex(EMPTY);

/** The hash is made when somebody asks for it: loading n entries makes 2·n hashes and not one path each. */
type Node = { hash?: Uint8Array } & ({ index: Uint8Array; value: Uint8Array } | { left: Node | null; right: Node | null });

const bit = (index: Uint8Array, depth: number): number => (index[depth >> 3] >> (7 - (depth & 7))) & 1;
const same = (a: Uint8Array, b: Uint8Array): boolean => a.length === b.length && a.every((x, i) => x === b[i]);
const entryHash = (index: Uint8Array, value: Uint8Array): Uint8Array => sha256(concatBytes(ENTRY, index, value));
const innerHash = (l: Uint8Array, r: Uint8Array): Uint8Array => sha256(concatBytes(INNER, l, r));
const hashOf = (n: Node | null): Uint8Array => (n ? (n.hash ??= 'index' in n ? entryHash(n.index, n.value) : innerHash(hashOf(n.left), hashOf(n.right))) : EMPTY);
const inner = (left: Node | null, right: Node | null): Node => ({ left, right });

function put(node: Node | null, index: Uint8Array, value: Uint8Array, depth: number): Node {
  if (!node || ('index' in node && same(node.index, index))) return { index, value };
  if ('index' in node) {
    // Two entries met: go down until their bits part.
    const goes = bit(node.index, depth);
    const mine = bit(index, depth);
    if (goes === mine) {
      const child = put(node, index, value, depth + 1);
      return mine ? inner(null, child) : inner(child, null);
    }
    const entry = put(null, index, value, depth + 1);
    return mine ? inner(node, entry) : inner(entry, node);
  }
  return bit(index, depth) ? inner(node.left, put(node.right, index, value, depth + 1)) : inner(put(node.left, index, value, depth + 1), node.right);
}

/** siblings from the root down; `entry` is what the path ends in: nothing, or an entry (this index or another). */
export interface MapProof { siblings: string[]; entry: { index: string; value: string } | null }

export class NameMap {
  private constructor(private readonly top: Node | null) {}
  static readonly empty = new NameMap(null);

  get root(): string { return bytesToHex(hashOf(this.top)); }

  set(index: string, value: string): NameMap {
    if (!HEX64.test(index) || !HEX64.test(value)) throw new TypeError('An index and a value are 32 bytes in lowercase hex.');
    return new NameMap(put(this.top, hexToBytes(index), hexToBytes(value), 0));
  }

  prove(index: string): MapProof {
    if (!HEX64.test(index)) throw new TypeError('An index is 32 bytes in lowercase hex.');
    const at = hexToBytes(index);
    const siblings: string[] = [];
    let node = this.top;
    for (let depth = 0; node && !('index' in node); depth++) {
      const right = bit(at, depth) === 1;
      siblings.push(bytesToHex(hashOf(right ? node.left : node.right)));
      node = right ? node.right : node.left;
    }
    return { siblings, entry: node ? { index: bytesToHex(node.index), value: bytesToHex(node.value) } : null };
  }
}

/** The value of an index under a root: the value, null when the proof shows there is none, undefined when it proves nothing. */
export function readMap(root: string, index: string, proof: unknown): string | null | undefined {
  const p = proof as MapProof | null;
  if (!HEX64.test(root) || !HEX64.test(index) || !p || !Array.isArray(p.siblings) || p.siblings.length > 256 || !p.siblings.every((s) => typeof s === 'string' && HEX64.test(s))) return undefined;
  const e = p.entry;
  if (e !== null && (typeof e !== 'object' || !HEX64.test(e?.index) || !HEX64.test(e?.value))) return undefined;
  const at = hexToBytes(index);
  const depth = p.siblings.length;
  let h: Uint8Array = EMPTY;
  if (e) {
    const other = hexToBytes(e.index);
    // Another entry shows that this index is absent only if it stands on this index's own path.
    for (let d = 0; d < depth; d++) if (bit(other, d) !== bit(at, d)) return undefined;
    h = entryHash(other, hexToBytes(e.value));
  }
  for (let d = depth - 1; d >= 0; d--) {
    const s = hexToBytes(p.siblings[d]);
    h = bit(at, d) ? innerHash(s, h) : innerHash(h, s);
  }
  if (bytesToHex(h) !== root) return undefined;
  return e && e.index === index ? e.value : null;
}
