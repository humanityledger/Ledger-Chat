# Performance: method, baseline and phases

Every performance change in Ledger Chat is an experiment: measured first, accepted only if the
statistics say so, and then protected by a budget. No number goes into a PR, a post or the docs
without the command that reproduces it.

## 1. Protocol (each change)

Write `perf/experiments/<date>-<name>.md` from `perf/experiments/TEMPLATE.md` **before** measuring:

- a falsifiable hypothesis ("extracting X takes LedgerChatV2 renders while typing 20 characters
  from A to ≤ B");
- the primary metric and its threshold, fixed in advance;
- the guard metrics (LCP, INP, CLS, TBT, heap at rest, First Load JS, tests).

Then measure:

- **Environment.** A fixed environment: commit, Chromium/WebKit/Node versions, 4× CPU for mobile
  or 1× for desktop, the network profile, a production build, cold and warm cache measured apart.
- **Samples.** n ≥ 15 per arm, interleaved A/B/A/B, 2 warm-ups dropped.
- **Statistics.** All from `scripts/perf/stats.mjs`: median and IQR; a bootstrap 95 % CI of the
  difference of medians (10,000 resamples, fixed seed); Mann-Whitney U; Cliff's δ; Holm-Bonferroni
  across metrics.
- **Accepted** only if the whole CI clears the threshold (`decide()`). A rejected or inconclusive
  change is written up too, and reverted.
- **A/A first.** The same commit against itself gives the noise; thresholds and budgets use
  2 × that IQR.

## 2. Tools

| What | Command | Needs |
|---|---|---|
| Statistics (tested) | `scripts/perf/stats.mjs` | nothing |
| Static inventory: timers, listeners, maps, object URLs, `localStorage` | `node scripts/perf/inventory.mjs` → `perf/inventory.json` | nothing |
| Dependency candidates | `node scripts/perf/deps-audit.mjs` → `perf/deps-candidates.json` | nothing |
| First Load JS per route (raw, gzip, brotli) and top 20 chunks | `node scripts/perf/bundle-budget.mjs [--record \| --check]` | `next build` |
| Lab baseline: vitals on mobile emulation, heap, renders | `node scripts/perf/baseline.mjs <url>` | build with `NEXT_PUBLIC_E2E_HARNESS=1 NEXT_PUBLIC_PERF_PROBE=1`, Playwright |
| All of the above in CI | Actions → **Perf baseline** → Run workflow (artifact `perf-baseline`) | merged to `main` |

`NEXT_PUBLIC_PERF_PROBE=1` only switches on `countRender()` (`lib/perf/render-count.ts`). Production
builds never set it.

## 3. Static findings (3 Dec 2026, `main` @ 4096e7c, `node scripts/perf/inventory.mjs`)

| Finding | Value |
|---|---|
| `components/terminal/LedgerChatV2.tsx` | 11,390 lines; 150 `useState`, 96 `useEffect`, 126 `useRef`, 4 `useMemo`, 0 `memo` |
| Timers in it | 11 `setInterval`, 33 `setTimeout` |
| Listeners in it | 49 `addEventListener` / 45 `removeEventListener` |
| `new Map` / `new Set` in it | 83 |
| `localStorage.setItem` in it | 29 |
| Whole app | 90 `setInterval`; 323 / 245 listeners; 30 / 34 object URLs; 35 files unbalanced |
| `dependencies` (`node scripts/perf/deps-audit.mjs`) | 213: 64 imported, 44 named by configs or workflows, 34 tooling or types (→ devDependencies), 71 named nowhere |

These counts are regex counts of the source, a different method from the plan's figures (151 / 105 / 127),
which explains the small differences. "Unbalanced" is a list to review: many entries are
page-lifetime listeners, `{ once: true }`, `AbortSignal`, or HTML strings for iframes.

## 4. Phases

| Phase | Status | Next step |
|---|---|---|
| 0 Baseline | Tools in place; payments e2e fixed (the step counted the screen-reader announcement as a second notice) | Run **Perf baseline**, commit `perf/baseline.json` and `perf/bundle.json`, then an A/A run for the noise |
| 1 Re-renders | Waiting for 0 | Extract the call screen, recorder, composer, sidebar and typing/presence, one per PR; target ≥ −70 % renders |
| 2 Timers and leaks | Inventory ready | Fix the unbalanced files, with the leak e2e as proof |
| 3 First Load JS | Waiting for 0 | `next/dynamic` at the moment of use; never the Aztec SDK without the operator |
| 4 Dependencies | Candidates listed | Remove in small batches; needs `npm install` to regenerate the lockfile |
| 5 Static assets | — | `.exe` to Releases only after the operator confirms; logos to WebP |
| 6–7 SW, API, calls | — | — |
| 8–16 Budgets, RUM, INP, leaks, devices, React 19, XMTP, energy, report | — | Each one starts from the baseline |
