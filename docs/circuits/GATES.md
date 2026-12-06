# Circuit sizes: what a phone proves for each private call

Measured 6 December 2026 from the committed artifacts (Aztec 6.0.0 toolchain), with Barretenberg 5.3.0
(`@aztec/bb.js`, Chonk statistics: the Mega builder the Aztec client prover uses). Reproduce with:

```
node scripts/aztec/circuit-gates.mjs contracts/aztec/*/target/*.json
```

These are the app circuits only. Every private call is proven inside Aztec's private kernel, whose
circuits come on top of these numbers and are the same for every app.

| Private function | ACIR opcodes | Gates |
|---|---:|---:|
| `PortalToken.transfer_in_private` | 34,319 | 102,939 |
| `TestToken.transfer_in_private` | 34,504 | 102,757 |
| `PortalToken.withdraw_private` | 30,642 | 89,338 |
| `PaymentStream.withdraw` | 14,781 | 88,601 |
| `PaymentStream.create_stream` | 10,383 | 79,266 |
| `PrivateEscrow.deposit` | 10,410 | 71,256 |
| `PortalToken.claim_private` | 8,792 | 51,972 |
| `TestToken.mint_to_private` | 5,379 | 25,877 |
| `PaymentStream.cancel` | 4,128 | 14,927 |
| `PrivateEscrow.claim` | 3,697 | 13,364 |
| `PrivateEscrow.refund` | 3,645 | 13,252 |
| `IdentityCredential.verify_and_claim` | 1,673 | 9,535 |

`deployments/aztec-gate-budget.json` records these numbers. The "Aztec contracts" workflow measures every
fresh compile against it and fails when a circuit grows more than 1 %; the G8 workflow does the same for
`circuits/g8_admission`.

## What the numbers say

**1. Constrained note delivery is the largest single cost.** `PrivateEscrow.claim` and `refund` read and
nullify one note and cost about 13,000 gates. `deposit` does the same checks plus two notes delivered with
`MessageDelivery::onchain_constrained()` and costs 71,256. That puts one constrained delivery at about
29,000 gates (an estimate from these differences, not a separate measurement). Constrained encryption is
what lets a recipient trust a note that someone else delivered. A note the prover delivers to itself does
not need it: Aztec's own guidance is to use `onchain_unconstrained` (or `offchain`) when the sender is the
one incentivised to deliver correctly.

**Applied on 6 December 2026** (source ahead of artifact, `deployments/aztec-pending-recompile.json`):

| Function | Note | Before | After |
|---|---|---|---|
| `PrivateEscrow.deposit` | depositor's refund copy (the depositor proves) | constrained | unconstrained |
| `PaymentStream.create_stream` | sender's copy (the sender proves) | constrained | unconstrained |
| `PaymentStream.withdraw` | recipient's next state (the recipient proves) | constrained | unconstrained |
| `PaymentStream.withdraw` | sender's copy (delivered by the recipient) | constrained | constrained (unchanged) |
| all | notes to anyone other than the prover | constrained | constrained (unchanged) |

Expected, if the estimate holds: `deposit` about 42,000 gates (−41 %), `create_stream` about 50,000,
`withdraw` about 60,000. The workflow prints the real numbers on the first compile; record them here and
lower the budget with `--write-budget`.

**2. The credential tree is not the bottleneck.** `verify_and_claim` checks a depth-32 Merkle path, the
sanctions root, expiry and a scoped nullifier in 9,535 gates. Cutting the tree to depth 24 would save eight
Poseidon2 hashes, a few percent of an already small circuit, and would change a protocol constant shared
with `lib/aztec/credential-tree.ts`. Not worth it.

**3. Token transfers stay as they are.** `transfer_in_private` delivers two constrained notes. The change
note goes to `from`, and with an authwit the prover can be someone other than `from` (an escrow claim, for
example), so that note must stay constrained. The cUSDC token people pay with is Aztec's standard token,
not one of these.

**4. Fewer nested private calls matter as much as smaller circuits.** `deposit` calls the token's
`transfer_in_private` (103,000 gates) inside the same transaction, and each call adds a kernel iteration.
Batching or avoiding nested calls is the next lever, after the delivery change is measured.

## Next

1. Merge, let the workflow compile, record the measured sizes and the new class ids (testnet), run the
   escrow and streams e2e, then clear the pending entries.
2. Time a full client proof (kernel included) on a mid-range phone for `deposit` before and after, so the
   gain is stated in seconds, not only gates.

## Provisional entries (6 December 2026)

The fixes of the security review of 6 December 2026 (docs/audit/SECURITY_REVIEW_2026-12-06.md) change
four private functions in a session without Barretenberg: `IdentityCredential.verify_and_claim`
(authwit check when an application calls it), `PrivateEscrow.claim` and `PaymentStream.withdraw` (note
selection by sender) and `PortalToken.withdraw_private` (one more 32-byte word hashed in the message).
They are listed under `"provisional"` in `deployments/aztec-gate-budget.json`: the workflow reports
their new size instead of failing, and the next `--write-budget` records it and removes the entry.
