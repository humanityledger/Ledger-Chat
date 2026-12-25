# Verification Report — 21 December 2026 (Aztec Apps Coherence & P0/P1 Pass)

- **Branch:** `claude/wallet-activity` (base HEAD `5d55c07ea`, changes uncommitted pending the operator's review; no push, merge, or PR opened)
- **Canonical GitHub remote:** `https://github.com/humanityledger/Ledger-Chat.git`
- **External audit status:** `null` (`deployments/aztec-mainnet.json`: `"audit": null`, no auditor engaged)
- **Real value / Alpha txs executed by agent:** **0**

## 1. Static & Automated Gate Results

| Gate | Command | Result |
|---|---|---|
| Forbidden copy | `node scripts/check-forbidden-copy.mjs` | **PASS** (`EXIT_COPY=0`) |
| Forbidden security patterns | `node scripts/forbidden-patterns.mjs` | **PASS** (`EXIT_PATTERNS=0`) |
| Aztec artifact pins | `node scripts/aztec/pin-artifacts.mjs --check` | **PASS** (after fixing Windows `\` path separator in `scripts/aztec/pin-artifacts.mjs:28`; all 6 SHA-256 hashes unchanged) |
| Artifact ↔ `.nr` sources | `node scripts/aztec/check-artifact-sources.mjs` | **PASS** (all 7 `.nr` == committed `.json`) |
| Oxide vendored files | `node scripts/aztec/vendor-oxide.mjs --check` | **PASS** (36 files match `VENDORED.json`, `zkmoney-public d3b7ea04361084e7112c195f3fdb63f83b689430`) |
| Single Aztec SDK | `node scripts/aztec/check-sdk-single-version.mjs` | **PASS** (`@aztec-labs/aztec.js 6.0.0`, 16 aliases) |
| Traceability | `npx tsx scripts/check-traceability.ts` | **PASS** (zero contradictions) |
| Targeted Vitest suite (58 files, 537 tests) | `payments`, `errors`, `beta`, `i18n`, `docs`, `access`, `bn254*`, `artifact-pins`, `oxide`, `xmtp/v8-client` | **PASS** after rewording meta-quotes + `EVALUATOR_GUIDE.md:25` (initial run: 535/537; remaining 2 re-verified green) |
| `env-inventory.mjs --check` | `node scripts/env-inventory.mjs --check` | **WARN** (`.env.example` reported stale; left untouched pending operator review) |
| `npm audit --json` | `npm audit --json` | **WARN** (`1 critical`: devDependency `vite` 4.0.0–6.4.5 RCE on network-exposed dev server; `15 moderate`; `0 high`) |
| TypeScript check (touched files) | `node node_modules/typescript/bin/tsc --noEmit` | **PASS** (0 errors on all touched files; `task-252` exit 0; note: `next.config.js` still carries `ignoreBuildErrors: true` & `ignoreDuringBuilds: true`) |
| Contract tests / `aztec test` / `next build` | Not re-run here | No file under `contracts/aztec/` or `contracts/portal/` was edited; `keys.ts` & `passkey.ts` untouched |

## 2. Incoherences Fixed (File → Before → After)

| File | Before | After |
|---|---|---|
| `docs/conferences/demo-script.md:31` | Contained false external-audit and production-readiness wording | Reflects Alpha early software, MIT OR Apache-2.0, `audit: null`, testnet/sandbox demo |
| `docs/conferences/corrections.md:11,27-29` | UltraHonk BN254 described as 128-bit classical; k6 50k `p95 < 300ms` & 400 MLS members stated as measured | Aligned with EF 6 Dec 2026 BN254 warning (`/docs/bn254`); k6 50k / MLS 400 marked unverified target (`B5`) |
| `docs/conferences/talk-1h-deck.md:8,48,65` | `488` vulnerable routes, imprecise `TokenContract.balance_of_private`, unqualified audit phrasing | `486` inventoried routes, real `noir-contracts.js` + AIP-20 `aztec-standards` classes, explicit `audit: null` |
| `docs/conferences/rehearsal-notes.md:12` | Outdated BN254 & PQ wording | Aligned with EF BN254 warning + TLS `X25519MLKEM768` & XMTP `X-Wing` |
| `docs/aztec/ASKS_FOR_AZTEC_LABS_2026-12.md:26,75` | `oxide.stage` listed as `evaluating`; A-06 said balance only | Updated to `spike` (7 Dec mainnet pilot blocks `82,317` / `82,366`); A-06 client mitigation noted |
| `docs/aztec/OXIDE_INTEGRATION.md:68,110` | Said note-spending payment had not been tried | Reflects 7 Dec real mainnet pilot cycle while keeping B3/B4/B8 open |
| `docs/audit/START_HERE.md` | Dated 25 Nov; missing obsolete `CLAUDE_OPUS_MASTER_PROMPT.md` | Dated 21 Dec with Dec 7/11–13/21 deltas; `docs/CLAUDE_OPUS_MASTER_PROMPT.md` added to §7 |
| `README.md`, `docs/QUICKSTART.md`, `docs/TRUST.md`, `SECURITY.md`, `docs/EVALUATION_DOSSIER.md`, `docs/STATUS.md`, `docs/AZTEC.md`, `docs/AZTEC_ALIGNMENT_AUDIT.md`, `launch/*.md`, `lib/docs/pages/security.ts`, `lib/i18n/docs/{de,es,ru,zh}.json` | Mixed `humanity-ledger` / `Humanity-Ledger` URLs; stale Nov 25/26 dates; missing Oxide/BN254/R6-B/XMTP/F1 updates | Unified to `https://github.com/humanityledger/Ledger-Chat`; dates & facts synced with runtime code; `audit: null` intact |
| `scripts/check-forbidden-copy.mjs` | Did not flag false Spanish/English audit-readiness phrases | Added `(?<!sin \|no \|ni )\bc[oó]digo auditado\b` and `\baudited and ready\b` |
| `scripts/aztec/pin-artifacts.mjs:28` | Emitted Windows `\` separators, causing false stale failure | Normalized to POSIX `/` (all 6 pinned SHA-256 hashes unchanged) |
| `lib/constants/links.ts`, `app/layout.tsx`, `app/api/stats/live/route.ts`, `components/landing/site/SiteLanding.tsx`, `components/landing/v2/LaunchSections.tsx`, `lib/landing/content.ts` | Pointed to `humanityledger/Humanity-Ledger` / `humanity-ledger` | Unified to `https://github.com/humanityledger/Ledger-Chat` |
| `components/docs/v2/route.tsx:12-27` | Missing explicit `twitter` card & `openGraph.url` on `/docs/*` pages (so X fell back to generic root card for `/docs/bn254`) | Added `openGraph.url: page.href` and explicit `twitter: { card: "summary_large_image", title, description, site, creator }` |
| `docs/alpha/R8_LEVEL2_RECORD.md`, `docs/aztec-listing/X_LAUNCH_THREAD.md` | Had Spanish markers (`PENDIENTE`, Spanish summary) and two tweets > 280 chars | 100% pure English; all tweets verified ≤ 278 chars; added Wave 1b (G7), Wave 2, LinkedIn, Show HN & reply playbook |

## 3. P0/P1 Product & Test Closures

- **E-404 (`lib/payments/paid-requests.ts`, `components/chat/PaymentRequestCard.tsx`):** Added `'probable'` settlement state + `probableReceive()` + `confirmProbableRequest()` using `hl.payments.paidRequests.confirmed.v1` (survives sign-out under existing prefix). Test: `test/unit/payments/probable-request.test.ts`.
- **E-401b (`lib/payments/payer-link.ts`, `components/zk/wallet/WalletSheets.tsx`, `components/zk/ZkWalletPanel.tsx`):** Pure payer share-link helper (`?payer=0x…`, validated, no self-link, no amounts/PII) + copy button on settled `SendFlow` + hint in `ReceiveView` + automatic `ensureSender()` registration & query-param strip when `/wallet?payer=0x…` opens ready. Test: `test/unit/payments/payer-link.test.ts`.
- **E-501 / E-502 (`components/chat/PaymentCard.tsx`):** When a receiver opens a received/included Alpha payment with `feeJuice.balance === 0n`, shows `"To pay back, you need Fee Juice."` + 1-tap `feeRequestLink()` copy button. Existing `rememberPaidRequest` test contract preserved.
- **E-111 (`components/chat/ZkMoneyModal.tsx`):** Queries existing authenticated `GET /api/personhood/names?a=<peerAddress>` and shows explicit amber notice if the peer has not completed ZKPassport verification.
- **E-105 (`components/zk/wallet/WalletSheets.tsx`):** Explicit cUSDC closed-beta recipient notice in standalone `SendFlow`.
- **E-1005 (`lib/errors/catalog.ts`):** Single zero-jargon error catalog + secret-free `formatSafeDiagnostics()`. Test: `test/unit/errors/catalog.test.ts`.
- **i18n parity:** All 10 new `tr(...)` keys added to `lib/i18n/messages/{es,de,ru,zh}.json` (6,158 keys each; machine translations pending native review).
- **Already present in checkout (confirmed, not duplicated):** `E-412` (`requestNamedInHistory` in `LedgerChatV2.tsx:1141` & `ZkMoneyModal.tsx:136–137`), `R6 Option B` (`ethereumExitsOnly` in `lib/access/ethereum-wallet.ts`), `F1` + Activity persistence (`MAX_ACTIVITY = 2000` in `lib/aztec/wallet/history.ts`), `XMTP v8` tree-shaken loader (`lib/xmtp/v8/load.ts`).

## 4. Open Items & Human Blockers (`H1–H6` / Operator Decisions)

1. **Forum `#8702` (CRITICAL TODAY):** The operator must edit post #1 to remove the false `"Peer Review"` line naming 4 Aztec Labs contributors, then publish `docs/aztec-listing/FORUM_UPDATE.md`.
2. **R8 Level 2 Evidence:** Template ready at `docs/alpha/R8_LEVEL2_RECORD.md` — **no hashes invented**. Public docs stay strictly accurate until the operator supplies the 8 required fields (non-operator wallets, hashes, L2 blocks, devices, G7 confirmation, written consent).
3. **OD-8 Legal Proposal:** `lib/docs/pages/legal.ts` lines 127 & 463 untouched (apply with counsel per `docs/legal/PROPOSAL_2026-12-08_AUDIT.md`, then drop `AUDIT_START_PENDING_COUNSEL` from `check-forbidden-copy.mjs`).
4. **9 Zero-Caller Routes:** `UNWIRED_ROUTES_2026-12-11.md` §5 verified zero runtime callers (only `/api/studio/github/callback` appears in a comment); awaiting the operator's approval to add to `lib/security/retiredRoutes.ts`.
5. **Security / Config Debt:** `vite` critical dev-dep advisory (`npm audit`), `next.config.js:81` `dummy_moralis_key_to_pass_build`, `ignoreBuildErrors`/`ignoreDuringBuilds`, `docker-compose.yml:12` `6.0.0-rc.1` (A-07), the on-chain name of the test token (`renamePending: true`), `lib/payments/assets.ts:75` `CUSDC_GATES` (`onchain` vs `deployments/aztec-mainnet.json:96`), `docs/NLNET_DRAFT.md` status check, and `keys.ts` unnormalized `v`/`s` (§11.1).
6. **External Actions (Never Executed by Agent):** `docs/aztec-listing/{EVALUATOR_GUIDE,AZTEC_APPS_SUBMISSION,FORUM_UPDATE,GRANT_RFGP_PROPOSAL,SIGNAL_TO_ZAC,X_LAUNCH_THREAD,PRE_LISTING_CHECKLIST}.md`, `docs/ecosystem/OXIDE_BROWSER_VERIFY_KIT.md`, `docs/outreach/{ZKPASSPORT_SDK_ISSUE,AZTEC_STANDARDS_A06_RFC,OXIDE_B4_AND_B3_ISSUE}.md`, `docs/xmtp/STAGING_MVP_RUNBOOK.md`.
