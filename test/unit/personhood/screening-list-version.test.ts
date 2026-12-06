/**
 * E-3 (6 December 2026): the sanctions list and its version move together.
 *
 * The server keeps no nationality, so a change to SANCTIONED_NATIONALITIES only reaches people already
 * screened if SCREENING_LIST_VERSION goes up (security review M-1): their screening stops counting and
 * they leave the next published tree until they scan again. This test pins every list ever used to its
 * version. Changing the list without a new version fails here; adding a version means adding its list
 * below, on purpose, and following the order in the runbook: publish the list, then its root
 * (update_sanction_root), then re-screen.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { SANCTIONED_NATIONALITIES, SCREENING_LIST_VERSION } from '@/lib/personhood/screening';

/** Every published version and its list. Append only: an old entry never changes. */
const SCREENING_LISTS: Record<number, readonly string[]> = {
  1: ['PRK', 'IRN', 'SYR', 'CUB'],
};

/** ISO 3166-1 alpha-3 → numeric, for the codes the contract hard-codes as its fixed floor. */
const ISO_NUMERIC: Record<string, number> = { PRK: 408, IRN: 364, SYR: 760, CUB: 192 };

describe('sanctions list and screening version', () => {
  it('the list in the code is exactly the list pinned to the current version', () => {
    expect(SCREENING_LISTS[SCREENING_LIST_VERSION], `no list pinned for version ${SCREENING_LIST_VERSION}: add it above`).toBeDefined();
    expect([...SANCTIONED_NATIONALITIES]).toEqual([...SCREENING_LISTS[SCREENING_LIST_VERSION]]);
  });

  it('versions only go up, and every older version had a different list', () => {
    const versions = Object.keys(SCREENING_LISTS).map(Number).sort((a, b) => a - b);
    expect(versions.at(-1)).toBe(SCREENING_LIST_VERSION);
    versions.forEach((v, i) => expect(v, 'versions are 1, 2, 3, …').toBe(i + 1));
    for (let i = 1; i < versions.length; i++) {
      const a = [...SCREENING_LISTS[versions[i - 1]]].sort().join(',');
      const b = [...SCREENING_LISTS[versions[i]]].sort().join(',');
      expect(b, `version ${versions[i]} repeats the list of ${versions[i - 1]}`).not.toBe(a);
    }
  });

  it("the contract's fixed floor is in the list: the server never admits what the contract refuses", () => {
    const src = fs.readFileSync('contracts/aztec/identity/src/main.nr', 'utf8');
    const floor = [...src.matchAll(/global SANCTION_[A-Z]+_[A-Z]+: u32 = (\d+);/g)].map((m) => Number(m[1])).sort((a, b) => a - b);
    expect(floor.length).toBeGreaterThan(0);
    const listed = SANCTIONED_NATIONALITIES.map((c) => ISO_NUMERIC[c]).filter((n) => n !== undefined).sort((a, b) => a - b);
    for (const n of floor) expect(listed, `contract floor ${n} missing from SANCTIONED_NATIONALITIES`).toContain(n);
  });
});
