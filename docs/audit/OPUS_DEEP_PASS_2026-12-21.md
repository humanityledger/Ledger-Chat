# Deep pass: launch hardening, 21-22 Dec 2026

## Resume state

- Stage: 7 done (gates, report). Stack frozen for Elena's QA; after the freeze only a gate fix or a revert lands.
- Baseline commit: `BASE=6aa7d808e` (`chore(baseline): 21 Dec verified pass`). Reversible with `git reset --soft HEAD~1` from that commit.
- Stack tip: see the commit table below and `git log --oneline -32`. Proposal branch `claude/retire-routes-proposal` (`c9a4dc843`), never merged.
- Open items: the human decisions below; T1 visual check (Elena QA).
- Next command: none. Nothing is pushed.

## Human decisions needed

- Route retirement: eight zero-caller routes on branch `claude/retire-routes-proposal` (`c9a4dc843`). `/api/golden-ticket/claim` and `/api/wallet/history` left out, because earlier retirements keep them for outside callers.
- E-703 (`docs/design/E703_ROOT_SIG_MIGRATION.md`) and E-110 (`docs/design/R6_USERNAME_GRACE.md`) designs. Do not run `scripts/release-unverified-usernames.mjs --apply` before the R6 cutoff.
- Forum #8702, R8 Level 2, OD-8 legal copy, H1-H6, B3/B4 to Aztec Labs: unchanged by this pass (`VERIFICATION_2026-12-21.md` section 4).
- ID-01: one High finding, product policy decision pending, details shared privately.
- OX-01: one Oxide gating policy question, details shared privately.
- `.env.example` regenerated (`bcf353d47`, comments only): operator review.
- OG image chip "One person, one account" (`assets/og/ledgerchat-og.jpg`) is stronger than the R6 window and ID-01 allow: proposal only.
- Footer independence and no-audit lines (`Chrome.tsx`), OD-8 adjacent: proposal only.
- Ledger Studio card removed from `/docs/protocol` (`8ef42ea22`) because Studio is closed: confirm.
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
| 1 | Baseline counts 5 / 16 / 256 / 1 critical / 15 moderate | Same | None |
| 3 | `verifyEnclaveSignatures`, `buildOxideTransferPlan` | Do not exist; `enclaveSignatureValid`/`answerMatches` (`operation.ts`), `createOxidePipeline` (`pipeline.ts`) | Kit documents the real names |
| 4 | A-01 and A-03 in `SECURITY_REVIEW_2026-12-06.md` | In `AZTEC_ALIGNMENT_AUDIT.md:31,33`; A-01 tracked there as R-5; "SEC-I11" is finding L-2 | Invariants doc cites both |
| 5 | Route retirement: 9 routes | `UNWIRED_ROUTES` section 5 lists 10; 2 are pinned open by earlier tests | Proposal has 8 |
| 6 | Changelog "through 21 Dec" | The page states every entry is live once merged; 4 sourced commits and this stack are not on `main` | Only commits on `main` listed |
| 7 | Footer: add Evaluator guide | `EVALUATOR_GUIDE.md` not on `main` | Not linked |
| 8 | `--hl-ink-3` only | The same `#727a88` was hard-coded as text in 84 files | Replaced everywhere in app/components/lib/hooks |
| 9 | Docker sandbox tag check | Docker not installed | Command left for Elena: `docker manifest inspect aztecprotocol/aztec-sandbox:6.0.0` |
| 10 | Playwright screenshots | Not installed | Not installed; visual check pending: Elena QA |
| 11 | R6 helper path | `lib/access/ethereum-wallet.ts` (`07c346fab`'s message says `ethereum-access.ts`, corrected in `45c6da7b3`'s) | Noted |
| 12 | `retired-routes-2026-12-04` fails at baseline | Passes alone (5.2 s); fails in the full run: timing under load | Pre-existing, unchanged |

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
| ID-02 (Medium) | The geofence reads `x-vercel-ip-country` only when running on Vercel; elsewhere the CDN header alone decides | `ec7644422` | `test/unit/security/geofence-order.test.ts` |
| ID-04 (Medium) | With `PERSONHOOD_DAILY_NEW_MAX` set, an unreadable count refuses new verifications instead of allowing them | `f9816ecb1` | `test/unit/personhood/brake-fail-closed.test.ts` |

