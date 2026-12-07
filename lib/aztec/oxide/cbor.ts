/**
 * lib/aztec/oxide/cbor.ts — the part of CBOR (RFC 8949) an AWS Nitro attestation needs: a strict
 * decoder, and an encoder for the COSE signature structure.
 *
 * Arrays and maps may have an indefinite length (RFC 8949 §3.2.2): the AWS Nitro secure module writes
 * its payload as one, as the real document in test/fixtures/oxide shows. Strings in chunks, floats and
 * tags are refused: a Nitro document uses none of them. The signature is checked over the payload's
 * own bytes, never over a re-encoding, so accepting this form changes nothing about what is signed.
 */
import { concatBytes, utf8 } from './bytes';

export type Cbor = number | bigint | string | Uint8Array | Cbor[] | Map<Cbor, Cbor> | boolean | null;

export class CborError extends Error {}

const MAX_DEPTH = 16;

export function decodeCbor(buf: Uint8Array): Cbor {
  const [v, end] = item(buf, 0, 0);
  if (end !== buf.length) throw new CborError('Trailing bytes after the CBOR item.');
  return v;
}

function head(buf: Uint8Array, off: number): [major: number, arg: bigint, next: number] {
  if (off >= buf.length) throw new CborError('Truncated CBOR.');
  const b = buf[off];
  const major = b >> 5;
  const info = b & 0x1f;
  if (info < 24) return [major, BigInt(info), off + 1];
  const n = info === 24 ? 1 : info === 25 ? 2 : info === 26 ? 4 : info === 27 ? 8 : 0;
  if (!n) throw new CborError('Indefinite or reserved CBOR length.');
  if (off + 1 + n > buf.length) throw new CborError('Truncated CBOR.');
  let v = 0n;
  for (let i = 0; i < n; i++) v = (v << 8n) | BigInt(buf[off + 1 + i]);
  return [major, v, off + 1 + n];
}

const BREAK = 0xff;

/**
 * Walks the items of an array or map: `n` of them, or until the break byte when `n` is null. Returns
 * the offset after the last one.
 */
function each(buf: Uint8Array, off: number, n: number | null, read: (at: number) => number): number {
  let q = off;
  for (let i = 0; n === null || i < n; i++) {
    if (n === null) {
      if (q >= buf.length) throw new CborError('Truncated CBOR: no end of an indefinite-length item.');
      if (buf[q] === BREAK) return q + 1;
    }
    q = read(q);
  }
  return q;
}

function small(v: bigint): number | bigint {
  return v <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(v) : v;
}

function item(buf: Uint8Array, off: number, depth: number): [Cbor, number] {
  if (depth > MAX_DEPTH) throw new CborError('CBOR nested too deep.');
  // 0x9f and 0xbf open an array and a map of indefinite length; every other 31 is refused by head().
  const open = buf[off] === 0x9f || buf[off] === 0xbf;
  const [major, arg, p] = open ? [buf[off] >> 5, 0n, off + 1] : head(buf, off);
  const len = () => {
    if (arg > BigInt(buf.length)) throw new CborError('CBOR length beyond the buffer.');
    return Number(arg);
  };
  switch (major) {
    case 0:
      return [small(arg), p];
    case 1: {
      const v = -1n - arg;
      return [v >= BigInt(Number.MIN_SAFE_INTEGER) ? Number(v) : v, p];
    }
    case 2:
    case 3: {
      const n = len();
      if (p + n > buf.length) throw new CborError('Truncated CBOR string.');
      const raw = buf.slice(p, p + n);
      return [major === 2 ? raw : new TextDecoder('utf-8', { fatal: true }).decode(raw), p + n];
    }
    case 4: {
      const out: Cbor[] = [];
      const end = each(buf, p, open ? null : len(), (q) => {
        const [v, next] = item(buf, q, depth + 1);
        out.push(v);
        return next;
      });
      return [out, end];
    }
    case 5: {
      const out = new Map<Cbor, Cbor>();
      const end = each(buf, p, open ? null : len(), (q) => {
        const [k, q1] = item(buf, q, depth + 1);
        if (typeof k !== 'number' && typeof k !== 'string') throw new CborError('CBOR map key must be an integer or text.');
        if (out.has(k)) throw new CborError('Duplicate CBOR map key.');
        const [v, q2] = item(buf, q1, depth + 1);
        out.set(k, v);
        return q2;
      });
      return [out, end];
    }
    case 7: {
      if (arg === 20n) return [false, p];
      if (arg === 21n) return [true, p];
      if (arg === 22n) return [null, p];
      throw new CborError('Unsupported CBOR simple value or float.');
    }
    default:
      throw new CborError('CBOR tags are not expected here.');
  }
}

function encHead(major: number, n: number): Uint8Array {
  if (n < 24) return Uint8Array.of((major << 5) | n);
  if (n < 0x100) return Uint8Array.of((major << 5) | 24, n);
  if (n < 0x10000) return Uint8Array.of((major << 5) | 25, n >> 8, n & 0xff);
  return Uint8Array.of((major << 5) | 26, (n >>> 24) & 0xff, (n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff);
}

/** Encodes byte strings, text and arrays of them: enough for the COSE Sig_structure. */
export function encodeCbor(v: Uint8Array | string | (Uint8Array | string)[]): Uint8Array {
  if (v instanceof Uint8Array) return concatBytes(encHead(2, v.length), v);
  if (typeof v === 'string') {
    const b = utf8(v);
    return concatBytes(encHead(3, b.length), b);
  }
  return concatBytes(encHead(4, v.length), ...v.map((x) => encodeCbor(x)));
}
