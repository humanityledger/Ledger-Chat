# R8 Level 2 Record — Independent Two-Person Payments on Aztec Alpha

> **Status: AWAITING ARCHIVED EVIDENCE FROM THE OPERATOR (23 December 2026).**
> Per `CLAUDE.md` §5 and `docs/plan/PROTOCOLO_MAESTRO.md` §12, **no hash, block, device, or consent may be invented**. The operator reports that transfers between two non-operator people work (`docs/ALPHA_COMPLETE_HANDOFF.md` §126, `docs/UPGRADE_LOG.md` §738, and direct operator statements on 21 and 25 Dec 2026). Public docs (`README.md`, `EVALUATION_DOSSIER.md`, `START_HERE.md`, `TRUST.md`, `SECURITY.md`) upgrade from "operator accounts only" to "Level 2 verified" **only after every field below is filled with real, verifiable evidence**.

## Required Fields (`PROTOCOLO_MAESTRO.md` §12)

| # | Requirement | Status | Value |
|---|---|---|---|
| 1 | Two distinct people, neither the operator (neither wallet, key nor device created/touched by operator) | `PENDING` | `[confirm yes + short statement]` |
| 2 | Non-PII distinctness proof (e.g. two distinct ZKPassport bindings or signed statements + beta member IDs) | `PENDING` | `[method only — NO PII]` |
| 3 | App commit / version & Aztec network version | `PENDING` | `Aztec 6.0.0 Tierra, rollup 2070860440; commit [SHA]` |
| 4 | Devices & browsers (A and B) | `PENDING` | `A: [device/browser] · B: [device/browser]` |
| 5 | G7 `hl/aztec-binding/v2` verified both ways (A verified B, B verified A) | `PENDING` | `[yes/no + date]` |
| 6a | Payment **A → B** (`txHash`, L2 block, token, date UTC; **no amount required**; note Fee Juice sponsor if any) | `PENDING` | `tx: 0x… · block: … · token: cUSDC|OXDAI · UTC: …` |
| 6b | Payment **B → A** (`txHash`, L2 block, token, date UTC; **no amount required**; note Fee Juice sponsor if any) | `PENDING` | `tx: 0x… · block: … · token: cUSDC|OXDAI · UTC: …` |
| 7 | Each receiver saw the payment in Activity (F1) and could spend it again | `PENDING` | `[yes/no + screenshot/note]` |
| 8 | Written consent from both people to publish this record (without amounts or identities) | `PENDING` | `[yes/no + date]` |

A payment made with the site as it is today proves G7 **v2**: v3 is not switched on in any published build (`docs/aztec/G7_V3_IVSK_POSSESSION.md`).

## Verification Checklist (Once Filled)

1. Confirm each `txHash` read-only on `https://aztecscan.xyz/tx-effects/<hash>` (status mined/checkpointed, revert code 0, sender/recipient/amount NOT visible on chain).
2. Add `r8TwoPartyPayment` entry to `deployments/aztec-mainnet.json` (do NOT modify `audit: null`).
3. Update `README.md`, `docs/EVALUATION_DOSSIER.md`, `docs/audit/START_HERE.md`, `docs/STATUS.md`, `docs/TRUST.md`, `SECURITY.md`, `docs/plan/PROTOCOLO_MAESTRO.md` (§3.3, §10 R1, §12), and `docs/aztec-listing/AZTEC_APPS_SUBMISSION.md`.
4. Re-run `node scripts/check-forbidden-copy.mjs` and `npm run test:run -- --reporter=dot`.

## Known Naming Note

`docs/roadmap/ALIGNMENT_100.md` line 127 previously used `R8` for "Rollup upgrade readiness"; everywhere else in this repository `R8` means the independent two-person payment record above.
