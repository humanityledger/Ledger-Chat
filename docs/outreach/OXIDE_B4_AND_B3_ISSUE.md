# Draft Upstream Issue / Discussion: Oxide Client Hardening, `master nullifier hiding key` Scope (B4) & Licensing (B3)

> **Status: draft, not opened yet.** The operator reviews and submits to `aztec-labs-eng/oxide` (or Aztec Forum).

**Title:** Two integration findings from running a full mainnet Oxide cycle in a browser wallet (B3 licence + B4 key scope)

## Context

After Oxide was open-sourced on 6 December 2026, we integrated it behind a pilot flag (`NEXT_PUBLIC_OXIDE=pilot`) in Ledger Chat's in-browser `EmbeddedWallet` (Aztec 6.0.0 Tierra) and completed a full mainnet cycle on 7 December 2026:

- Deposit: `0.5821 DAI` to `OxidePortal` (`0xCB99C58Fe81Ae6b2cB4835e46F7b703745879042`)
- Private transfer: `0.2 DAI` (L2 block `82,317`, `0x133648265c5b9ec280fb3716af42644a040ee526eee72e318ce806d6a146b25f`)
- Withdrawal step 1: `0.2 DAI` (L2 block `82,366`, `0x01084467daf25ff05aca14d52d4688557f8c03f404c3f6146a62f145e5aa25ce`), step 2 in Ethereum block `26,580,071`.

## Finding 1 — Key Scope (B4)

In `tee-enclave/src/signer.ts`, transfer requests pass the spender's **master nullifier hiding key** inside HPKE. Because each app's hiding key derives from `(master, app_address)`, an enclave operator learning the master key could recognize nullifiers spent by the same account in *other* tokens (it cannot spend them).

**Question:** Could Oxide accept an app-scoped nullifier hiding key (`computeAppNullifierHidingKey(master, oxide_token_address)`) instead of the master key?

## Finding 2 — Release Pins & Licensing (B3)

We vendored the minimal TypeScript client files from `aztec-labs-eng/zkmoney-public` (`d3b7ea0`, MIT + `NOTICE`). At `e270827`, `aztec-labs-eng/oxide` had no top-level `LICENSE` file.

**Question:** Which repository, release tag, pins, and licence should independent apps integrate against (and may we publish a standalone MIT/Apache browser verification kit with client-side Nitro attestation + signature checking before proving)?

## Reference Notes

Full write-up (including our client-side CBOR/X.509/ES384/PCR0 check and pre-prove signature verification):
`https://github.com/humanityledger/Ledger-Chat/blob/main/docs/aztec/OXIDE_INTEGRATION.md`
