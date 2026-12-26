# Contract invariants, December 2026

**Scope:**
- `contracts/aztec/{escrow,streams,identity,portal_token}`
- `contracts/portal/HLPortal.sol`, with `AztecMessaging.sol` where it builds the message content
- Their tests: the TXE suites in `contracts/aztec/*/src/test.nr`, Foundry in `test/foundry`, Hardhat in `test/portal/HLPortal.test.ts`

**Commit reviewed:** `62a211964`. No file under `contracts/`, `test/foundry` or `test/portal` changed between that commit and the stack tip (`git log 62a211964..HEAD -- contracts test/foundry test/portal` is empty); the last contract change is `53ff80fb1` (Aztec 6.0.0 recompile).

**Method:** a read-only review of source and tests during the deep pass of 21 December 2026 (`docs/audit/OPUS_DEEP_PASS_2026-12-21.md`). Nothing was compiled or run to write this document; test outcomes are the ones CI records.

This is an internal review, not an external audit. No external audit exists, and `deployments/aztec-mainnet.json` keeps `"audit": null`. Nothing here changes the closed-beta status or its caps.

This document answers the D-5 item "one invariant list per contract" (`docs/audit/EXTERNAL_REVIEW_PACKAGE.md:75-77`). The other two D-5 items (a timed outside run of the reproduction guide and a narrower CSP) stay open.

**Sources:**
- I1-I6: the header of `HLPortal.sol` (lines 21-36)
- H-1, L-2 (SEC-I11) and L-5: `docs/audit/SECURITY_REVIEW_2026-12-06.md`
- A-01 and A-03: `docs/AZTEC_ALIGNMENT_AUDIT.md:31,33` (and `docs/AZTEC.md:74,76`). The security review tracks A-01 as R-5 (line 45). SEC-I11 is the code invariant that fixes finding L-2 (review line 36).

**Status values:**
- **holds:** the code enforces it and a named test covers it.
- **partially:** enforced, but the test coverage or the guarantee has a gap.
- **regressed:** the code no longer enforces it.
- **unverified:** cannot be decided from the code alone.

## Regressions

None found at `62a211964`.

## HLPortal (L1)

| ID | Statement | Enforced at | Exercised by test | Status | Open risk |
|---|---|---|---|---|---|
| I1 | `totalLocked[t]` = deposits − withdrawals, and the portal's balance is at least that | Exact balance check on deposit: `HLPortal.sol:174-177` (ERC-20) and `:184-186` (ETH). Increment `:208`. Withdrawal check and decrement `:238-239` | `test/foundry/PortalInvariants.t.sol:246` (`invariant_locked_equals_deposits_minus_withdrawals`); `test/foundry/HLPortal.t.sol:108` (fee-on-transfer), `:137` (short WETH), `:203` (withdrawal above the locked amount) | holds | A token whose balance falls later (rebasing down, or seized by its issuer) can still push the balance below `totalLocked` after deposit; the deposit check cannot see this |
| I2 | Tokens leave only through `withdraw`, against a message consumed by the Outbox from the asset's Aztec token | `_consume` with `sender = l2Token` and `recipient = this, chainid`: `HLPortal.sol:261-273`. The only transfers are `:253` and `:257` | `test/foundry/PortalInvariants.t.sol:257`; `test/foundry/HLPortal.t.sol:175` (fuzz, paid once); `test/portal/HLPortal.test.ts:241` (no other function moves tokens) | holds | Depends on the Outbox being correct and on `rollupVersion` being right at deployment |
| I3 | An asset's Aztec token never changes once bound | `HLPortal.sol:342-343` (queue) and `:358-359` (re-checked on execute). `withdraw` checks only `l2Token`, not `enabled` (`:233-234`), so a disabled asset can still be withdrawn | `test/foundry/HLPortal.t.sol:408` (`test_queue_asset_rules`) | holds | None found |
| I4 | Restrictions take effect at once; relaxations wait TIMELOCK; a restriction drops a queued asset relaxation (IR-02) | `TIMELOCK` `:63`; queue and execute `:340-363`, `:371-418`; IR-02 `:330-335`, called at `:305` and `:321`. The admin can unpause deposits at once, documented as an exception at `:287-291` | `test/foundry/HLPortal.t.sol:443` (fuzz: execute before eta reverts), `:386` (IR-02); `test/portal/HLPortal.test.ts:190`; Halmos `test/foundry/halmos/PortalHalmos.t.sol:91` | partially | IR-02 covers only `pendingAsset`. There is no cancel for queued admin, guardian or sunset changes (`:371-418`), so the guardian cannot stop an admin-queued guardian replacement. The immediate `unpauseDeposits` is a documented deviation from the header's wording |
| I5 | A withdrawal pause lasts at most 3 days and is followed by a 4-day cooldown; a sunset closes deposits and never blocks withdrawals | `:64-65`, `:294-301`; the sunset check is in `_checkDeposit` only (`:191`), never in `withdraw` (`:230`) | `test/foundry/HLPortal.t.sol:309`, `:500`; since 26 Dec 2026 `test/foundry/PortalInvariants.t.sol:267` (`invariant_a_pause_traps_nothing`), Halmos `PortalHalmos.t.sol:103`, and `:120` for any state of the portal | holds | None found |
| I6 | An accepted deposit respects the minimum, per-deposit, per-sender-per-day and global-per-day caps, the pause and the sunset | `HLPortal.sol:190-205`; caps can only go down at once (`:315-317`) | `test/foundry/PortalInvariants.t.sol:252`; Halmos `PortalHalmos.t.sol:67`, `:81`; `test/foundry/HLPortal.t.sol:61` | holds | None found |

## Named findings

