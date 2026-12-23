/**
 * Two keys for one box (Boyle, Gilboa and Ishai, "Function secret sharing: improvements and extensions", CCS 2016, with
 * early termination). Opened over the whole hall, each key gives a list of boxes that looks like coin tosses; the two lists
 * differ in exactly one box. A server that has one key learns the size of the hall and nothing else.
 *
 * The generator is AES-128 with two fixed public keys, x -> AES(x) xor x, the usual choice for this construction. It is a
 * published algorithm written again here, for the laboratory: no one outside has reviewed this code.
 */
import { unsafe } from '@noble/ciphers/aes';
import { sha256 } from '@noble/hashes/sha2';
import { utf8ToBytes } from '@noble/hashes/utils';
import { LEAF_BITS, checkBits } from './params';

const fixedKey = (side: string) => unsafe.expandKeyLE(sha256(utf8ToBytes(`ledger-chat blind mailboxes v1 ${side}`)).slice(0, 16));
const LEFT = fixedKey('left');
const RIGHT = fixedKey('right');

type Block = [number, number, number, number];
const mix = (k: Uint32Array, x: Block): Block => {
  const { s0, s1, s2, s3 } = unsafe.encrypt(k, x[0], x[1], x[2], x[3]);
  return [(s0 ^ x[0]) >>> 0, (s1 ^ x[1]) >>> 0, (s2 ^ x[2]) >>> 0, (s3 ^ x[3]) >>> 0];
};
const xor = (a: Block, b: Block): Block => [(a[0] ^ b[0]) >>> 0, (a[1] ^ b[1]) >>> 0, (a[2] ^ b[2]) >>> 0, (a[3] ^ b[3]) >>> 0];
const low = (a: Block) => a[0] & 1;
/** The lowest bit of a block says whether the correction applies; it is not part of the seed. */
const seed = (a: Block): Block => [(a[0] & 0xfffffffe) >>> 0, a[1], a[2], a[3]];

/** seed (16) + for each level: correction (16) + its two bits (1) + last correction (16). */
export const keyLength = (bits: number) => 16 + (checkBits(bits) - LEAF_BITS) * 17 + 16;

const put = (out: Uint8Array, at: number, b: Block) => { const v = new DataView(out.buffer, out.byteOffset); for (let i = 0; i < 4; i++) v.setUint32(at + 4 * i, b[i], true); };
const take = (from: Uint8Array, at: number): Block => { const v = new DataView(from.buffer, from.byteOffset); return [v.getUint32(at, true), v.getUint32(at + 4, true), v.getUint32(at + 8, true), v.getUint32(at + 12, true)]; };

function randomBlock(): Block {
  const r = crypto.getRandomValues(new Uint8Array(16));
  return seed(take(r, 0));
}

/** The pair of keys that reads `box` in a hall of 2^bits. The first is for the first server, the second for the second. */
export function makeKeys(bits: number, box: number): [Uint8Array, Uint8Array] {
  checkBits(bits);
  if (!Number.isInteger(box) || box < 0 || box >= 2 ** bits) throw new RangeError('box outside the hall');
  const depth = bits - LEAF_BITS;
  const keys: [Uint8Array, Uint8Array] = [new Uint8Array(keyLength(bits)), new Uint8Array(keyLength(bits))];
  const s: [Block, Block] = [randomBlock(), randomBlock()];
  let t: [number, number] = [0, 1];
  // The first server's seed goes with a 0 in its lowest bit and the second's with a 1.
  put(keys[0], 0, s[0]);
  put(keys[1], 0, [(s[1][0] | 1) >>> 0, s[1][1], s[1][2], s[1][3]]);
  for (let i = 0; i < depth; i++) {
    const goRight = (box >>> (bits - 1 - i)) & 1;
    const l = [mix(LEFT, s[0]), mix(LEFT, s[1])];
    const r = [mix(RIGHT, s[0]), mix(RIGHT, s[1])];
    const lose = goRight ? l : r;
    const keep = goRight ? r : l;
    const fix = xor(seed(lose[0]), seed(lose[1]));
    const fixL = low(l[0]) ^ low(l[1]) ^ goRight ^ 1;
    const fixR = low(r[0]) ^ low(r[1]) ^ goRight;
    for (const k of keys) { put(k, 16 + 17 * i, fix); k[16 + 17 * i + 16] = fixL | (fixR << 1); }
    const fixKeep = goRight ? fixR : fixL;
    const next = (p: 0 | 1): [Block, number] => {
      const child = seed(keep[p]);
      return t[p] ? [xor(child, fix), low(keep[p]) ^ fixKeep] : [child, low(keep[p])];
    };
    const [a, ta] = next(0);
    const [b, tb] = next(1);
    s[0] = a; s[1] = b;
    t = [ta, tb];
  }
  const inLeaf = box % 128;
  const one: Block = [0, 0, 0, 0];
  one[inLeaf >>> 5] = (1 << (inLeaf & 31)) >>> 0;
  const last = xor(xor(mix(LEFT, s[0]), mix(LEFT, s[1])), one);
  for (const k of keys) put(k, 16 + 17 * depth, last);
  return keys;
}

/** The list a key stands for: one bit per box, box i at bit i%8 of byte i/8. */
export function openKey(bits: number, key: Uint8Array): Uint8Array {
  if (key.length !== keyLength(bits)) throw new RangeError('wrong key length');
  const depth = bits - LEAF_BITS;
  let level: Block[] = [take(key, 0)];
  for (let i = 0; i < depth; i++) {
    const fix = take(key, 16 + 17 * i);
    const two = key[16 + 17 * i + 16];
    const fixL: Block = [(fix[0] | (two & 1)) >>> 0, fix[1], fix[2], fix[3]];
    const fixR: Block = [(fix[0] | ((two >> 1) & 1)) >>> 0, fix[1], fix[2], fix[3]];
    const next: Block[] = new Array(level.length * 2);
    for (let j = 0; j < level.length; j++) {
      const on = low(level[j]);
      const x = seed(level[j]);
      const l = mix(LEFT, x);
      const r = mix(RIGHT, x);
      next[2 * j] = on ? xor(l, fixL) : l;
      next[2 * j + 1] = on ? xor(r, fixR) : r;
    }
    level = next;
  }
  const last = take(key, 16 + 17 * depth);
  const out = new Uint8Array(2 ** bits / 8);
  level.forEach((b, j) => put(out, 16 * j, low(b) ? xor(mix(LEFT, seed(b)), last) : mix(LEFT, seed(b))));
  return out;
}
