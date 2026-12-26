/**
 * K1 (26 Dec 2026): the commitments that TypeScript, Noir and Solidity all compute give the same number. The vectors are in
 * test/vectors/commitments.json; nargo asks them of the circuit (circuits/g8_admission/src/vectors.nr) and this file asks them of the app.
 * Zero and the largest value are among them; here, one more than the largest is refused instead of giving a number nobody else would get.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Fr } from '@aztec-labs/aztec.js/fields';
import { aztecPoseidon2, credentialLeaf, identityCommitment } from '@/lib/aztec/credential-tree';
import { claimSecretHash } from '@/lib/aztec/agreements';
import { FR_MODULUS } from '@/lib/g8/constants';
import { foundationPoseidon2, humanId, scopedTag } from '@/lib/g8/hash';
import { mintToPrivateContent, withdrawContent } from '@/lib/portal/receivers';
import { outOfDate, type Vectors } from '../../../scripts/security/commitment-vectors';

const v = JSON.parse(readFileSync('test/vectors/commitments.json', 'utf8')) as Vectors;
const big = (hex: string) => BigInt(hex);

describe('the vectors that nargo also reads', () => {
  it('are the ones the code of today gives, in both files', async () => { expect(await outOfDate()).toEqual([]); }, 60_000);
  it('have zero and the largest value of every kind', () => {
    const max = `0x${(FR_MODULUS - 1n).toString(16)}`, zero = `0x${'0'.repeat(64)}`;
    for (const list of [v.humanId.map((x) => x.s), v.leaf.map((x) => x.salt), v.root.map((x) => x.leaf), v.credential.map((x) => x.secret), v.claimSecret.map((x) => x.secret)]) expect(list).toEqual(expect.arrayContaining([zero, max]));
    expect(v.root.map((x) => x.index)).toEqual(expect.arrayContaining([0, 2 ** 32 - 1]));
    expect(v.credential.map((x) => [x.jurisdiction, x.expiry])).toEqual(expect.arrayContaining([[2 ** 32 - 1, String(2n ** 64n - 1n)]]));
  });
  it('do not repeat a result: another input is another commitment', () => {
    const outs = [...v.humanId, ...v.leaf, ...v.root, ...v.tag, ...v.sanctions, ...v.claimSecret].map((x) => x.out).concat(v.credential.flatMap((c) => [c.commitment, c.leaf, c.node]));
    expect(new Set(outs).size).toBe(outs.length);
    for (const o of outs) expect(big(o) < FR_MODULUS).toBe(true);
  });
});

describe('one more than the largest', () => {
  it('a number that is not of the field is refused, never reduced to another one', async () => {
    const p2 = await foundationPoseidon2(), h = await aztecPoseidon2();
    for (const out of [FR_MODULUS, FR_MODULUS + 1n, -1n]) {
      await expect(humanId(p2, out)).rejects.toThrow();
      await expect(scopedTag(p2, 1n, out)).rejects.toThrow();
      await expect(identityCommitment(h, 1n, out)).rejects.toThrow();
      await expect(credentialLeaf(h, { commitment: out, jurisdiction: 1, expiry: 1n, salt: 0n })).rejects.toThrow();
      await expect((async () => claimSecretHash(new Fr(out)))()).rejects.toThrow();
    }
  });
  it('a country or a date that does not fit in the contract is refused: that credential could never be used', async () => {
    const h = await aztecPoseidon2(), leaf = (o: object) => credentialLeaf(h, { commitment: 1n, jurisdiction: 1, expiry: 1n, salt: 0n, ...o });
    for (const o of [{ jurisdiction: 2 ** 32 }, { jurisdiction: -1 }, { jurisdiction: 1.5 }, { jurisdiction: NaN }, { expiry: 2n ** 64n }, { expiry: -1n }]) await expect(leaf(o), String(Object.values(o)[0])).rejects.toThrow(/out of range/);
    await expect(leaf({ jurisdiction: 2 ** 32 - 1, expiry: 2n ** 64n - 1n })).resolves.toBeTypeOf('bigint');
  });
  it('the messages between Ethereum and Aztec: an amount that the token cannot hold', async () => {
    const to = `0x${'b0'.repeat(20)}`;
    for (const amount of [2n ** 128n, 2n ** 256n, -1n]) {
      await expect(mintToPrivateContent(amount), String(amount)).rejects.toThrow();
      await expect(withdrawContent(to, amount, false), String(amount)).rejects.toThrow();
    }
    await expect(mintToPrivateContent(2n ** 128n - 1n)).resolves.toMatch(/^0x00[0-9a-f]{62}$/);
  });
});