| ID | Statement | Enforced at | Exercised by test | Status | Open risk |
|---|---|---|---|---|---|
| A-01 (R-5) | Escrow and streams call the token through a typed interface instead of a raw selector | Not applied. Raw selector at `escrow/src/main.nr:132-133` and `streams/src/main.nr:188-189`. Results are discarded (`let _ =`) at `escrow/src/main.nr:219,281,288,323` and `streams/src/main.nr:287,393,400,467,474,482`. `escrow/Nargo.toml` has no token dependency | Indirect only: the TXE suites deploy `test_token` (`escrow/src/test.nr:81`, `streams/src/test.nr:70`) and call through the same string (`escrow/src/test.nr:60`). No test runs escrow or streams against `PortalToken` | open (unchanged) | A wrong signature still compiles and fails only at proving. `PortalToken.transfer_in_private` (`portal_token/src/main.nr:73-75`) matches the string by reading, but no test confirms it |
| A-03 | Claim and refund (escrow), and withdraw and cancel (streams), are mutually exclusive through a shared nullifier from `push_nullifier_unsafe` | Escrow: deposit nullifier `escrow/src/main.nr:208-210`; settlement nullifier with the same hash in claim `:266-271` and refund `:315-320`; separators `:127-129`. Streams: create `streams/src/main.nr:281-283`; state nullifier in withdraw `:338-343` and cancel `:441-446`; separators `:206-208` | Escrow: `escrow/src/test.nr:170` (refund after a claim), `:179` (double claim), `:303` (id reused). Streams: `streams/src/test.nr:324`, `:343`, `:357`, `:449` | holds (the design question to Aztec is still open) | Neither Aztec Labs nor a third party has confirmed the pattern (Q1/Q4). Several negative tests are bare `should_fail`. `AZTEC_ALIGNMENT_AUDIT.md:33` lists only the separators 718293041-043; streams also uses 718293051-052 |
| M-3 (context for A-03) | The note is selected by (id, depositor) or (salt, sender) | `escrow/src/main.nr:247-252`; `streams/src/main.nr:325-330`. Cancel selects by salt from the sender's own set: `streams/src/main.nr:431-439` | `escrow/src/test.nr:459`; `streams/src/test.nr:624` | holds | None found |
| H-1 / SEC-I10 | `verify_and_claim` can be called by another contract with the member's authwit; the scope is H(msg_sender, app_scope) | `#[authorize_once("member","authwit_nonce")]` at `identity/src/main.nr:271`; scope at `:288-291`; claim at `:358`; `scope_of` at `:363-364` | `identity/src/test.nr:364` (with authwit), `:372` (without authwit, fails), `:379` (claimed once), `:386` (scope bound to the caller), through `contracts/aztec/test_identity_app` | holds | The test at `:372` is a bare `should_fail`. Consuming the claim is per member account (`:358`), so one person with two accounts and two credentials is limited only off-chain (L-6) |
| L-2 / SEC-I11 | Two grace slots for replaced roots; a third update while both are live is refused unless the issuer revokes first | `identity/src/main.nr:148-166` (assert `:154`); revoke clears both slots `:172-178`; check `:224-237` | `identity/src/test.nr:425` (the older root still lands), `:432` (third update refused), `:440` (after a revoke), `:450` (after the grace periods) | holds | The grace period equals `MAX_TX_LIFETIME`. A root published by mistake is accepted until the issuer calls revoke |
| L-5 | `unwrap` is part of the proven withdrawal message; a recipient that refuses ETH is paid in WETH | L2: `portal_token/src/content.nr:23-40` (selector `12eeff7e`, byte 131), `portal_token/src/main.nr:86-101`. L1: `AztecMessaging.sol:46-53`, `HLPortal.sol:236`, fallback `:241-255` | `portal_token/src/test.nr:55-62` (vectors with and without the flag); `test/foundry/HLPortal.t.sol:240` (the executor cannot choose), `:260` (refusing recipient paid in WETH, consumed once); `test/portal/HLPortal.test.ts:324` | holds | For non-WETH assets the flag changes only the message, so a client that sends `true` makes a message that differs from one sent with `false`. The wallet sends `false` (according to the review; not re-checked here). The name of the Foundry test at `:260` still says "reverts" |

## Other observations (not regressions)

- The constructors of escrow (`escrow/src/main.nr:176-178`) and streams (`streams/src/main.nr:254-256`) do not reject a zero token address. The identity constructor does reject a zero issuer (`identity/src/main.nr:132-133`).
- In `PortalToken.claim_private` the recipient is not bound by the L1 message (`portal_token/src/main.nr:65-71`): whoever holds the secret can claim. This is the documented design (`HLPortal.sol:13-16`).

## Follow-ups

1. **Admin and guardian rotations cannot be stopped.** A restriction drops only a queued asset change (`HLPortal.sol:330-335`). There is no cancel for `queueAdmin`, `queueGuardian` or `queueSunset` (`HLPortal.sol:371-418`), so a compromised admin can replace the guardian after the 2-day timelock and the guardian cannot block it. Funds stay protected by I2. A contract change: proposal for the operator, not made here (contracts are frozen for launch).
2. **Bare `#[test(should_fail)]`** would pass for the wrong reason. Pin the expected message (`should_fail_with`) at:
   - `escrow/src/test.nr:169`
   - `streams/src/test.nr:322,341,355`
   - `identity/src/test.nr:371,378`
3. **Test texts that no longer match the code:**
   - `test_eth_to_a_refusing_recipient_reverts_and_leaves_the_message` (`test/foundry/HLPortal.t.sol:260`) says "reverts", but the body checks the WETH fallback.
   - The comment at `escrow/src/test.nr:457` says "selected by depositor and claim-secret hash"; the code selects by id and depositor.
4. **A-01 (R-5)** is still open: no test runs escrow or streams against `PortalToken`.
