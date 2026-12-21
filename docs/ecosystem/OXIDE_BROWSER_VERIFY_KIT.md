# `oxide-browser-verify` — Independent Browser Integration Kit for Oxide on Aztec 6.0

> **Purpose:** Clean, standalone guide and module map extracted from Ledger Chat's live mainnet Oxide pilot (`oxide.stage: "spike"`, 7 December 2026) so any Aztec app team can integrate Oxide (`aztec-labs-eng/oxide`) safely in a browser **with full client-side verification before proving**.
> **Licence note (B3):** Ledger Chat code is `MIT OR Apache-2.0`. The 30 vendored upstream files in `vendor/oxide/` come from `aztec-labs-eng/zkmoney-public` at `d3b7ea0` (MIT, `NOTICE` preserved). `aztec-labs-eng/oxide` had no top-level `LICENSE` at `e270827`; upstream clarification is requested in [`docs/outreach/OXIDE_B4_AND_B3_ISSUE.md`](../outreach/OXIDE_B4_AND_B3_ISSUE.md).

## Why This Matters After 6 December 2026

On 6 December 2026 the Ethereum Foundation advised treating BN254 as insecure, even classically (`blog.ethereum.org/2026/12/06/bn254-security-warning`). On the same day, Aztec Labs open-sourced Oxide: a 2-of-2 check requiring **both** the Aztec proof and an AWS Nitro enclave signature before bridged funds leave Ethereum.

## Two Hardening Checks Added on Top of Oxide's TypeScript Client

1. **Client-side AWS Nitro attestation verification** (`lib/aztec/oxide/cbor.ts`, `x509.ts`, `nitro.ts`, `enclave.ts`): validates the pinned root certificate, X.509 chain, ES384 signature, `PCR0` against on-chain `TeeRegistry.PCR0_HASH()`, and registered enclave keys — **before** trusting an enclave endpoint.
   - Real-world pitfall caught: real Nitro attestations use indefinite-length CBOR maps, which naive decoders reject.
2. **Client-side enclave signature verification before proving** (`lib/aztec/oxide/operation.ts`, `pipeline.ts`): verifies every per-note and per-withdrawal signature from the enclave **before** generating the UltraHonk proof. Because the token contract does not verify the enclave signature at send time, a bad enclave signature would otherwise produce notes silently dropped by recipients.

## Verified Mainnet Pilot Cycle (7 December 2026)

Source: [`docs/aztec/OXIDE_INTEGRATION.md`](../aztec/OXIDE_INTEGRATION.md) §5 (two accounts operated by the operator, `NEXT_PUBLIC_OXIDE=pilot`):

- Zero-value transfer: L2 block `82,308` (`0x2ff76e174df16c34064d6ce3eb67e885fad05590e2b267bc561a2c7c861607ac`)
- Deposit: `0.5821 DAI` via Ethereum `OxidePortal` (`0xCB99C58Fe81Ae6b2cB4835e46F7b703745879042`)
- Private payment: `0.2 DAI`, L2 block `82,317` (`0x133648265c5b9ec280fb3716af42644a040ee526eee72e318ce806d6a146b25f`)
- L1 withdrawal step 1: `0.2 DAI`, L2 block `82,366` (`0x01084467daf25ff05aca14d52d4688557f8c03f404c3f6146a62f145e5aa25ce`); step 2 settled in Ethereum block `26,580,071` (`0.1` received, `0.1` Oxide fee)

## Module Map (Ready to Extract as Standalone Package Once B3 Licence Is Confirmed)

| Layer | Repository File |
|---|---|
| Nitro attestation verification | `lib/aztec/oxide/{cbor,x509,nitro}.ts` |
| RFC 9180 HPKE sealing | `lib/aztec/oxide/{hpke,transport,fleet}.ts` |
| Digest & signature verification | `lib/aztec/oxide/{operation,enclave,enclave-keys,chain}.ts` |
| Single-block proving pipeline & anti-double-send journal | `lib/aztec/oxide/{pipeline,journal,send,split}.ts` |
| Deposit & two-step L1 exit | `lib/aztec/oxide/{deposit,withdraw}.ts` |
| Pins, fail-closed gate & disclosure | `lib/aztec/oxide/{pins,flag,consent}.ts` |
| Unit tests (75 tests incl. real Nitro attestation) | `test/unit/aztec/oxide/` |

## Open Privacy Disclosure (B4)

The enclave **sees** sender, recipient and amount inside HPKE (hosts/routers see ciphertext only) AND receives the spender's **master nullifier hiding key**, which derives per-app keys across other tokens. It cannot spend those notes, but could link which private notes were spent elsewhere. Any integrator **must** disclose this before consent (see `docs/aztec/OXIDE_INTEGRATION.md` §2 & §6).

## Re-verify Upstream Drift

```powershell
node scripts/aztec/vendor-oxide.mjs --check
```
