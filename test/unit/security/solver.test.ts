/** The proofs of Halmos are as good as the solver behind them (26 Dec 2026): yices answered "impossible" to a question that has an answer. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('the solver of the proofs over the contracts', () => {
  it('is z3, for every run: nothing in the workflow asks for another', () => {
    expect(readFileSync('halmos.toml', 'utf8')).toMatch(/^\[global\]\nsolver = "z3"$/m);
    const runs = readFileSync('.github/workflows/security-review.yml', 'utf8').split('\n').filter((l) => /\brun: .*\bhalmos --/.test(l));
    expect(runs.length).toBeGreaterThan(0); for (const l of runs) { expect(l).not.toMatch(/--solver[ =]|--config|--solver-command/); expect(l).toContain('--contract PortalHalmos --function check_'); }
  });
  it('the question kept to try a solver has an answer: 1 + 1 fits in 18 bits', () => {
    const q = readFileSync('test/foundry/halmos/solver-check.smt2', 'utf8').replace(/;.*$/gm, '').replace(/\s+/g, ' ');
    expect(q).toContain('(assert (= x (_ bv1 256)))'); expect(q).toContain('(assert (= ((_ extract 63 18) (bvadd (_ bv1 64) ((_ extract 63 0) x))) (_ bv0 46)))');
    const x = 1n; expect(((1n + (x % 2n ** 64n)) % 2n ** 64n) >> 18n).toBe(0n);
  });
});
