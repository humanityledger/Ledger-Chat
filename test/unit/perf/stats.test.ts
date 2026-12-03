/** scripts/perf/stats.mjs against known values (perf/README.md §1). */
import { describe, expect, it } from 'vitest';
import * as S from '../../../scripts/perf/stats.mjs';

describe('performance statistics', () => {
  it('quantiles, median and IQR follow the type-7 definition', () => {
    expect(S.median([1, 2, 3, 4])).toBe(2.5);
    expect(S.quantile([1, 2, 3, 4, 5], 0.25)).toBe(2);
    expect(S.iqr([1, 2, 3, 4, 5, 6, 7, 8])).toBe(3.5);
  });

  it('Mann-Whitney U on the textbook example (n1 = 5, n2 = 4: U = 3, exact two-sided p = 0.111)', () => {
    const r = S.mannWhitney([19, 22, 16, 29, 24], [20, 11, 17, 12]);
    expect(r.u1).toBe(17);
    expect(r.U).toBe(3);
    expect(r.p).toBeCloseTo(0.111, 2);
  });

  it('Mann-Whitney handles ties (all equal: no difference)', () => {
    expect(S.mannWhitney([5, 5, 5], [5, 5, 5]).p).toBeCloseTo(1, 6);
  });

  it("Cliff's δ and its magnitude", () => {
    expect(S.cliffsDelta([1, 2, 3], [4, 5, 6])).toEqual({ delta: 1, magnitude: 'large' });
    expect(S.cliffsDelta([1, 2, 3], [1, 2, 3]).delta).toBe(0);
  });

  it('Holm-Bonferroni stops at the first p above its step', () => {
    expect(S.holm([0.01, 0.04, 0.03, 0.005])).toEqual([true, false, false, true]);
  });

  it('bootstrap with a fixed seed is reproducible', () => {
    const a = [10, 11, 12, 13, 14, 15, 16], b = [5, 6, 7, 8, 9, 10, 11];
    const one = S.bootstrapMedianDiff(a, b, { seed: 7 });
    expect(one).toEqual(S.bootstrapMedianDiff(a, b, { seed: 7 }));
    expect(one).toEqual({ diff: -5, lo: -8, hi: -2 });
  });

  it('decide: accepted only when the whole CI clears the threshold; A/A is inconclusive', () => {
    const base = [100, 102, 98, 101, 99, 103, 97, 100, 101, 99, 100, 102, 98, 101, 100];
    expect(S.decide(base, base.map((x) => x - 40), { threshold: 20 }).verdict).toBe('accepted');
    expect(S.decide(base, base.map((x) => x - 1), { threshold: 20 }).verdict).toBe('inconclusive');
    expect(S.decide(base, base, { threshold: 5 }).verdict).toBe('inconclusive');
    expect(S.decide(base, base.map((x) => x + 30), { threshold: 5 }).verdict).toBe('rejected');
  });
});
