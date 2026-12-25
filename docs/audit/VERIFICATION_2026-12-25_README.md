# Verification, 25 December 2026: the front page of the repository

Branch `claude/readme-portada`, over `e2326070`. Asked for by the operator. No code of the wallet, the identity, the payments or the server changes.

## Evidence

| Check | Result |
|---|---|
| `npm run check:copy`, `check:brand`, `check:patterns` | Pass |
| Unit suite on the branch | 7159 of 7238 tests pass and 9 fail, in 14 files with a failure. The same 14 fail on a clean `main` here: 13 have no Prisma client (its engine cannot be downloaded in this environment) and one is `one-name.test.ts`, fixed in #799 |
| Relative links and anchors of `README.md` | All 53 links read; every file and heading exists |
| Transaction hashes in `README.md` | All five are in `deployments/aztec-mainnet.json`, `docs/EVALUATION_DOSSIER.md` or the README before this one |
| Pictures | Drawn by `scripts/ui/readme-images.mjs` from `assets/readme`. Looked at in light, dark and at the width of a phone, in a page styled like GitHub |

## Where the claims come from

| Claim | Source |
|---|---|
| One instance and one database in production | `docs/ops/slo.md`, 24 December 2026 |
| The load test has not been run | `docs/ops/LOAD_TEST_40K.md` §8 |
| 0.2 and 0.06 background requests per second for each tab | `test/unit/scale/polling-budget.test.ts` |
| The copy of the messages in the browser is not encrypted | `docs/security/XMTP_DB_KEY.md` |
| Closed beta, its size and its end; Oxide only as a pilot; no audit | `deployments/aztec-mainnet.json` |
| Hosted XMTP network closing in early 2027; no user on our backend | `docs/xmtp/SELF_HOSTED_MIGRATION.md` |

## Corrected

The README said that an Aztec transfer does not show who paid. The account that pays the fee is public, and on Alpha each account pays its own, so today it is the payer's. The app already said it that way (`lib/privacy/disclosure.ts`).

## Not verified

- How GitHub itself draws the page: the badges come from shields.io and were not loaded here.
- The "Run it locally" steps were not run from start to finish. They are the same as before.
