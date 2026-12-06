# Security review of the Aztec circuits and contracts — 6 December 2026

Internal review by Humanity Ledger, assisted by Claude (Anthropic). **Not an independent audit:**
`deployments/aztec-mainnet.json` keeps `"audit": null`, and the Alpha deploy gate still refuses every
contract. Report v1.0 reviewed commit `5877aa8c61a9` (main). Version 1.1 records the fixes on branch
`claude/audit-fixes`.

Scope: `contracts/aztec/{identity,escrow,streams,portal_token,test_token}`, `circuits/g8_admission`,
`contracts/portal/{HLPortal,AztecMessaging}.sol`, and the issuer and verifier code around them
(`lib/aztec/credential-tree.ts`, `lib/personhood/{credential,screening}.ts`,
`lib/aztec/credential-client.ts`, `lib/g8/{verifier,hash}.ts`).

## Status of the findings

"Fixed in source" for a Noir contract means the source and its TXE tests are changed and pinned in
`deployments/aztec-pending-recompile.json`. The fix counts only once the "Aztec contracts" workflow has
compiled it, the TXE tests are green, and the gate sizes are measured. The session that wrote the fixes
had no Aztec toolchain.

**6 December 2026, later the same day (branch `claude/a1-close-audit-fixes`):** the "Aztec contracts"
workflow compiled all four crates with Aztec 6.0.0 and every TXE suite passed (escrow 28, identity 37,
portal_token 16, streams 36); the artifacts are committed, `aztec-pending-recompile.json` is empty, and the
gate sizes are in `deployments/aztec-gate-budget.json` with nothing provisional. The first CI run of the
review had failed one identity test: it sent the application's transaction from another account, where the
member's private authwit cannot be checked. Not yet done: the new class ids recorded on testnet with an
end-to-end run.

| ID | Severity | Finding | Status | Fix |
|---|---|---|---|---|
| H-1 | High | `verify_and_claim` could not be consumed by another contract | Fixed, compiled and tested in [CI run 47644077716](https://github.com/humanityledger/Ledger-Chat/actions/runs/47644077716) | `member` is an argument authorised by authwit (`#[authorize_once("member", "authwit_nonce")]`); the scope is `H(msg_sender, app_scope)` (SEC-I10); `scope_of` utility; 4 TXE tests, run through an application contract the member calls (`contracts/aztec/test_identity_app`, test only), since a private authwit is checked inside the member's own transaction |
| H-2 | High | G8 verifier took `t_min` and `tier_mask` from the prover | Fixed | `VerifierState` carries the required tier; `t_min` must be at least now − 120 s; tests |
| M-1 | Medium | Screened jurisdiction code made the updatable sanction list inert | Fixed (by design choice (a)) | 90-day credentials; screening versioned (`SCREENING_LIST_VERSION`), refreshed at every scan, removed by a failing scan; the published tree holds only current, unexpired, unrevoked credentials; revocation |
| M-2 | Medium | G8 verifier did not tie the context to the session | Fixed | wallet and inbox come from the verifier; nonce single use (`consumeNonce`), taken before the proof check; tests |
| M-3 | Medium | Claim and withdraw selected the note by identifier only | Fixed, compiled and tested in [CI run 47644077716](https://github.com/humanityledger/Ledger-Chat/actions/runs/47644077716) | escrow selects by depositor, streams by sender (one depositor cannot reuse an id, so the pair names one note), in the private functions and in both views; decoy TXE tests; the client builds calls for the artifact in hand (`lib/aztec/abi-shape.ts`) |
| L-1 | Low | Sanction-list update had no grace period and accepted zero | Fixed, compiled and tested in [CI run 47644077716](https://github.com/humanityledger/Ledger-Chat/actions/runs/47644077716) | 0 refused; immediate effect kept on purpose and documented |
| L-2 | Low | A second root update within an hour removed the first one's grace period | Fixed, compiled and tested in [CI run 47644077716](https://github.com/humanityledger/Ledger-Chat/actions/runs/47644077716) | two grace slots; a third update inside both refused unless revoked first (SEC-I11); TXE tests |
| L-3 | Low | Credential expiry stored as a 32-bit integer | Fixed | `BigInt` column (migration `20261206180000_credential_review`); only `P2002` reads as a taken commitment, anything else is `UNAVAILABLE` (503) |
| L-4 | Low | Every path request read all credentials and could rebuild the tree | Fixed | `CredentialSnapshot` built by the operator; paths served from it, one tree per root per process |
| L-5 | Low | Unbound L1 withdrawals let any executor choose ETH or WETH | Fixed, compiled and tested in [CI run 47644077716](https://github.com/humanityledger/Ledger-Chat/actions/runs/47644077716) | `unwrap` in the message `withdraw(address,uint256,address,bool)` (selector `12eeff7e`) on L1, L2 and in the client; a recipient that refuses ETH is paid WETH (`EthRefusedPaidAsWeth`); vectors regenerated; Foundry and Hardhat tests; the wallet refuses a withdrawal through a token artifact without the flag |
| L-6 | Low | No re-issuance when a member's commitment changed | Fixed | a new commitment is accepted within 15 minutes of a fresh scan of the same document, only before the credential's first publication (afterwards `COMMITMENT_LOCKED`, so one person cannot claim a scope twice); UI explains both |
| R-1 | Rec. | Compare the path root with the published root | Done | paths carry `published`; the card shows waiting / built / published |
| R-2 | Rec. | Validate the IdentityCredential constructor | Done, compiled and tested in [CI run 47644077716](https://github.com/humanityledger/Ledger-Chat/actions/runs/47644077716) | zero issuer and zero sanction root refused |
| R-3 | Rec. | Unconstrained delivery for a sender's own change note | Not applied | A runtime branch keeps both deliveries in the circuit, so it saves no gates. A separate self-only entry point would change the standard token interface. To revisit with a measured design. |
| R-4 | Rec. | Pin G8 only together with its verifier policy | Done | the policy is now in `VerifierState`; `G8_CIRCUIT` stays null |
| R-5 | Rec. | Typed token interface instead of a raw selector | Not applied | Needs the token crate as a dependency of escrow and streams, a change to verify with the toolchain; kept as open limit 2 of docs/zk/AZTEC_CONTRACTS_REVIEW.md |

## What a reviewer should check next

1. The "Aztec contracts" workflow on `claude/audit-fixes`: compile, the TXE suites of identity, escrow,
   streams and portal_token (new tests named in the table), and the gate table. Then run
   `node scripts/aztec/circuit-gates.mjs --write-budget …` to replace the four provisional entries.
2. The Foundry suite (`test/foundry`), with the new `test_the_executor_cannot_choose_eth_or_weth`.
3. Then record the new class ids (old ones `tracksCurrentArtifact: false`), run the testnet end-to-end
   script, and clear the pending entries.
4. Still open, needing someone other than the code: an independent audit; a lawyer's review of the
   privacy text for the screening record (`lib/docs/pages/legal.ts` does not mention it yet).
