# Ledger Chat — 3-Minute Evaluator Guide (Aztec Apps & Reviewers)

> Current as of **23 December 2026**. Independent open-source project (`MIT OR Apache-2.0`), not affiliated with, endorsed by, or audited by Aztec Labs, the Aztec Foundation, XMTP Labs, human.tech, or Ledger SAS.

## What Ledger Chat Is

End-to-end encrypted direct messaging over **XMTP (MLS, RFC 9420)** paired with **in-browser Aztec 6.0.0 ("Tierra") private payments**, **ZKPassport** one-person-one-account binding, and an independent **Oxide** (2-of-2 proof + AWS Nitro enclave) browser pilot.

## Verifiable Mainnet Evidence (Read-Only on Aztecscan)

| Flow | L2 Block | Transaction | Explorer |
|---|---|---|---|
| First private HLC payment (test token, operator accounts) | `29012` | `0x1eb2bb76ae52d876e0ef8e107bf9de5b83ce9cb42850a1a1a938cae3c24040a5` | [aztecscan](https://aztecscan.xyz/tx-effects/0x1eb2bb76ae52d876e0ef8e107bf9de5b83ce9cb42850a1a1a938cae3c24040a5) |
| First private cUSDC payment (beta, operator accounts) | `46420` | `0x2aab3a187a96f645d838abd3291331d859d421f28e36f29941e2921fbc212a13` | [aztecscan](https://aztecscan.xyz/tx-effects/0x2aab3a187a96f645d838abd3291331d859d421f28e36f29941e2921fbc212a13) |
| Oxide pilot — private transfer of `0.2 DAI` | `82317` | `0x133648265c5b9ec280fb3716af42644a040ee526eee72e318ce806d6a146b25f` | [aztecscan](https://aztecscan.xyz/tx-effects/0x133648265c5b9ec280fb3716af42644a040ee526eee72e318ce806d6a146b25f) |
| Oxide pilot — L1 withdrawal step 1 (`0.2 DAI`; L1 block `26,580,071`) | `82366` | `0x01084467daf25ff05aca14d52d4688557f8c03f404c3f6146a62f145e5aa25ce` | [aztecscan](https://aztecscan.xyz/tx-effects/0x01084467daf25ff05aca14d52d4688557f8c03f404c3f6146a62f145e5aa25ce) |
| Alpha transfers (11 Dec 2026) | `87158` / `87163` | `0x1d59224f…893f` / `0x2c7c8562…661` | See `docs/plan/PROTOCOLO_MAESTRO.md` §3.3 |
| Independent two-person evidence (R8 Level 2) | Pending archive | See [`docs/alpha/R8_LEVEL2_RECORD.md`](../alpha/R8_LEVEL2_RECORD.md) | — |

On chain, every private transfer hides sender, recipient, and amount; the public fee payer and fee amount remain visible.

## What We Do NOT Claim

- **No external audit yet** (`deployments/aztec-mainnet.json`: `"audit": null`, no auditor engaged).
- **Escrow, streams, and Ethereum portal** are testnet-only / undeployed and refused on Alpha until an external audit exists.
- **BN254:** per the 6 Dec 2026 Ethereum Foundation warning, Aztec proofs and ZKPassport proofs rely on BN254; messages do not. Full breakdown: [`/docs/bn254`](https://ledgerchat.org/docs/bn254).
- **Oxide pilot privacy:** the AWS Nitro enclave sees sender, recipient, amount, and the spender's master nullifier hiding key (question B4).
- **XMTP hosted network:** XMTP Labs closes its hosted network in early 2027; our self-hosted backend migration is in staging (`docs/xmtp/STAGING_MVP_RUNBOOK.md`).

## How a Reviewer Tests in Under 60 Seconds

1. **Read-only verification (zero setup):** clone `https://github.com/humanityledger/Ledger-Chat`, run:
   ```bash
   node scripts/check-forbidden-copy.mjs
   node scripts/aztec/vendor-oxide.mjs --check
   node scripts/aztec/check-artifact-sources.mjs
   ```
2. **Interactive evaluation:** request 2 reviewer invite codes directly from the operator (`humanityledger@icloud.com` or Signal) — **no real invite codes are stored in the repository**, and the chat opens for anyone with a passkey, without a passport scan. The private wallet for accounts opened with an Ethereum wallet and not verified is in exits-only mode after `2026-12-31T23:59:59Z` (R6 Option B).
3. **Key ecosystem specs:**
   - Oxide browser verification kit: [`docs/ecosystem/OXIDE_BROWSER_VERIFY_KIT.md`](../ecosystem/OXIDE_BROWSER_VERIFY_KIT.md)
   - G7 peer binding standard: [`docs/aztec/G7_BINDING_SPEC.md`](../aztec/G7_BINDING_SPEC.md)
   - Full claim-by-claim dossier: [`docs/EVALUATION_DOSSIER.md`](../EVALUATION_DOSSIER.md)
