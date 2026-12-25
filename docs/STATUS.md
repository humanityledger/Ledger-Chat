# Ledger Chat — Protocol Status
**Current status: live on Aztec Alpha (mainnet) with a cap per payment; no external audit.** The first private payment from Ledger Chat on Aztec Alpha, 14 November 2026: transfer `0x1eb2bb76…40a5` in L2 block 29012 (the test token `0x1f49571a…24e5` deployed in block 28992), confirmed by the mainnet preflight run 43583640304. Network fees: each account pays its own (Fee Juice it bridges, or a contact pays through a fee link); Ledger Chat sponsors no fee, by product decision of 15 November 2026. The code is open source, MIT OR Apache-2.0.
**Last updated: 23 December 2026.** The engineering plan and the component-by-component state table live in [`docs/zk/MASTER_PROMPT.md`](zk/MASTER_PROMPT.md); this file summarises them and must not claim more.

**Delta 23 December 2026 (design, documents, name).**
- The app, the site and `/docs` carry the published design system of Aztec Network: paper, ink and one lime, Martel and Geist served from our own site (`docs/design/BRAND.md`, `app/ledger-tokens.css`, `app/brand.css`, `scripts/brand/`). Aztec's wordmark is shown since 23 December 2026 by the operator's decision (`public/brand/README.md`). No logic of the wallet, the identity or the payments changed.
- The operator's name left the documents and the code. It stays where the law or a checksum needs it: `lib/constants/legalEntity.ts` (the legal notice and the terms read it from there), one translated summary of the terms, two applied migrations and comments inside the compiled Aztec contracts. CI checks it.
- Gifts, first edition: free, three a day for each account, kept on our server and not on a blockchain (`docs/gifts/README.md`, `docs/audit/VERIFICATION_2026-12-23_FREE_GIFTS.md`). `deployments/gifts.json` keeps `enabled: false` and `audit: null`.
- Chat waves 57 to 68: files and links of a chat, link previews off, multi-select, folders, a notice when a contact changes device, threads, and the history carried between one's own devices.

**Delta 22 December 2026 (communities, agent, wallet, Overlap).**
- Public communities are open to everyone and are not end-to-end encrypted: our server stores their posts, and the app says so before you create one and inside each one. Private communities stay in MLS groups.
- An AI agent is linked with a code or a QR and approved on the phone (`ledgerchat-agent` 3.3.0). It installs from `ledgerchat.org/agent/computer`, without npm.
- Internal wallet review (`docs/audit/WALLET_2026-12-22.md`): the cap per payment on every screen, a check of who signed, limited payer links, and the server key derivation deleted. It is not an external audit.
- 309 retired API handlers were deleted, and every remaining route is tested without a session.
- Overlap, a free game, at `/play` (`docs/launch/OVERLAP.md`).

**Delta 18 December 2026 (chat first).** In production since that day: anyone can open an account with a passkey and chat, call and join communities. ZKPassport is asked for the verified seal, to join a payments beta and to send cUSDC (`docs/design/CHAT_WITHOUT_DOCUMENT.md`).

