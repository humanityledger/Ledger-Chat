import { describe, expect, it } from 'vitest';
import { sha256 } from '@noble/hashes/sha2';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils';
import { EMPTY_MAP_ROOT, NameMap, readMap } from '@/lib/transparency/map';

const h = (s: string) => bytesToHex(sha256(utf8ToBytes(s)));
const NAMES = Array.from({ length: 300 }, (_, i) => h(`name ${i}`));
const full = NAMES.reduce((m, n, i) => m.set(n, h(`value ${i}`)), NameMap.empty);

describe('the map of names', () => {
  it('one root for one content, whatever the order', () => {
    const back = [...NAMES].reverse().reduce((m, n) => m.set(n, h(`value ${NAMES.indexOf(n)}`)), NameMap.empty);
    expect(back.root).toBe(full.root);
    expect(NameMap.empty.root).toBe(EMPTY_MAP_ROOT);
  });

  it('proves every value it has, and that it does not have the others', () => {
    NAMES.forEach((n, i) => expect(readMap(full.root, n, full.prove(n))).toBe(h(`value ${i}`)));
    for (let i = 0; i < 300; i++) expect(readMap(full.root, h(`stranger ${i}`), full.prove(h(`stranger ${i}`)))).toBeNull();
    expect(readMap(EMPTY_MAP_ROOT, NAMES[0], NameMap.empty.prove(NAMES[0]))).toBeNull();
  });

  it('indexes that share almost all their bits stay apart', () => {
    const a = 'ab'.repeat(31) + '10';
    const b = 'ab'.repeat(31) + '11';
    const m = NameMap.empty.set(a, h('a')).set(b, h('b'));
    expect(m.prove(a).siblings).toHaveLength(256);
    expect(readMap(m.root, a, m.prove(a))).toBe(h('a'));
    expect(readMap(m.root, b, m.prove(b))).toBe(h('b'));
    expect(readMap(m.root, 'ab'.repeat(31) + '12', m.prove('ab'.repeat(31) + '12'))).toBeNull();
  });

  it('a change gives a new root and leaves the map before it as it was', () => {
    const next = full.set(NAMES[7], h('changed'));
    expect(next.root).not.toBe(full.root);
    expect(readMap(next.root, NAMES[7], next.prove(NAMES[7]))).toBe(h('changed'));
    expect(readMap(full.root, NAMES[7], full.prove(NAMES[7]))).toBe(h('value 7'));
    expect(next.set(NAMES[7], h('value 7')).root).toBe(full.root);
  });

  it('nobody can hide a name, move it or give it another value', () => {
    for (const n of NAMES.slice(0, 60)) {
      const p = full.prove(n);
      expect(readMap(full.root, n, { ...p, entry: null })).toBeUndefined();
      expect(readMap(full.root, n, { ...p, entry: { index: n, value: h('evil') } })).toBeUndefined();
      expect(readMap(full.root, n, { ...p, siblings: p.siblings.slice(1) })).toBeUndefined();
      expect(readMap(full.root, n, { ...p, siblings: [...p.siblings, EMPTY_MAP_ROOT] })).toBeUndefined();
      // The true entry of somebody else, with its own true proof, says nothing about this name.
      const other = NAMES.find((o) => (parseInt(o[0], 16) >> 3) !== (parseInt(n[0], 16) >> 3))!;
      expect(readMap(full.root, n, full.prove(other))).toBeUndefined();
    }
  });

  it('rejects what is not a proof without throwing', () => {
    for (const bad of [null, undefined, 3, {}, { siblings: 'x', entry: null }, { siblings: ['x'], entry: null }, { siblings: Array(257).fill(EMPTY_MAP_ROOT), entry: null }, { siblings: [], entry: { index: 'x', value: 'y' } }, { siblings: [] }]) {
      expect(readMap(full.root, NAMES[0], bad)).toBeUndefined();
    }
  });
});
