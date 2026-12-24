/**
 * lib/document/tlv.ts: the outer layer of what a chip gives, read strictly.
 *
 * The ASN.1 inside is left to @peculiar and asn1js. Before they see a byte, `guardAsn1` walks it once with
 * no recursion and refuses what could hang or overflow them: nesting beyond 40 levels, more than 6,000
 * elements, or a length that runs past its container (attacks A09, A16).
 */
import { refuse } from './errors';

export const MAX_SOD = 64 * 1024;
export const MAX_DG = 8 * 1024;
const MAX_DEPTH = 40;
const MAX_NODES = 6_000;

export interface Tlv { tag: number; constructed: boolean; start: number; end: number }

/** One element at `at`, whose end must not pass `limit`. Definite lengths, tags of up to three bytes. */
export function readTlv(b: Uint8Array, at: number, limit = b.length): Tlv {
  if (at + 2 > limit) refuse('ASN1');
  let i = at;
  const first = b[i++];
  let tag = first;
  if ((first & 0x1f) === 0x1f) {
    let more = true;
    for (let n = 0; more; n++) {
      if (n === 2 || i >= limit) refuse('ASN1');
      tag = tag * 256 + b[i];
      more = (b[i++] & 0x80) !== 0;
    }
  }
  if (i >= limit) refuse('ASN1');
  let len = b[i++];
  if (len === 0x80) refuse('ASN1_INDEFINITE');
  if (len > 0x80) {
    const n = len & 0x7f;
    if (n > 3 || i + n > limit) refuse('ASN1');
    len = 0;
    for (let k = 0; k < n; k++) len = len * 256 + b[i++];
  }
  if (i + len > limit) refuse('ASN1');
  return { tag, constructed: (first & 0x20) !== 0, start: i, end: i + len };
}

/** The content of a single element with this tag that fills the whole buffer: no byte before, none after. */
export function unwrap(b: Uint8Array, tag: number, wrongTag: 'SOD_TAG' | 'MRZ_FORMAT' | 'CHIP_KEY', wrongLength: 'SOD_LENGTH' | 'MRZ_FORMAT' | 'CHIP_KEY'): Uint8Array {
  if (b.length < 2 || b.length > MAX_SOD) refuse(b.length < 2 ? wrongLength : 'TOO_LARGE');
  const t = readTlv(b, 0);
  if (t.tag !== tag) refuse(wrongTag);
  if (t.end !== b.length) refuse(wrongLength);
  return b.subarray(t.start, t.end);
}

/** Iterative walk of the whole structure; returns how many elements it holds. */
export function guardAsn1(b: Uint8Array): number {
  const ends: number[] = [];
  let at = 0;
  let nodes = 0;
  while (at < b.length) {
    const limit = ends.length ? ends[ends.length - 1] : b.length;
    const t = readTlv(b, at, limit);
    if (++nodes > MAX_NODES) refuse('ASN1');
    if (t.constructed && t.end > t.start) {
      if (ends.length >= MAX_DEPTH) refuse('ASN1');
      ends.push(t.end);
      at = t.start;
    } else {
      at = t.end;
    }
    while (ends.length && at === ends[ends.length - 1]) ends.pop();
  }
  return nodes;
}
