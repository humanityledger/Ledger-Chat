# Draft Upstream RFC / Issue: Private Transfer Event for AIP-20 Token (`A-06`)

> **Status: draft, not opened yet.** The operator reviews and submits to the `aztec-standards` repository.

**Title:** RFC: Emit an optional private transfer event in AIP-20 `transfer_private_to_private` for wallet activity discovery

## Problem

On Aztec Alpha (6.0.0 "Tierra"), real dollar tokens such as cUSDC run the `aztec-standards` AIP-20 Token (`0x2ff0939914ff64bd3f7979926dbe8cf3332bc2fee55928bf3cc9ca802568ea9f`). Unlike the reference `Token` in `noir-contracts.js`, `transfer_private_to_private` emits no private event for the recipient.

Consequences observed in production in Ledger Chat (first cUSDC transfer, L2 block `46420`, 23 Nov 2026):

1. Received funds appear in `balance_of_private`, **not** as an Activity entry.
2. Wallets cannot associate a received amount with a `txHash`, sender, or in-chat payment request without external signaling.
3. Payment requests stay `"announced"` instead of settling automatically on the recipient's side.

## Current Client-Side Mitigation

Ledger Chat ships two honest client-side mitigations (`lib/aztec/wallet/history.ts`, `lib/payments/paid-requests.ts`):

- Balance-delta tracking (`note-sync:<token>:<timestamp>`) persisted across sign-out (`MAX_ACTIVITY = 2000`), explicitly labelled as detected from the private balance (no sender, no `txHash`).
- A `"probable"` request state requiring manual confirmation by the requester so one balance increase can never settle two requests.

## Question / Proposal

Is a private transfer event (or standardized encrypted memo/receipt pattern) planned for AIP-20 on Aztec? If wallets should rely solely on note discovery, documenting a canonical API returning note tx hashes and sender tags would let every Aztec wallet build reliable payment history without fragile balance-delta heuristics.
