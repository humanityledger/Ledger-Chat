# Draft Grant / Public-Good Proposal — Aztec Ecosystem Open-Source Kit

> **Status: DRAFT for the operator.** Do NOT post until forum thread `#8702` is corrected and `X_LAUNCH_THREAD.md` is live. Fill `[BUDGET_BY_OPERATOR]` before publishing. Never complain about airdrops — pitch reusable public goods with verifiable milestones.

## Title

`[Grant Proposal] Open-Source Browser Oxide Kit, G7 Address-Binding Standard, AIP-20 Receipt UX & External Audit for aztec-nr Primitives`

## Summary

Ledger Chat already runs in-browser Aztec 6.0.0 ("Tierra") private payments, ZKPassport anti-Sybil binding, and an independent Oxide (2-of-2 proof + AWS Nitro enclave) browser pilot verified on mainnet (blocks `82,317` / `82,366`). Rather than requesting funding for a closed consumer messenger, this proposal funds **four reusable, MIT/Apache-2.0 public goods** that every Aztec wallet and dApp can adopt during the 2026–2027 BN254/post-quantum transition.

## Milestones & Verifiable Deliverables

| # | Milestone | Public Deliverable | Verification Criteria | Budget |
|---|---|---|---|---|
| 1 | Standalone `oxide-browser-verify` package | Decoupled TS library implementing CBOR/X.509/ES384/PCR0 Nitro attestation verification, RFC 9180 HPKE, pre-prove enclave signature checking, and single-block pipeline (`docs/ecosystem/OXIDE_BROWSER_VERIFY_KIT.md`) | Published repo/package, CI green against live read-only enclave check, written integration guide (aligned with upstream B3 licence reply) | `[BUDGET_BY_OPERATOR]` |
| 2 | `g7-aztec-binding` v3 + AIP-20 `A-06` RFC | Standardized spec + TS reference binding any messaging/social identity to an Aztec address, including IVSK possession proof (`docs/aztec/G7_V3_IVSK_POSSESSION.md`), plus upstream PR/RFC for AIP-20 private transfer events | Spec, test vectors, reference package, upstream issue/PR tracked openly | `[BUDGET_BY_OPERATOR]` |
| 3 | External security review of `aztec-nr` primitives + ZKPassport Phase B design | Third-party audit of `PrivateEscrow`, `PaymentStream`, and `IdentityCredential` (artifacts pinned in `docs/audit/EXTERNAL_REVIEW_PACKAGE.md`) + design note for recursive ZKPassport outer-proof verification on Aztec | Signed external auditor report published in full at `/docs/audits`, remediations merged and TXE-verified | `[BUDGET_BY_OPERATOR]` |
| 4 | Mobile client-side proving benchmarks (CHONK → PQ readiness) | Open benchmark suite measuring proof time, peak RAM, wake-lock recovery, and SRS profiles on real iOS/Android hardware (3–4 GB class) to inform Aztec's 2027 PQ transition | Reproducible benchmark repo + public report with raw numbers and device specs | `[BUDGET_BY_OPERATOR]` |

## Track Record Already Shipped (Zero Grant Funding Used So Far)

- Mainnet Oxide pilot cycle (7 Dec 2026): deposit → `0.2 DAI` private transfer (`82,317`) → L1 exit (`82,366` / `26,580,071`).
- Mainnet cUSDC beta transfer (`46,420`) and gas estimation reducing account Fee Juice requirement from ~42 to ~15 AZTEC (`lib/aztec/fee-juice.ts`).
- `490` test files, CI-pinned `aztec-nr` v6.0.0 artifacts (`docs/audit/EXTERNAL_REVIEW_PACKAGE.md`), and honest public BN254 breakdown (`https://ledgerchat.org/docs/bn254`).
- Upstream bug report prepared for `@zkpassport/sdk` Node 22 ESM breakage (`docs/outreach/ZKPASSPORT_SDK_ISSUE.md`).

## Non-Claims & Independence

Not affiliated with or endorsed by Aztec Labs or the Aztec Foundation. No external audit exists yet (`audit: null`). Note: a separate NLnet proposal (`2027-01-04e`, €40,000, `docs/NLNET_DRAFT.md`) is under review; scope overlap will be disclosed and de-duplicated before any award.
