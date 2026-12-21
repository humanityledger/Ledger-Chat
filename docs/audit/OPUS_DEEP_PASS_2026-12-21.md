# Deep pass: launch hardening, 21-22 Dec 2026

## Resume state

- Stage: 3 done (2026-12-21 09:15 UTC); next is Stage 4 (landing craft, T1)
- Baseline commit: `BASE=6aa7d808e` (`chore(baseline): 21 Dec verified pass`). Reversible with `git reset --soft HEAD~1` from that commit.
- Last commit: see `git log --oneline -20`
- Closed: E-704, E-304, E-314, E-1005 (Stage 1); metadata, slug, vite, `.env.example` (Stage 2); ID-02, ID-04, contract invariants (Stage 3)
- Open items: Stage 4 landing effects, a11y contrast, footer; Stage 5 docs/changelog/tokens/README; Stage 6 design docs; Stage 7 gates
- Next command: `npx vitest run test/unit/landing --reporter=dot`

## Human decisions needed

- ID-01: one High finding, product policy decision pending, details shared privately.
- OX-01: one Oxide gating policy question, details shared privately.
- `.env.example` regenerated (`91ec51ba8`, comments only): operator review.
- OG image chip "One person, one account" (`assets/og/ledgerchat-og.jpg`) is stronger than the R6 window and ID-01 allow: proposal only.
- Footer independence and no-audit lines (`Chrome.tsx`), OD-8 adjacent: proposal only.
- Ledger Studio card removed from `/docs/protocol` (`51f892217`) because Studio is closed: confirm.
- Contract follow-ups (`CONTRACT_INVARIANTS_2026-12.md`): no cancel for queued admin/guardian/sunset.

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

### C: contracts (read-only)

No regression in I1-I6, A-01 (R-5, still not applied), A-03, H-1/SEC-I10, L-2/SEC-I11, L-5. Contract sources unchanged since `53ff80fb1`. Follow-ups (not regressions): no cancel for queued admin/guardian/sunset changes (`HLPortal.sol:371-418`); bare `#[test(should_fail)]` at `escrow/src/test.nr:169`, `streams/src/test.nr:322,341,355`, `identity/src/test.nr:371,378`; stale test name `test/foundry/HLPortal.t.sol:260` and comment `escrow/src/test.nr:457`. Full table: `docs/audit/CONTRACT_INVARIANTS_2026-12.md`.

### D: landing and UI (read-only)

All footer hrefs resolve; `/docs/bn254`, `/docs/post-quantum`, `/docs/zkpassport`, `/docs/audits` exist and are not linked from the footer. No clichéd words, em dashes or emoji in landing copy. Issues: focus ring `var(--violet)` (#15171c) near invisible on the navy `.closing` panel and `border-radius: 4px` squares focused buttons (`site.module.css:45`); contrast failures `.lv[data-gold] small` #9a6b14, done `.stepNum` #1f8a4c, `.search` #8a909c, `.cField` #98a1b0, `.verifiedLine svg` on `--green`; `--hl-font-mono` does not use Plex (`ledger-tokens.css:21`); hero auto-advance every 5.2 s without a pause control (`HeroConversation.tsx:47`, WCAG 2.2.2). Tests pinning landing internals: `claims-register.test.ts:84-87`, `devices.test.ts:240-243`. The independence/no-audit footer lines are inline in `Chrome.tsx:136,139` (OD-8 adjacent: proposal only).

## E-xxx matrix

| Item | Status | Evidence |
|---|---|---|
| E-704 | closed | `7f31f7da4` (boundary tests, 11), `99f449ccb` (banner + day count, 4 tests) |
| E-304 | closed | `ea3b8c804` (wake lock, 6 tests), `3d821edf0` (send/shield/unshield/deploy/Oxide wrapped; stale-proving reconcile). `deployHlcTestToken` left out (admin test token) |
| E-314 | closed | `7b5c3db39` (outbox, 14 tests; receiver de-duplication) |
| E-1005 | closed | `81addd27e` (hardening + allowlist diagnostics), `33ccac072` (catalog fallback, characterisation corpus, Copy diagnostics) |
