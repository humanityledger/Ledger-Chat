# External security review: preparation package (NLnet D-4, D-5)

Start at [`START_HERE.md`](START_HERE.md) for the current state, the scope by priority and the known issues.

**No external audit or external review of Ledger Chat exists, and no auditor is engaged (8 December 2026).** `deployments/aztec-mainnet.json` keeps `"audit": null` until a report exists. This file lists what a reviewer receives. It is a preparation, not a claim. D-4 and D-5 are deliverables proposed in `docs/NLNET_DRAFT.md`: the proposal was submitted on 14 November 2026 and is under review; nothing has been awarded.

## Scope proposed

1. The Noir contracts `contracts/aztec/escrow` (PrivateEscrow) and `contracts/aztec/streams` (PaymentStream), at the classes in `closedAlpha.classes`.
2. Their use from the app: `lib/aztec/agreements.ts`, `lib/aztec/chat-agreements.ts`, `lib/aztec/keyed-deploy.ts`, `lib/aztec/agreement-policy.ts` and `lib/alpha/gate.ts`.
3. The wallet's key handling: `lib/aztec/wallet/keys.ts` and the encrypted store.
4. The closed alpha admission: `/api/alpha/*` and `scripts/alpha/*`.

5. Added on 24 November 2026 (alignment phases 1 to 7), each small and with its own tests:
   - `lib/chat/message-authority.ts`: who may edit or delete a message (a security fix);
   - `lib/backup/encrypted-archive.ts`: the passphrase-sealed history file (Argon2id 64 MiB and 3 passes, AES-256-GCM; opens the earlier PBKDF2-SHA256 ones);
   - `lib/chat/safety-glyphs.ts` `safetyDigits`: the device-based safety number;
   - `lib/aztec/wallet/node-choice.ts` and the rollup check in `lib/aztec/wallet/client.ts`;
   - `lib/payments/personal-limits.ts`, checked inside `wallet.send`;
   - `lib/communities/mls.ts`: membership sync of communities on MLS (new communities start on MLS since 24 November 2026; older ones are not migrated);
   - `lib/xmtp/client.ts` `routeFor` and `resolveInboxIdToAddress` (24 November 2026): sending in a chat keyed by an XMTP inbox or conversation id.
6. The address binding, written as a standalone specification: `docs/aztec/G7_BINDING_SPEC.md`.
7. Candidates for a second round, not built: a WebAuthn account contract with guardian recovery
   (`docs/design/ACCOUNT_RECOVERY_PASSKEY.md`) and a private membership proof (`docs/design/PRIVATE_MEMBERSHIP.md`).

8. Added on 6 December 2026, after the internal review of that day (`SECURITY_REVIEW_2026-12-06.md`):
   - `contracts/aztec/identity` (IdentityCredential): `verify_and_claim` with the member's authwit (H-1), the scope bound to the calling application (SEC-I10), two grace slots for replaced roots (SEC-I11), constructor checks;
   - `contracts/aztec/portal_token` and `contracts/portal/HLPortal.sol`: the `unwrap` flag in the L2→L1 message `withdraw(address,uint256,address,bool)` (L-5). Wave 2, not deployed;
   - `lib/personhood/*` and `lib/g8/*`: credential screening versions, snapshots and the G8 verifier policy (M-1, M-2, H-2);
   - `lib/aztec/private-fees.ts`: a payment never falls back to a public fee payer without the person's confirmation (A-9).

## What is ready

- **Artifacts and class ids.** `test/unit/aztec/wave1-classes.test.ts` ties them together, and the "Aztec contracts" workflow recompiles them with 6.0.0.
- **TXE suites, 6 December 2026:** escrow 28, streams 36, identity 37, portal_token 16, all green in [CI run 47644077716](https://github.com/ledgerchatapp/Ledger-Chat/actions/runs/47644077716). Every `assert` message has a negative test (`scripts/security/noir-negative-tests.mjs`: 48 messages, 0 without a test).
- **Pinned artifacts** (`lib/aztec/artifact-pins.ts`, checked by `node scripts/aztec/pin-artifacts.mjs --check` in CI). SHA-256 at `main` 74704ab:

  | Contract | SHA-256 of the committed artifact |
  |---|---|
  | PrivateEscrow | `dd4f18892254b1dea4515ead5b51e4bd7f899b6ca9a9e228a02c3f68c0739185` |
  | PaymentStream | `5a69a9751d7bcef28d9ad3b1835e8ce782e893fed99da89fbc46dd92a286eac6` |
  | IdentityCredential | `325587156fa369ebdbfefe69a55132af234810736c30ecd3bb887569f83d973c` |
  | PortalToken | `99fffe53eb513826ea7729cbee0b86ada9f246cc6086d4299419b9912f069af8` |
  | TestToken (test only) | `a381063443424981f5761fafaba9ea88d75a8fbe68c81c1ab51d49c97e32c8f5` |
  | TestIdentityApp (test only) | `b6ceb8c4838cb50ef17d464c6ad16da4173a1746349c6d57cdb976dece9e97e4` |

- **Circuit sizes:** `deployments/aztec-gate-budget.json`, measured in CI, nothing provisional; reasons for every change in `docs/circuits/GATES.md`.
- **Commits of the 6 December review:** `ead4613` (all findings), `7e03542` (second pass), `b2b2bfd` (authwit test through an application contract), `53ff80f` (artifacts recompiled by CI), `41133ae` (pins, gate budget, ABI reader), `c748bc7` (statuses).
- **Internal reviews:** `INTERNAL_SECURITY_REVIEW_2026-11-18.md`, `INTERNAL_SECURITY_REVIEW_2026-11-19.md` and `SECURITY_REVIEW_2026-12-06.md`. None is an external audit.
- **Threat model:** `docs/security/threat-model.md`, including the closed alpha section.
- **Operator documents:** `docs/alpha/DEPLOY_RUNBOOK.md`, `INCIDENT.md` and `OPERATOR_DECISIONS.md`.

## Reproduce in under 30 minutes (D-5)

On Linux or WSL with Node 22 and Docker, from a fresh clone of `main`:

```bash
npm ci --legacy-peer-deps
node scripts/aztec/pin-artifacts.mjs --check          # the artifacts are the pinned ones
node scripts/aztec/check-artifact-sources.mjs         # each artifact embeds exactly the source on disk
node scripts/security/noir-negative-tests.mjs         # every assert message has a negative test
npx vitest run test/unit/aztec test/unit/personhood test/unit/g8 test/unit/protocol --reporter=dot
curl -fsSL https://install.aztec.network -o /tmp/install-aztec.sh && VERSION=6.0.0 NON_INTERACTIVE=1 bash /tmp/install-aztec.sh   # as in aztec-contracts.yml
for d in contracts/aztec/*/; do (cd "$d" && aztec compile); done
for d in contracts/aztec/*/; do [ -f "$d/src/test.nr" ] && (cd "$d" && aztec test); done
```

Expected: the three scripts exit 0; Vitest has no failure; the TXE counts above. `git diff --stat contracts/aztec` after the compile shows no change to `target/*.json` (the committed artifacts are the ones the compiler produces).

## Still to do before a reviewer is engaged (D-4, D-5)

- **D-4:**
  - call the token through its typed interface instead of a raw selector;
  - property tests for accrual and settlement invariants.
- **D-5:**
  - one invariant list per contract;
  - the reproduction guide above, run once by someone outside the project and timed;
  - narrowing the CSP (R2-6).
- Choosing and contracting a reviewer is the operator's decision. Nothing in the repository names one.
