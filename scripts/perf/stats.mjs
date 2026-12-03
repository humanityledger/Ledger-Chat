/**
 * scripts/perf/stats.mjs — the statistics of the performance protocol (perf/README.md §1).
 * No dependencies. Every optimisation is accepted only from these numbers:
 *   median and IQR, bootstrap 95 % CI of the difference of medians (seeded), Mann-Whitney U
 *   (normal approximation with tie correction), Cliff's δ, and Holm-Bonferroni across metrics.
 */

/** Deterministic PRNG (mulberry32) so a bootstrap with a seed always gives the same interval. */
export function rng(seed = 1) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Quantile with linear interpolation between order statistics (type 7, as R and numpy). */
export function quantile(xs, q) {
  if (!xs.length) return NaN;
  const s = [...xs].sort((a, b) => a - b);
  const h = (s.length - 1) * q;
  const lo = Math.floor(h), hi = Math.ceil(h);
  return s[lo] + (s[hi] - s[lo]) * (h - lo);
}

export const median = (xs) => quantile(xs, 0.5);
export const iqr = (xs) => quantile(xs, 0.75) - quantile(xs, 0.25);

/** 95 % (by default) bootstrap CI of median(b) − median(a). */
export function bootstrapMedianDiff(a, b, { iterations = 10_000, seed = 42, level = 0.95 } = {}) {
  const r = rng(seed);
  const pick = (xs) => { const out = new Array(xs.length); for (let i = 0; i < xs.length; i++) out[i] = xs[Math.floor(r() * xs.length)]; return out; };
  const diffs = new Array(iterations);
  for (let i = 0; i < iterations; i++) diffs[i] = median(pick(b)) - median(pick(a));
  const alpha = (1 - level) / 2;
  return { diff: median(b) - median(a), lo: quantile(diffs, alpha), hi: quantile(diffs, 1 - alpha) };
}

function normalCdf(z) {
  // Abramowitz-Stegun 7.1.26 via erf
  const t = 1 / (1 + 0.3275911 * Math.abs(z) / Math.SQRT2);
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-(z * z) / 2);
  return z >= 0 ? 0.5 * (1 + y) : 0.5 * (1 - y);
}

/** Mann-Whitney U, two-sided p by normal approximation with tie and continuity correction. */
export function mannWhitney(a, b) {
  const all = [...a.map((v) => ({ v, g: 0 })), ...b.map((v) => ({ v, g: 1 }))].sort((x, y) => x.v - y.v);
  const ranks = new Array(all.length);
  let tieTerm = 0;
  for (let i = 0; i < all.length;) {
    let j = i;
    while (j + 1 < all.length && all[j + 1].v === all[i].v) j++;
    const r = (i + j) / 2 + 1;
    for (let k = i; k <= j; k++) ranks[k] = r;
    const t = j - i + 1;
    tieTerm += t ** 3 - t;
    i = j + 1;
  }
  const n1 = a.length, n2 = b.length, n = n1 + n2;
  const r1 = all.reduce((s, x, i) => s + (x.g === 0 ? ranks[i] : 0), 0);
  const u1 = r1 - (n1 * (n1 + 1)) / 2;
  const u2 = n1 * n2 - u1;
  const U = Math.min(u1, u2);
  const mu = (n1 * n2) / 2;
  const sigma = Math.sqrt((n1 * n2 / 12) * ((n + 1) - tieTerm / (n * (n - 1))));
  const z = sigma ? (Math.abs(U - mu) - 0.5) / sigma : 0;
  return { u1, u2, U, z, p: Math.min(1, 2 * (1 - normalCdf(Math.max(0, z)))) };
}

/** Cliff's δ = P(b > a) − P(b < a); |δ| < .147 negligible, < .33 small, < .474 medium, else large. */
export function cliffsDelta(a, b) {
  let gt = 0, lt = 0;
  for (const x of a) for (const y of b) { if (y > x) gt++; else if (y < x) lt++; }
  const d = (gt - lt) / (a.length * b.length);
  const m = Math.abs(d);
  return { delta: d, magnitude: m < 0.147 ? 'negligible' : m < 0.33 ? 'small' : m < 0.474 ? 'medium' : 'large' };
}

/** Holm-Bonferroni: which of the p-values are rejected at family-wise level alpha. */
export function holm(ps, alpha = 0.05) {
  const order = ps.map((p, i) => ({ p, i })).sort((x, y) => x.p - y.p);
  const reject = new Array(ps.length).fill(false);
  for (let k = 0; k < order.length; k++) {
    if (order[k].p <= alpha / (order.length - k)) reject[order[k].i] = true;
    else break;
  }
  return reject;
}

/**
 * The decision of the protocol for one metric where lower is better.
 * accepted: the whole CI is below −threshold (the improvement is real and large enough).
 * rejected: the whole CI is above +guard (it got worse). otherwise: inconclusive.
 */
export function decide(before, after, { threshold, guard = 0, seed = 42 } = {}) {
  const ci = bootstrapMedianDiff(before, after, { seed });
  const mw = mannWhitney(before, after);
  const cd = cliffsDelta(before, after);
  const verdict = ci.hi < -threshold ? 'accepted' : ci.lo > guard ? 'rejected' : 'inconclusive';
  return {
    before: { median: median(before), iqr: iqr(before), n: before.length },
    after: { median: median(after), iqr: iqr(after), n: after.length },
    ci, mannWhitney: mw, cliffsDelta: cd, verdict,
  };
}
