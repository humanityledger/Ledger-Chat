/**
 * The strict CBOR reader behind the Nitro check (lib/aztec/oxide/cbor.ts). RFC 8949, Appendix A values.
 * 7 Dec 2026: it refused every genuine attestation, because the Nitro module writes its payload as a map
 * of indefinite length.
 */
import { describe, expect, it } from 'vitest';
import { hexToBytes } from '@/lib/aztec/oxide/bytes';
import { CborError, decodeCbor } from '@/lib/aztec/oxide/cbor';

const d = (hex: string) => decodeCbor(hexToBytes(hex));

describe('decodeCbor', () => {
  it('reads arrays and maps of definite and indefinite length alike', () => {
    expect(d('83010203')).toEqual([1, 2, 3]);
    expect(d('9f010203ff')).toEqual([1, 2, 3]);
    expect(d('9fff')).toEqual([]);
    expect(d('9f018202039f0405ffff')).toEqual([1, [2, 3], [4, 5]]);
    expect(d('bf61610161629f0203ffff')).toEqual(new Map<string, unknown>([['a', 1], ['b', [2, 3]]]));
    expect(d('bfff')).toEqual(new Map());
  });
  it('refuses an item without its end, a stray break, a key without a value and trailing bytes', () => {
    for (const bad of ['9f0102', 'bf616101', 'ff', '82ff01', 'bf6161ff', '9fff00', '9f']) expect(() => d(bad), bad).toThrow(CborError);
  });
  it('refuses repeated keys, strings in chunks, tags, floats and deep nesting', () => {
    for (const bad of ['a2616101616102', 'bf616101616102ff', '5f42010243030405ff', '7f657374726561646d696e67ff', 'c074', 'f93c00', '9f'.repeat(40) + 'ff'.repeat(40)]) {
      expect(() => d(bad), bad.slice(0, 20)).toThrow(CborError);
    }
  });
  it('refuses a length beyond the buffer before reading anything', () => {
    expect(() => d('9bffffffffffffffff')).toThrow(CborError);
    expect(() => d('5affffffff00')).toThrow(CborError);
  });
});
