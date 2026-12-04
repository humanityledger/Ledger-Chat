# <date> — <name>

Fill in **before** measuring. Sections 1–3 cannot change after the first sample.

## 1. Hypothesis (falsifiable)
"<change> takes <metric> from A to ≤ B."

## 2. Primary metric and threshold
- Metric:
- Direction (lower is better / higher is better):
- Threshold (minimum improvement that counts):
- Guard metrics and their allowed noise (2 × A/A IQR): LCP, INP, CLS, TBT, heap at rest, First Load JS, tests

## 3. Environment
- Commit A / commit B:
- Chromium / WebKit / Node:
- CPU throttling and network profile:
- Build: production; cache: cold | warm (measured apart)
- Samples: n = 15 per arm, interleaved A/B/A/B, 2 warm-ups dropped

## 4. Results (from `scripts/perf/stats.mjs`)
| Metric | A median (IQR) | B median (IQR) | Δ median, 95 % CI | Mann-Whitney p | Holm | Cliff's δ |
|---|---|---|---|---|---|---|

Command to reproduce:

```bash
```

## 5. Decision
accepted | rejected (reverted) | inconclusive — and why.