### C: contracts (read-only)

No regression in I1-I6, A-01 (R-5, still not applied), A-03, H-1/SEC-I10, L-2/SEC-I11, L-5. Contract sources unchanged since `53ff80fb1`. Follow-ups (not regressions): no cancel for queued admin/guardian/sunset changes (`HLPortal.sol:371-418`); bare `#[test(should_fail)]` at `escrow/src/test.nr:169`, `streams/src/test.nr:322,341,355`, `identity/src/test.nr:371,378`; stale test name `test/foundry/HLPortal.t.sol:260` and comment `escrow/src/test.nr:457`. Full table: `docs/audit/CONTRACT_INVARIANTS_2026-12.md`.

### D: landing and UI (read-only)

All footer hrefs resolve; `/docs/bn254`, `/docs/post-quantum`, `/docs/zkpassport`, `/docs/audits` exist and are not linked from the footer. No clichéd words, em dashes or emoji in landing copy. Issues: focus ring `var(--violet)` (#15171c) near invisible on the navy `.closing` panel and `border-radius: 4px` squares focused buttons (`site.module.css:45`); contrast failures `.lv[data-gold] small` #9a6b14, done `.stepNum` #1f8a4c, `.search` #8a909c, `.cField` #98a1b0, `.verifiedLine svg` on `--green`; `--hl-font-mono` does not use Plex (`ledger-tokens.css:21`); hero auto-advance every 5.2 s without a pause control (`HeroConversation.tsx:47`, WCAG 2.2.2). Tests pinning landing internals: `claims-register.test.ts:84-87`, `devices.test.ts:240-243`. The independence/no-audit footer lines are inline in `Chrome.tsx:136,139` (OD-8 adjacent: proposal only).

## E-xxx matrix

| Item | Status | Evidence |
|---|---|---|
| E-704 | closed | `c1947e311` (boundary tests, 11), `d33948a52` (banner + day count, 4 tests) |
| E-304 | closed | `a6487a54a` (wake lock, 6 tests), `0d5c92f12` (send/shield/unshield/deploy/Oxide wrapped; stale-proving reconcile). the deploy tool of the test token left out (admin test token) |
| E-314 | closed | `0237077ea` (outbox, 14 tests; receiver de-duplication) |
| E-1005 | closed | `ce058b660` (hardening + allowlist diagnostics), `d853b5a0d` (catalog fallback, characterisation corpus, Copy diagnostics) |

## Before and after

| Metric | Baseline (`6aa7d808e`) | After (stack tip) |
|---|---|---|
| `tsc --noEmit` errors | 0 | 0 |
| `@ts-nocheck` / `@ts-ignore` / `prisma as any` | 5 / 16 / 256 | 5 / 16 / 256 |
| npm audit | 1 critical, 0 high, 15 moderate | 0 critical, 0 high, 15 moderate |
| `env-inventory --check` | exit 1 | exit 0 |
| Vitest files | 8 failed / 470 passed / 5 skipped | 7 failed / 486 passed / 5 skipped |
| Vitest tests | 8 failed / 4,337 passed / 66 skipped | 7 failed / 4,419 passed / 66 skipped / 1 todo |
| New failures | n/a | none (all 7 failing tests are in the baseline list, by name) |
| Contracts (`npm run test:contracts`) | not run at baseline | exit 0 (89 passing) |
| Build (`npm run build`) | not run at baseline | exit 0 (next build; middleware 148 kB). XMTP SDK 8 absence: no file in .next/static contains 'browser-sdk@8' or '8.0.0-rc'; the wasm filename is the same in 5.x and 8.0.0, so it is not a usable marker (partial evidence) |

Gates at the stack tip (exit codes): `check-forbidden-copy` 0, `forbidden-patterns` 0, `pin-artifacts --check` 0, `check-artifact-sources` 0, `vendor-oxide --check` 0, `check-sdk-single-version` 0, `env-inventory --check` 0, `check-traceability` 0. Frozen-file check `git diff --stat 6aa7d808e..HEAD -- keys.ts passkey.ts contracts/aztec vendor/oxide legal.ts legalEntity.ts deployments/aztec-mainnet.json artifact-pins.ts check-forbidden-copy.mjs forbidden-patterns.mjs`: empty. No diff to `lib/protocol/fees.ts`, `lib/access/ethereum-wallet.ts`, `lib/personhood/config.ts` or `lib/beta`.

The 15 moderate advisories, all on runtime dependencies, none with a non-major fix: `@ledgerhq/devices`, `@ledgerhq/hw-transport`, `@ledgerhq/hw-transport-webhid`, `@rainbow-me/rainbowkit`, `@reown/appkit`, `@reown/appkit-adapter-wagmi`, `@vanilla-extract/css`, `@walletconnect/ethereum-provider`, `bullmq`, `cheerio`, `cheerio-select`, `css-select`, `css-what`, `pm2`, `semver`. Action: none before launch (major bumps); triage after launch.

## Landing changes

`a98755cf7`: foil, lavender and gold lights, conic stage glow, chip glow, NFC rings, scan bar and the infinite pulse removed with their keyframes; `AmbientField` is static and no longer a client component; active step is ink. `4b0256346`: AA contrast (table in `docs/design/tokens.md`), focus ring keeps shape and is white on the dark panel, mono uses IBM Plex Mono. `11a390632`: Trust column with BN254 and Oxide, Post-quantum plan, ZKPassport; Risk disclosure and Content policy in the legal row. Screenshots: not taken (Playwright not installed). Visual check pending, Elena QA: 1440x900, 1280x720, 768x1024, 390x844 and widths 900 and 951; no horizontal scroll; the identity stage on scroll; focus ring on the closing panel; `/status` background.

## Docs pages changed

`/docs/changelog`, `/docs/protocol` (contracts card, Studio card and section 8), `/docs/getting-started`, `/docs/guide`, `/docs/company`, `/docs/developers`, `/docs/ledger-chat` (repository links). README, `docs/design/tokens.md`.

## Strings that need native review (machine-translated es/de/ru/zh)

- Interface: "Before 31 December", "1 day left", "{days} days left", the R6 wallet warning sentence; "Payment sent. Chat notice pending." and the abandoned-notice sentence; "For support: version, network and recent error codes. No keys, amounts or addresses.", "Copy diagnostics"; "BN254 and Oxide".
- Docs: the two protocol card strings; 19 changelog entries and 2 release titles; the getting-started wallet-account paragraph; the guide payments sentence and the shortened appearance paragraph; the Studio closure paragraph.

## Debt (plan only)

- `@ts-nocheck` (5): `app/api/auth/passkey/generate-options/route.ts`, `components/chat/BurnTimerSheet.tsx`, `components/zk/ZkSequencerDashboard.tsx`, `lib/aztec/client.ts`, `lib/settings-validation.ts`. `@ts-ignore` (16): 6 in `app/api`, 3 `lib/blockchain`, 3 `lib/audit`, 2 `components/AppContext.tsx`, 1 `lib/auth.ts`, 1 `components/landing`. `prisma as any` (256): 93 `app/api/chat`, 63 `app/api/forum`, the rest spread. None fixed in this pass: none was trivial with test coverage.
- `ignoreDuringBuilds` / `ignoreBuildErrors`: tsc is at 0 errors, so step 1 is to drop `ignoreBuildErrors` on a branch and run the build; step 2 runs `next lint` and fixes or scopes its errors before dropping `ignoreDuringBuilds`. Not before launch.
- `MORALIS_API_KEY` dummy (`next.config.js`): `lib/blockchain/MoralisService` is imported by `app/api/network/ledger/market/history/route.ts`; kept until a build without it is proven.
- Sandbox image `6.0.0-rc.1` in `docker-compose.yml`: unchanged (no Docker here).

## Commit stack

| SHA | Commit |
|---|---|
| `6aa7d808e` | chore(baseline): 21 Dec verified pass (docs/audit/VERIFICATION_2026-12-21.md) |
| `ae96caf81` | docs(audit): open deep-pass checkpoint |
| `c1947e311` | test(access): R6 boundary and middleware decision at the cutoff |
| `d33948a52` | feat(access): risk-weighted R6 banner on /wallet; day count in chat notice |
| `a6487a54a` | refactor(prover): shared ref-counted proving wake lock |
| `0d5c92f12` | feat(wallet): hold wake lock across send/shield/unshield/deploy; reconcile |
| `0237077ea` | feat(payments): per-account notice outbox with lease and retry |
| `ce058b660` | fix(errors): harden catalog and allowlist diagnostics |
| `d853b5a0d` | feat(errors): catalog fallback in humanError; Copy diagnostics |
| `6f1c41f7f` | fix(seo): truthful landing metadata and JSON-LD |
| `8ef42ea22` | docs(site): canonical repo slug and protocol links (+ i18n) |
| `04b7e3acf` | chore(deps): vite 6.4.6 (GHSA-p4f5-76q4-ffq7) |
| `bcf353d47` | chore(env): regenerate .env.example (operator review) |
| `ec7644422` | fix(security): ID-02 geofence trusts x-vercel-ip-country only on Vercel |
| `f9816ecb1` | fix(security): ID-04 new-verification brake fails closed when the count is unreadable |
| `fdbe959d0` | docs(audit): CONTRACT_INVARIANTS_2026-12 (closes D-5 invariant list) |
| `cb074378d` | docs(audit): deep-pass checkpoint after Stage 3 (findings A-D, triage, E-matrix) |
| `a98755cf7` | style(landing): remove decorative effects and their animation loop |
| `4b0256346` | fix(a11y): --hl-ink-3 to --ledger-n-600 for AA contrast; landing contrast and focus |
| `11a390632` | feat(footer): evidence links and rebalanced columns |
| `727444e66` | docs(changelog): 5-6 Dec and 8-13 Dec 2026, from commits on main |
| `6df73e032` | docs(design): tokens.md specification extracted from the CSS |
| `75ec654b2` | docs(readme): sourced mainnet evidence table, cap and derivation sources, G7 caveat, no emoji |
| `07c346fab` | docs(site): stale facts on Ethereum-wallet accounts, Alpha contracts and Ledger Studio (+ i18n) |
| `45c6da7b3` | docs(design)+test: E-703 root-signature migration and characterisation; E-110 username grace |
| `c4615307b` | chore(bench): E-1007 synthetic sender bookkeeping benchmark and eviction policy |
| `06b872f29` | docs(ecosystem): oxide-browser-verify kit |
| `ee5a57da5` | feat(xmtp-v8): single-tab lock for the SDK 8 client (M3, behind the flag) |
| `c9a4dc843` | (branch `claude/retire-routes-proposal`) chore(security): retire eight zero-caller routes (PROPOSAL, PENDING THE OPERATOR) |

The report commit that follows this table is the stack tip.

## Remaining blockers

H1-H6 and the operator items in `VERIFICATION_2026-12-21.md` section 4; R8 Level 2 (no independent-people payment archived); Forum #8702 edit; OD-8 legal copy; B3/B4 answers from Aztec Labs; ID-01 policy; OX-01 policy; route retirement; `.env.example` review; native review of new strings.