**Delta 21 December 2026 (coherence pass & Aztec Apps pack).**
- Canonical GitHub slug unified to `humanityledger/Ledger-Chat`; `docs/CLAUDE_OPUS_MASTER_PROMPT.md` marked obsolete in `docs/audit/START_HERE.md` §7; conference docs (`demo-script.md`, `corrections.md`, `talk-1h-deck.md`, `rehearsal-notes.md`) updated to remove false audit-readiness phrasing, align BN254 with the 6 Dec 2026 Ethereum Foundation warning, and mark k6 50k as unverified target.
- `scripts/check-forbidden-copy.mjs` strengthened against false Spanish/English audit-readiness phrases.
- Oxide pilot (`oxide.stage: "spike"`, 7 Dec 2026 full mainnet cycle in L2 blocks `82317`/`82366`), R6 Option B (`ethereumExitsOnly` after `2026-12-31T23:59:59Z`), Activity persistence (`MAX_ACTIVITY = 2000`) + A-06 balance-delta detection, and XMTP staging `8.0.0-rc5` reflected across `README.md`, `TRUST.md`, `START_HERE.md`, and `EVALUATION_DOSSIER.md`.
- R8 Level 2 template prepared at [`docs/alpha/R8_LEVEL2_RECORD.md`](alpha/R8_LEVEL2_RECORD.md) (no hash fabricated; awaits the operator's archived hashes & consent).
- Complete Aztec Apps / Forum / Grant / Signal / X pack prepared under [`docs/aztec-listing/`](aztec-listing/).

**Delta 4 December 2026 (integrity pass).** Supply chain:
- every GitHub Action is pinned by commit SHA (the SLSA generator keeps its tag, as it requires);
- the required CI job installs with `--ignore-scripts`;
- the lockfile holds registry packages only, with sha512 integrity;
- the SLSA release now signs the real subjects (source archive, aztec-nr artifacts checked against their pins, lockfile, CycloneDX SBOM) instead of the template's placeholders;
- `/api/security/integrity` publishes the full commit of the running build.

Guard: `test/unit/security/supply-chain-pins.test.ts`.

Value path:
- each transaction re-reads the node identity before proving and stops if the network changed;
- the PortalToken description fetched at run time is used only if its SHA-256 matches the pin (`lib/aztec/wallet/integrity-guards.ts`);
- personal limits that were saved but cannot be read mean receive-only.

Guard: `test/unit/security/value-path-fail-closed.test.ts`.

G7 v3, proof that a contact can read what is sent to their address: connected to the chat and to payments, and off (`docs/aztec/G7_V3_IVSK_POSSESSION.md`). Not reviewed outside the team.

Post-quantum:
- our ML-KEM-768 matches every ML-KEM-768 vector in NIST ACVP;
- a weekly job re-verifies both hybrid layers;
- `lib/security/crypto-formats.ts` registers the algorithm and version identifiers of every format we define.

Server: 21 handlers with no caller answer 410. Residual risks: `docs/security/RESIDUAL_RISKS_2026-12-04.md`.

Not done here:
- R8 with two people, and passkeys on a real device: both need people and devices;
- Docker base image digest: needs registry access;
- the `npm audit` highs;
- legacy posts: an operator decision.

**Delta 25 November 2026 (dashboard, second version).** `ledgerchat.org/dashboard` (`components/dashboard/`, `lib/dashboard/`, linked from the landing's navigation) shows one account's private balances, payments, totals per token, counterparties, a 90-day chart, alerts when there are any, the private node and the network, Fee Juice and, on request, counts from the messaging database. It is all computed in the browser from the private wallet (PXE) and the records the browser keeps; every section names its source (this device, private node, public chain). The way in is one screen per situation: sign in (returns to the dashboard), connect or switch to the wallet of the signed-in account (named in full), open the private wallet with one signature, or straight in when it is already open for that account; only that account's wallet gets through, and a wallet opened in the tab for another account is never shown. Three live sources (node every 15 s, notes sync every 60 s, Fee Juice every 60 s on Alpha) are calls into the wallet already running in the tab: they pause while hidden or offline, read at once on return, retry with a growing delay up to five minutes, keep the last value with its age, and never read while a transaction is being proven (`lib/dashboard/live.ts`). The dashboard code makes no network call (`test/unit/dashboard/privacy.test.ts`); made-up data exists only behind `?example=1`, through `lib/dashboard/sources.ts`, labelled above every section (`test/unit/dashboard/real-data.test.ts`); the visual rules (white, black, greys, no motion, radius, shadow, icon or spinner) are tested (`test/unit/dashboard/visual-rules.test.ts`). State: **real in tests and in a headless Chrome run with stand-ins** (desktop 1280 px and phone 390 px, 25 scenarios, no overflow, no animation, no page error); **not yet** tried on a physical iPhone or Android phone, with a real Alpha wallet, or through `next build` here (CI). Agreements stay in the chat. Ways in, sources, live connection points, limits and the serviceability table: `docs/DASHBOARD.md`.

**Delta 25 November 2026 (legacy communities read-only).** Communities made before 24 November 2026 keep their posts in PostgreSQL, readable by our server. They are now read-only (`lib/communities/legacy.ts`): every route that wrote a post or a system notice for them answers 410 `COMMUNITY_LEGACY_READ_ONLY` or skips the notice, and writes nothing; old posts stay readable by members, nothing is deleted, moved or copied. The screen replaces the composer with a notice that says why. An owner or admin can re-create the community on MLS once; the old one then points to it (`Community.successorId`, migration `20261125140000_community_successor`, additive), and each member chooses whether to join it (`POST /api/chat/communities/join` with `fromCommunityId`); nobody is added for them. A community without an MLS group is no longer created (409 `MLS_REQUIRED`): before, a creator whose XMTP client was not ready got a server-readable community. Rollback: `COMMUNITY_LEGACY_READONLY=off`, or `COMMUNITY_MLS_NEW=off`, reopens legacy communities. Guard: `test/unit/communities/legacy-read-only.test.ts`. State: **real in tests** (route tests with a mocked database); not yet tried on a device with two accounts. Not done: old posts are not exported for members nor deleted from the server; that needs a decision from the operator, since deleting is irreversible. Community apps (`CommunityApp`, `CommunityAppEntry`) were removed on 3 December 2026; until then they stayed server-readable and outside this change.

**Delta 25 November 2026 (standalone circuits retired; Path A only).** The standalone Noir circuits v1 and v2 (escrow, identity, streams, `hl_lib`), their Node and Web Worker prover, the off-chain verifier, the VK registry contract (never deployed) and their tests moved from `circuits/`, `lib/zk/`, `lib/aztec/verifier.ts` and `test/` to `archive/standalone-circuits/`, with a README that keeps ZK-01 to ZK-07 written down next to where each concern lives in the aztec-nr contracts. Nothing in the product, `tsconfig`, Vitest or any workflow reaches the archive (guard: `test/unit/aztec/artifact-pins.test.ts`; the workflow "Noir circuits" was removed). Value on Aztec moves only through the aztec-nr contracts in `contracts/aztec/` and the standard Token. `/api/security/integrity` now publishes those contracts with the SHA-256 of each committed artifact (`lib/aztec/artifact-pins.ts`, generated by `scripts/aztec/pin-artifacts.mjs`, `--check` in CI) and lists the circuits as retired. This closes ZK-01 to ZK-07 as findings about reachable code; it does not certify the aztec-nr contracts, which keep their internal review (AZ-01 to AZ-23) and no external audit. Their artifacts are compiled with Noir 1.0.0-rc.3.

**Delta 25 November 2026 (external audit, documentation).** Corrected on 8 December 2026: this entry said that an external audit had started, and none has; no auditor is engaged. Until a report is published (it will be linked from `/docs/audits` in full), nothing in this repository is externally audited, and every "no external audit" statement below still holds. The public documentation under `/docs` was checked against the code on this date: email sign in is gone (routes answer 410), attachments are encrypted in the browser (`lib/chat/remote-attachment.ts`), new communities are MLS groups, call signalling runs on the Ledger Relay with the public PeerJS cloud only as fallback, TURN is Cloudflare's. The changelog and blog pages, which rendered empty, list their entries again. The legal pages (`lib/docs/pages/legal.ts`) were not changed: by OD-8 agents do not write legal texts, and their open corrections are listed for the operator in `docs/LEGAL_REVIEW_25NOV.md`.

**Delta 24 November 2026 (chat, calls, wallet, languages, CI).** Replies in a chat filed under an XMTP inbox or conversation id no longer fail ("Not sent"); failed messages get Retry. Camera video: 720p30 up to 2.5 Mbps, balanced degradation; data saver 360p15, 0.5 Mbps. Private wallet redesigned (light, minimal; no flow or call changed; guard `test/unit/aztec/wallet-minimal.test.ts`). Five languages (en, es, ru, de, zh) through `lib/i18n`; English is the source text. `package-lock.json` gained `@alejoamiras/private-fee-juice`, so `npm ci` and the four required checks run again; nineteen stale tests were rewritten to check the code; three public build arguments reach the Docker build. `/docs/*` returned 500 for about seven hours after the i18n merge (a server component reached `useT()`); fixed in #275, guarded by `test/unit/i18n/rsc-boundary.test.ts`.

**Delta 24 November 2026 (communities).** New communities start on MLS when the creator's XMTP client is ready: it makes the first channel's group (creator only) and the server stores only its id (`app/api/chat/communities/route.ts`, `COMMUNITY_MLS_NEW=off` switches it back). Any member's client adds people who joined while no admin was online; only an admin's client removes. Existing communities are not migrated and stay server-readable; the schema default stays false. AC-03 (removed member reads nothing new) is checked with two real XMTP clients in the R8 two-browser workflow.

**Delta 24 November 2026 (private fees).** Written, off by default: payments on Alpha can pay their network fee through the shared PrivateFPC recommended by the Aztec documentation (npm `@alejoamiras/private-fee-juice`, no operator, never deployed), so the public fee payer is that contract and not the person's account. Gated on the node running Aztec 6.0.0 and on simulated gas limits with a client-side ceiling. Switch: `NEXT_PUBLIC_AZTEC_PRIVATE_FEES=on`. Not tried on Alpha yet; the procedure is `docs/PRIVATE_FEES.md`.

**Delta 18 November 2026 (operator decisions, signed by the operator; `docs/alpha/OPERATOR_DECISIONS.md`).**

- **Fees, option A.** D-1 to D-5 in `docs/protocol/FEE_CONTRACT_SPEC.md` are the technical base for after the alpha. They are not confirmed for charging. The spec now says the same as this file.
- **Closed alpha.** It charges no protocol fee (OD-7). Its classes accept at most 100 test tokens per escrow and per stream, fixed in bytecode (OD-2). Wave 1 is escrow and streams on Aztec Alpha with the test token, for at most 20 testers invited by the operator. The Ethereum portal is wave 2, after an external review.
- **Status of those classes.** They are recompiled by CI and not deployed. Agreements on Alpha stay refused until the `closedAlpha` gate and a recorded deployment exist. `"audit"` stays `null`.
- **Retired** (B-3): HumanityIdentityRegistry and StudioProvenance. LedgerDeadmanSwitch is out of the deploy script.
- **Q8 and M3.** Private fee payment, if it comes, uses an FPC operated by Aztec or the community, never one of ours.

**Delta 16 November 2026.** The fee sentence above is unchanged: no sponsorship, no fee contract (Phase 0 only; D-1–D-5 in `docs/protocol/FEE_CONTRACT_SPEC.md` are not confirmed). Questions Q1–Q10 in `docs/AZTEC_DECISIONS.md` stay OPEN. `communityMls` still defaults to false. A community with that flag set gets 410 from the post routes and no new post row; every existing community is unchanged and still server-readable. The package for Aztec Labs is `docs/AZTEC_FOUNDATION_DOSSIER.md` (section 0). On Safari and Chrome, `/connect` can offer a tap to `https://link.metamask.io/dapp/ledgerchat.org` (`docs/CONNECT.md`). That does not change SIWE or Aztec proving.

> Earlier versions of this file described "full production circuits", "audited timelocked infrastructure" and RFC 9420 conformance proven by our own tests. Those statements were not supported by the code and were withdrawn on 3 November 2026.

---

## 1. State by area

| Area | State | Evidence | Limit |
|---|---|---|---|
| Private payments (Aztec wallet) | Real on Aztec Alpha (first private payment 14 Nov 2026, L2 block 29012) and on testnet | `lib/aztec/wallet/`, `npm run test:aztec:e2e` | Needs the testnet token and faucet configuration (task R-15) |
| Direct messages | Real, provided by XMTP v3 (MLS) | XMTP browser SDK 5.2.0 | We do not implement MLS ourselves. A message XMTP cannot deliver can go through our server readable, labelled on both sides |
| Attachments | Encrypted in the browser (AES-256-GCM, HKDF-SHA256, fresh secret per file); only ciphertext is uploaded to R2; key inside the XMTP message | `lib/chat/remote-attachment.ts`, `lib/chat/send-attachment.ts`, `app/api/chat/attachments/route.ts` | Not wire compatible with other XMTP apps (sent as a Ledger Chat text message) |
| Translations | English, Spanish, Russian, German, Chinese for the website and the chat (`lib/i18n`, cookie `hl_locale`) | `test/unit/i18n/` | English is the source text; legal pages stay in English |
| Community posts | New communities (since 24 Nov 2026): the creator's client makes the first channel's XMTP MLS group; our server stores only the group id and the post route answers 410. Without a group the community is not created (since 25 Nov). Communities created before: read-only since 25 Nov 2026; their old posts stay readable by our server, no new post is stored; an admin can re-create one on MLS and members choose to follow | `app/api/chat/communities/route.ts`; post routes; `lib/communities/legacy.ts`; `test/communities/r17-acceptance.test.ts`; `test/unit/communities/legacy-read-only.test.ts` | Old rows are not deleted, migrated or exported. AC-03 (removed member reads nothing new) is checked in the R8 two-browser workflow. Plan: `docs/communities/MLS_MIGRATION.md` |
| Standalone circuits v1 and v2 (`archive/standalone-circuits`) | Retired on 25 November 2026. Not built, proved, verified or tested anywhere; the product, `tsconfig`, Vitest and every workflow leave the archive out (guard: `test/unit/aztec/artifact-pins.test.ts`). Value on Aztec moves only through the aztec-nr contracts and the standard Token | `archive/standalone-circuits/README.md`, `lib/aztec/artifact-pins.ts`, `/api/security/integrity` | Known soundness issues ZK-01 to ZK-07 stay written down in the archive README; the aztec-nr contracts that replace them have no external audit |
| aztec-nr contracts (`contracts/aztec/`) | Compile with Aztec 6.0.0 and pass 55 TXE tests in CI (escrow 13, identity 20, streams 22); escrow, stream (with sender cancel) and identity claims ran end to end on testnet | `docs/zk/AZTEC_CONTRACTS_REVIEW.md`, workflows "Aztec contracts", "Aztec escrow e2e (testnet)", "Aztec testnet deployments" | The first keyless instances are do-not-use |
| Private agreements in the chat (`components/chat/AgreementCard.tsx`, `AgreementComposer.tsx`, `lib/aztec/chat-agreements.ts`) | Escrow and payment stream from a direct conversation on the Aztec test network: address sharing with trust on first use, verify and accept against the contract's stored note, claim, refund, withdraw, cancel | `docs/chat/AGREEMENTS.md`; unit tests in `test/unit/aztec/`; the library underneath ran on testnet (run 42030688268) | No recorded two-account browser session yet; the pinned address is not a proof of control |
| Private wallet passkeys (`lib/aztec/wallet/passkey.ts`) | In code: a WebAuthn passkey with PRF wraps the account root; any enrolled passkey opens the same account; encrypted records on the device and in the backup (`/api/aztec/passkeys`) | `test/unit/aztec/passkey.test.ts` (simulated PRF authenticator); `docs/ACCOUNT_MODEL.md` | Not tried on a real authenticator; the backup migration is not applied; the signing key is still derived in the browser (passkey-signed accounts deferred, §4). Hardened 17 Nov: root must recover to the account (`assertRootOwner`), device records win over the backup, rpId `ledgerchat.org` |
| G7 peer binding, scheme v2 | In code: proofs name the Aztec network; on Alpha value moves only on a v2 proof for this network, re-verified each time | `test/unit/aztec/peer-binding-network.test.ts`, `test/unit/aztec/peer-binding.test.ts` | Trust on first use; signing key, not nullifier key; no two-browser run (R8). Viewing-key possession: v3 draft, off (`docs/aztec/G7_V3_IVSK_POSSESSION.md`) |
| Portal and receiver addresses (`contracts/portal`, `contracts/aztec/portal_token`, `lib/portal`) | Written: L1 portal for DAI, USDC, USDT and WETH/ETH with caps, pause, timelock and sunset; receiver clones with CREATE2 addresses and rescue; private Aztec token-bridge with no public supply; wallet UI behind an unset config | `test/portal/HLPortal.test.ts` (Hardhat, CI), `contracts/aztec/portal_token/src/test.nr` (TXE, CI), `test/unit/portal/*`; `docs/PORTAL.md`, `docs/RECEIVER_ADDRESSES.md` | Not deployed anywhere; not audited; claim fee payer public until Module 3; withdrawals public by design; since 25 Nov the wallet finishes a withdrawal itself (Outbox proof from the node, `lib/portal/outbox.ts`); test-network deployment is the workflow `portal-testnet.yml`. Hardened 17 Nov: canonical mainnet tokens and network pairing in the config, `portal_address()` checked before proving, claims and withdrawals allowed in exits-only |
| Sign-in (SIWE at `/connect`) | Real: sealed single-use nonce, any EVM chain, www/apex domain, ERC-1271/6492 wallets | `test/auth/siwe-routes.test.ts` (real route handlers and signatures) | Needs `NEXT_PUBLIC_APP_URL` or `NEXT_PUBLIC_DOMAIN` set in production |
| Aztec Alpha (mainnet) | The test token deployed (L2 block 28992); first private payment from Ledger Chat in L2 block 29012; weekly preflight checks node, L1 chain 1 and our records | Workflow "Aztec mainnet preflight" (run 43583640304); `deployments/aztec-mainnet.json` (`firstPrivatePayment`) | Not audited; cap per payment; no fee contract yet (launch condition 1) |
| L1 contracts | Local tests; not audited, not deployed to mainnet. TimeLockVault adversarial file: 9/9 on 15 November 2026, recorded in `docs/UPGRADE_LOG.md` (session 4). That run is not an external audit | `npm run test:contracts` | `ZKIdentityRegistry.verifyCredential` reverts until a verifier exists |

---

## 2. Gap register of the retired standalone circuits (archive/standalone-circuits/circuits/CONSTRAINT_COMPLETENESS.md)

Kept as a record. These circuits were retired on 25 November 2026 and nothing uses them.

| Gap | v1 | v2 | Notes |
|---|---|---|---|
| G1 recipient key not a checked curve point | Open | Not applicable: parties are key hashes | Client-side Grumpkin check in `lib/aztec/grumpkin.ts` |
| G2 sanction set hard-coded | Open | Closed in `identity_v2`: committed list + non-membership | Bounded list of 16 entries (option B); sparse tree is option A |
| G3 Merkle depth 1 | Open | Closed in `identity_v2`: depth 32 | |
| G4 streams overflow | Closed (rate bound) | Closed; accrual in u128 | |
| G5 Pedersen | Open | Closed: Poseidon2 with domain separators | Not checked against an Aztec test vector |
| G6 Noir ↔ ACIR equivalence | Committed ACIR equals a fresh compile (CI) | v2 compiled in CI | No formal equivalence proof |

---

## 3. Acceptance criteria (A1–A7)

* **A1 (Private state end-to-end)**: **SATISFIED**
  - `npm run test:aztec:e2e` against Aztec testnet (needs the testnet configuration). Verified on 23 October 2026 from Node and a headless browser.
* **A2 (Messaging properties P1 & P2)**: **DELEGATED**
  - Provided by XMTP v3 (MLS). `test/mls_post_compromise.test.ts` models an MLS key schedule inside the test file and does not exercise the app, so it is not evidence for A2. Community posts are outside A2 until R-17.
* **A3 (EAF isolation P6)**: **RETIRED (community Apps removed on 2026-12-03)**: no third-party code runs in Ledger Chat any more.
* **A4 (L1 contracts)**: **SATISFIED** (local tests only; no external audit)
  - `npm run test:contracts`, `scripts/verify-l1-bytecode.ts` (a lint, not an audit).
* **A5 (Key custody P5)**: **SATISFIED**
  - `test/key_custody.test.ts` (unit tests of the key helpers).
* **A6 (Audit dossier)**: **SATISFIED**
  - `docs/AUDIT_DOSSIER.md` lists residual risks RISK-01 to RISK-05. It is an internal dossier, not an external audit.
* **A7 (Public claims)**: **SATISFIED**
  - `docs/TRACEABILITY_MATRIX.md` and `scripts/check-traceability.ts`, plus `scripts/check-forbidden-copy.mjs`.

## Not claimed

External audit, formal verification, quantum resistance, traffic-analysis protection, and an unqualified “ready for mainnet”. Capped payments on Aztec Alpha are a separate, narrower claim (the header of this file and `docs/AZTEC_FOUNDATION_DOSSIER.md` section 0).

---

## 4. Master Automated Verification Suite

Run all core invariant verification commands:

```bash
# 1. Key custody invariant P5 (Server compromise simulation)
npx vitest run test/key_custody.test.ts

# 2. MLS post-compromise security P2 (Epoch ratcheting)
npx vitest run test/mls_post_compromise.test.ts

# 3. aztec-nr artifact pins; standalone circuits retired
npx vitest run test/unit/aztec/artifact-pins.test.ts && node scripts/aztec/pin-artifacts.mjs --check

# 4. Aztec PXE zero simulation static verification
npx vitest run test/aztec_e2e_no_simulation.test.ts

# 5. Aztec PXE end-to-end proof & note verification pipeline on testnet (A1)
npm run test:aztec:e2e

# 7. L1 contract invariants & anti-backdoor suite (P4, A4)
$env:LOCALAPPDATA = "$PWD\.cache"; npx hardhat test test/contracts_invariants.test.ts

# 8. L1 bytecode & anti-backdoor static analysis
npx tsx scripts/verify-l1-bytecode.ts

# 9. Traceability matrix & status consistency verification (A7)
npx tsx scripts/check-traceability.ts

# 10. Fortification checklist verification suite (300 items / Lazarus defense)
npx vitest run test/fortification.test.ts

# 11. Property-based fuzzing suite (60,000 iterations)
npx vitest run test/property_fuzz.test.ts

# 12. Cryptographic primitives & general security scans
npm run test:crypto
npm run test:scan

# 13. Supply-chain security audit
npm audit

# 14. Sign-in routes (SIWE) with real signatures
npx vitest run test/auth/

# 15. aztec-nr contracts: compile and TXE tests (needs the Aztec 6.0.0 toolchain)
(cd contracts/aztec/test_token && aztec compile)
for c in escrow identity streams; do (cd contracts/aztec/$c && aztec compile && aztec test); done

# 16. L1 contracts including the VK registry
npm run test:contracts
```

---

## 5. Directive Closure Status (Sections 1–5)

> **Updated**: 2 November 2026

| Section | Item | Status | Artifact |
|---|---|---|---|
| 1.1 | Verification logs committed | ✅ DONE | `docs/verification-logs/` |
| 2.1 | Client-side VK hash assertion | RETIRED (25 Nov) with the standalone circuits; the aztec-nr artifacts are pinned instead | `archive/standalone-circuits/lib/aztec/verifier.ts`, `lib/aztec/artifact-pins.ts` |
| 2.1 | 60-second VK detectability | ❌ WITHDRAWN (3 Nov): there is no alert path; VK changes are caught by CI pins | `docs/VK_MONITORING.md` §1 |
| 2.2 | Proof generation benchmarks | ❌ WITHDRAWN (25 Dec): they were estimates for retired circuits. Sizes are measured, times are not | `docs/PROOF_BENCHMARKS.md`, `docs/circuits/GATES.md` |
| 2.3 | DEPRECATED/RETIRED VK client behavior | RETIRED (25 Nov) with the standalone circuits; the registry was never deployed | `archive/standalone-circuits/` |
| 2.4 | Sequencer censorship fallback | ✅ DONE | `docs/SEQUENCER_RESILIENCE.md` |
| 3.1 | `docs/AUDIT_SCOPE.md` | ✅ DONE | `docs/AUDIT_SCOPE.md` |
| 3.2 | SBOM generation command | ✅ DONE | `docs/SUPPLY_CHAIN.md` §3 |
| 3.3 | CSP report-only mode | ✅ DONE | `next.config.js` + `app/api/security/csp-report/route.ts` |
| 3.4 | `docs/INCIDENT_RESPONSE.md` | ✅ DONE | `docs/INCIDENT_RESPONSE.md` |
| 4.1 | Proof performance benchmarks (p50/p95) | ❌ NOT MEASURED (25 Dec): needs a phone; how to do it is written down | `docs/PROOF_BENCHMARKS.md` |
| 4.2 | Load test plan committed | ✅ DONE | `docs/LOAD_TEST_PLAN.md` |
| 4.3 | Observability metrics dashboard/list | ✅ DONE | `docs/OBSERVABILITY.md` |
| 4.4 | Multi-region/degradation topology | ✅ DONE | `docs/DEPLOYMENT_TOPOLOGY.md` |
| 5.1 | Academic CVD policy committed | ✅ DONE | `docs/BUG_BOUNTY.md` |
| 5.2 | Production gate in CONTRIBUTING.md | ✅ DONE | `CONTRIBUTING.md` §4 |
| 5.3 | Monthly review schedule | ✅ DONE | `docs/AUDIT_DOSSIER.md` (see below) |
