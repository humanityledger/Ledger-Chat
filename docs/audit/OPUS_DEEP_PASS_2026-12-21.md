# Deep pass: launch hardening, 21-22 Dec 2026

## Resume state

- Stage: 1 (reliability closures), started 2026-12-21 08:40 UTC
- Baseline commit: `BASE=6aa7d808e` (`chore(baseline): 21 Dec verified pass`). Reversible with `git reset --soft HEAD~1` from that commit.
- Last commit: see `git log --oneline -20`
- Open items: E-704, E-304, E-314, E-1005, Stage 2 truth pass, subagent triage A-E
- Next command: `npx vitest run test/unit/access/r6-boundary.test.ts --reporter=dot`

## Human decisions needed

(filled at the end of the run)

## Baseline (BASE=6aa7d808e)

| Metric | Value | Source |
|---|---|---|
| `@ts-nocheck` files (app lib components hooks middleware.ts) | 5 | `git grep -l` |
| `@ts-ignore` lines | 16 | `git grep -n` |
| `prisma as any` lines | 256 | `git grep -n` |
| `tsc --noEmit` errors | 0 | `node node_modules/typescript/bin/tsc --noEmit` |
| npm audit | 1 critical (`vite`), 0 high, 15 moderate | `npm audit --json` |
| `env-inventory --check` | exit 1 (`.env.example` out of date) | `node scripts/env-inventory.mjs --check` |

Baseline note: the uncommitted i18n message JSONs had been re-sorted by the 21 Dec pass (about 1,900 changed lines per locale). Before committing the baseline, the files were rewritten in HEAD key order. Each locale still adds exactly 10 keys, with 0 removed and 0 values changed, verified by a key-by-key comparison against `HEAD:lib/i18n/messages/*.json`.

## Prompt corrections

| # | Prompt said | Disk says | Action |
|---|---|---|---|

## Findings (subagents A-E)

Internal, read-only review by subagents; not an external audit. Under responsible disclosure, the details of findings that are not fixed (scenario, location, fix) are shared privately with the operator and are not in this public report.

| Area | Critical | High | Medium | Low | Info | Fixed in this pass |
|---|---|---|---|---|---|---|
| A: Oxide client (`lib/aztec/oxide/**`, 28 first-party files) | 0 | 0 | 3 | 6 | 4 | none (one Medium is a policy decision; two not reproduced) |
| B: identity, binding, edge | 0 | 1 | 3 | 8 | 4 | ID-02, ID-04 |

ID-01: one High finding, product policy decision pending, details shared privately.

Fixed, each with a test watched failing first:

| ID | Fix | Commit | Test |
|---|---|---|---|
| ID-02 (Medium) | The geofence reads `x-vercel-ip-country` only when running on Vercel; elsewhere the CDN header alone decides | `e5a0eced5` | `test/unit/security/geofence-order.test.ts` |
| ID-04 (Medium) | With `PERSONHOOD_DAILY_NEW_MAX` set, an unreadable count refuses new verifications instead of allowing them | `0c8d0b691` | `test/unit/personhood/brake-fail-closed.test.ts` |

## E-xxx matrix

(pending)
