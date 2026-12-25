# Verification, 25 December 2026: SolvencyVault

Branch `claude/boveda-solvencia`. Decision: `docs/ADR/006-pruebas-de-solvencia-privada.md`, option 4.

## Evidence

| Check | Result |
|---|---|
| Compiled with the Aztec 6.0.0 toolchain in CI, which committed the artifact | Workflow «Aztec contracts», run 51693054721 |
| Network tests (TXE), `contracts/aztec/solvency_vault/src/test.nr` | 21: who asks learns the threshold and the day only; an answer is for one person, one question and one holder; more than there is, a later day, a day that passed, somebody else's vault, an open vault and opening early or twice are refused; after three answers everything comes back. The first 19 passed in that run; the last two (no id, a day in the past) run in the pull request |
| Every assert has a negative test (`scripts/security/noir-negative-tests.mjs`) | 59 messages in all contracts, 0 without one |
| Circuit sizes | `attest` 39,391 gates, `release` 12,248, `lock` 8,732, recorded as the budget |
| Artifact pins, artifact against its source | Match |

## Not verified

- On testnet or on any network. It is not deployed anywhere.
- The time of a proof on a phone.
- The chat does not use it: nothing in the app imports it.
- By anybody from outside. `"audit"` stays `null`.
