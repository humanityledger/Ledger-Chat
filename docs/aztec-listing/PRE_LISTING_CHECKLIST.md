# Pre-Listing Checklist — Aztec Apps (updated 23 December 2026)

## (A) Completed by Engineering Pass (Verify in `docs/audit/VERIFICATION_2026-12-21.md`)

- [x] Canonical GitHub URL unified to `https://github.com/humanityledger/Ledger-Chat` across README, docs, launch kit, and security page (+ i18n).
- [x] Conference scripts (`demo-script.md`, `corrections.md`, `talk-1h-deck.md`, `rehearsal-notes.md`) purged of false audit claims, BN254 `"128 bits"`, and unverified k6 50k claims.
- [x] `scripts/check-forbidden-copy.mjs` strengthened against false Spanish/English audit-readiness phrases.
- [x] `docs/CLAUDE_OPUS_MASTER_PROMPT.md` moved to obsolete history in `docs/audit/START_HERE.md` §7.
- [x] `docs/aztec/ASKS_FOR_AZTEC_LABS_2026-12.md` updated (`oxide.stage: "spike"`).
- [x] `docs/alpha/R8_LEVEL2_RECORD.md` template prepared (zero fabricated hashes).
- [x] P0/P1 client fixes implemented & tested: `E-404` (`probable` state in `paid-requests.ts`), `E-401b` (`payer-link.ts`), `E-501/502` (return Fee Juice link in `PaymentCard.tsx`), `E-111` (explicit unverified identity notice in `ZkMoneyModal.tsx`), `E-105` (standalone cUSDC beta notice in `WalletSheets.tsx`), `E-1005` (`lib/errors/catalog.ts`).
- [x] Ecosystem deliverables packaged: `docs/ecosystem/OXIDE_BROWSER_VERIFY_KIT.md`, `docs/outreach/AZTEC_STANDARDS_A06_RFC.md`, `docs/outreach/OXIDE_B4_AND_B3_ISSUE.md`, `docs/xmtp/STAGING_MVP_RUNBOOK.md`.
- [x] Design: the published design system of Aztec Network over the app, the site and `/docs` (`docs/design/BRAND.md`), 23 Dec 2026.
- [x] Complete `docs/aztec-listing/` submission & launch pack created.

## (B) The Operator Executes Manually (In This Exact Order — Personal Spend: \$0)

1. [ ] **TODAY — Forum `#8702`:** Edit post #1 to delete the false `"Peer Review"` line (`@zac-williamson`, `@koenmtb1`, `@spalladino`, `@jaosef`). Post [`FORUM_UPDATE.md`](FORUM_UPDATE.md) as Update VI.
2. [ ] **TODAY — Discord discipline:** Do not post complaints about airdrops or recognition in `#general`. Keep all public messages calm, technical, and evidence-first.
3. [ ] **Attach R8 Level 2 evidence (if ready):** Fill [`docs/alpha/R8_LEVEL2_RECORD.md`](../alpha/R8_LEVEL2_RECORD.md) with real A→B and B→A hashes, L2 blocks, devices, G7 confirmation, and written consent of both participants.
4. [ ] **Open the 3 upstream technical issues/RFCs:**
   - [`docs/outreach/ZKPASSPORT_SDK_ISSUE.md`](../outreach/ZKPASSPORT_SDK_ISSUE.md) → ZKPassport SDK repo.
   - [`docs/outreach/AZTEC_STANDARDS_A06_RFC.md`](../outreach/AZTEC_STANDARDS_A06_RFC.md) → `aztec-standards` repo.
   - [`docs/outreach/OXIDE_B4_AND_B3_ISSUE.md`](../outreach/OXIDE_B4_AND_B3_ISSUE.md) → `aztec-labs-eng/oxide` / forum.
5. [ ] **Merge & deploy** the verified PR (after reviewing the `VERIFICATION_2026-12-21.md` report, keeping `"audit": null` and `OD-8` legal proposal separate).
6. [ ] **Publish [`X_LAUNCH_THREAD.md`](X_LAUNCH_THREAD.md)** from `@humanityledger` (with clean screenshots — no private keys, no DOB, no invite codes).
7. [ ] **Send [`SIGNAL_TO_ZAC.md`](SIGNAL_TO_ZAC.md)** once steps 1 and 6 are live (paste the real X thread URL).
8. [ ] **Submit [`AZTEC_APPS_SUBMISSION.md`](AZTEC_APPS_SUBMISSION.md)** via `"Submit a Project"` on `https://aztec.network` (prepare 2 dedicated beta invite codes privately for reviewers — never commit them).
9. [ ] **Set `[BUDGET_BY_OPERATOR]` and post [`GRANT_RFGP_PROPOSAL.md`](GRANT_RFGP_PROPOSAL.md)** on `forum.aztec.network` (disclose NLnet `2027-01-04e` overlap honestly).
9b. [ ] **Tell them about the wordmark:** the site shows the Aztec wordmark ("Built on") since 23 Dec 2026, with the rules of aztec.network/media. Mention it in the listing conversation and record what they answer in [`public/brand/README.md`](../../public/brand/README.md).
10. [ ] **Before 31 Dec 2026:** Verify unverified wallet-only users see the `EthereumAccessNotice` countdown and that R6 Option B keeps `/wallet` open for withdrawals on `2027-01-01`.
11. [ ] **January 2027 University Talk:** Rehearse using updated `docs/conferences/demo-script.md` and `corrections.md`; optionally record the live 2-person R8 demo cleanly in 25 seconds.
12. [ ] **OD-8 Legal Decision:** Review [`docs/legal/PROPOSAL_2026-12-08_AUDIT.md`](../legal/PROPOSAL_2026-12-08_AUDIT.md) with counsel to remove the outdated November 25 audit-start sentences from `lib/docs/pages/legal.ts` lines 127 & 463 and remove `AUDIT_START_PENDING_COUNSEL` from `scripts/check-forbidden-copy.mjs`.
13. [ ] **10 unwired routes & `vite` critical dev-dep bump:** Decide on retiring the 9 zero-caller routes from `docs/audit/UNWIRED_ROUTES_2026-12-11.md` §5 and upgrading `vite` in devDependencies (test Vitest 5 compatibility first).
