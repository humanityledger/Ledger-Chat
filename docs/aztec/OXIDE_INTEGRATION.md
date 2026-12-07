# Oxide in the private wallet: reconnaissance (F2.0, 7 December 2026)

> **Status: reading only. Nothing of Oxide is in Ledger Chat's code or build.**
> `deployments/aztec-mainnet.json` → `oxide.stage` is `evaluating`. What the app may say about Oxide is
> generated from that entry (`lib/security/bn254.ts`, `/docs/bn254`); this file changes none of it.
> Every value below was read from the sources named next to it on 7 December 2026. Read them again
> before using any of them: Oxide is moving fast and some values come from a third party.

## 1. What Oxide is (from its own documentation)

Source: `github.com/aztec-labs-eng/oxide` at `e270827` (public; `docs/guide`, `docs/sdk`,
`docs/supported-assets.md`).

- A token bridge between Ethereum and Aztec. A portal on Ethereum (`OxidePortal`) holds one ERC-20;
  a private token on Aztec (`OxideToken`, no public balances) represents it.
- Every transaction passes two independent checks: Aztec's proof, and an AWS Nitro enclave that checks
  that the amounts balance and signs the result. The portal releases tokens only when both pass.
- The enclave is stateless and signs *validity conditions* (anchor block, required nullifiers, the
  set of notes and withdrawals of the creating transaction). Each later enclave checks them again, a
  wallet checks them when it syncs incoming notes, and the L1 portal checks them before it pays.
- `TeeRegistry` (Ethereum) registers only enclaves whose PCR0 equals its immutable `PCR0_HASH`, with an
  attestation at most one hour old. Registration sends an L1→L2 message that every spend proves.
- `OxidePortal` has no owner. Anyone can freeze it when Aztec's registry names another canonical
  rollup; after a freeze, three refund flows return tokens with Honk proofs against the frozen archive.
- Mainnet bridges (`v6-prod`, rollup version `2070860440`, the one we pin): WETH, DAI, WBTC, AZTEC,
  sUSDS and steakUSDC, each with a per-transaction cap (DAI: 5,166) and a deposit bucket. **USDC and USDT
  are not bridged**; zk.money swaps them to DAI before depositing. The addresses are published in the
  bridges manifest `https://v6-prod.oxide.zk.money/v6/v6-prod/bridges/current.json` (not reachable
  from our build environment on 7 Dec; read it from a browser).

## 2. What the enclave sees (decides the consent text)

Source: `aztec-labs-eng/zkmoney-public` at `d3b7ea0`, `vendor/oxide/yarn-project/tee-enclave/src/signer.ts`
and `vendor/oxide/yarn-project/oxide-lib-tee/src/types.ts`; Oxide `docs/sdk/index.md`, `docs/sdk/signer.md`.

- Requests are sealed with HPKE (DHKEM P-256, HKDF-SHA256, AES-128-GCM) to the enclave's registered
  key. **The host and the router see only ciphertext.**
- **Inside the enclave**, a transfer request carries, for each spent note: the note (owner, amount,
  randomness), the owner's full address preimage (public keys, partial address) and the owner's
  **master nullifier hiding key**; and for each created note its owner and amount. Withdrawals carry
  the amount, the prover tip and the executor payload hash.
- So the enclave learns sender, recipient and amount of every operation it signs, and with the master
  nullifier hiding key it could recognise the sender's nullifiers. This matches L2BEAT's note that the
  enclave "reads the operations it handles". The description "attests validity without learning what
  the operation contains" holds for the host and the router around the enclave, not for the enclave.
- Consequence for Ledger Chat: payments in an Oxide token are **not** private from the enclave
  operator. The consent text in §6 says so. Whether the master nullifier hiding key exposes notes of
  other tokens or apps is question B4 for Aztec Labs (`docs/aztec/ASKS_FOR_AZTEC_LABS_2026-12.md` §8).

## 3. Does it fit our accounts?

- Our private wallet uses Schnorr accounts (`wallet.createSchnorrAccount`, `lib/aztec/wallet/client.ts`)
  on `@aztec-labs/*` 6.0.0 (`package.json`). Oxide's SDK pins the same scope and version, and its
  `buildSpendMetadata` **assumes a Schnorr account** (`docs/sdk/transfer.md`). It needs the account's
  secret key, salt and signing key, which our wallet derives on the device.
- Fees: `submit` pays from the sender's own Fee Juice unless a payment method is given, which matches
  our rule (fees in Fee Juice, no sponsored payer on Alpha).
- Verdict: **compatible on paper.** To be proven by the spike (F2.5): one zero or minimal transfer
  with a real enclave signature from one of our accounts.

## 4. How it would come into our code

- The SDK is **not on npm**. It is used from the Oxide monorepo (`./bootstrap.sh` builds circuits,
  contracts and packages with the Aztec 6.0.0 toolchain). zk.money vendors about 1,050 files of it
  under `vendor/oxide`.
- `fleet_signer.js` and `sign_migration.js` do not import the generated Noir bindings, so the signer
  can be vendored without the Noir build. `submit` (`l2_operations.js`) needs `OxideTokenContract`.
- Licence: the zk.money repository is MIT with a NOTICE; Oxide's Solidity sources carry
  `SPDX-License-Identifier: Apache-2.0`; the Oxide repository has no top-level LICENSE file at
  `e270827`. Question B3 asks Aztec Labs for the licence of the TypeScript packages before we vendor.
- Plan, behind `NEXT_PUBLIC_OXIDE=off` (not created yet):
  1. `vendor/oxide/` with `VENDORED.md` (origin commit, file hashes, our changes), kept in
     `test/unit/security/supply-chain-pins.test.ts`.
  2. `lib/aztec/oxide/pins.ts`: portal, L2 token, `TeeRegistry`, enclave URL and rollup version per
     asset, read from the bridges manifest and recorded in `deployments/aztec-mainnet.json` → `oxide`
     with `readOn` and `verifiedOnChain: false` until the read-only preflight confirms them.
  3. `FleetSigner.connect` as published: attestation → address → `TeeRegistry` registration → key
     match. We add our own check that `PCR0_HASH()` read on-chain equals the release PCR0 below.
  4. A send journal (simulate → sign → prove → send) so a reload never sends twice; amounts above
     `max_note_amount` refused or split in one transaction.
  5. UI: the asset is named "DAI · Oxide bridge (zk.money)", a visible "second check by a hardware
     enclave" step, and "The Oxide enclave did not answer. Nothing was sent." on failure. Never a silent
     fallback to a path without the enclave.
  6. Tests: wrong PCR0, unregistered key, enclave down, signature over another operation, double send
     after reload, amount over the cap.

## 5. Values read on 7 December 2026 (verify again before use)

| Value | Read | Source |
| --- | --- | --- |
| Oxide repository | `github.com/aztec-labs-eng/oxide`, HEAD `e270827` | `git ls-remote` |
| zk.money vendored Oxide | commit `dab3d38be` (enclave code equal to release `3b5e1f7c8`) | zkmoney-public `README.md` |
| Release PCR0 | `4d28e5b10f51d67b1383f1cf738b567fe9e19efa6043d8470a5dad299d2e30c9e76e7493c0df7bb5e9c2cc2156348b73` | zkmoney-public `README.md` |
| `TeeRegistry` | `0x8b705C3519169F29850D156574ec377B686bd9CD`, Keccak-256 of PCR0 equals its `PCR0_HASH()` (claimed; not read on-chain by us) | zkmoney-public `README.md` |
| Enclave fleet | `https://flt-v6.v6-prod.oxide.zk.money/rpc` | third party (xochi-fi/pxe-bridge#84, 2 Nov 2026); use the manifest's `enclaveUrl` |
| Rollup version | `2070860440` | Oxide `docs/supported-assets.md`; equals ours |
| DAI cap | 5,166 DAI per transaction and per note | Oxide `docs/supported-assets.md` |

Reproducing the enclave image: zkmoney-public `scripts/build-enclave.sh` (Linux x86_64, Docker buildx,
`nitro-cli` 1.5.0 and its v1.5.0 blobs) prints PCR0–2 to compare with the release values. We have not
run it.

## 6. Consent text (draft, shown once per device before the first Oxide payment)

> Payments in DAI through Oxide are checked twice: by Aztec's proof and by a hardware enclave (AWS
> Nitro) run by zk.money and Aztec Labs. Both must agree before funds can leave the bridge. The enclave
> sees who sends, who receives and how much, and the key that marks your spent notes for this token.
> Its operators' servers see only encrypted data. Withdrawals need a live enclave. [Learn more]
> [Continue]

Adjust after Aztec Labs answers B4.

## 7. Open risks

- **Availability.** Withdrawals and refunds need a live enclave with the approved image; today the
  registered signers are run by Aztec Labs (L2BEAT). Anyone may register one, which we have not tried.
- **Privacy.** As §2: the enclave is a party to every operation.
- **Refunds after a freeze** are verified by Honk proofs (BN254 too) against the frozen archive.
- **Composability.** A contract cannot check Oxide note signatures (Oxide `docs/guide/introduction.md`),
  so our escrows and streams could not hold Oxide tokens as they are.
- **No USDC.** Dollars through Oxide are DAI, sUSDS or steakUSDC, not cUSDC.

## 8. Next step and who decides

Stage stays `evaluating` until Aztec Labs answers B3 (licence, official pins) and B4 (what the enclave
sees). Then, with Stefan's approval: a spike branch `claude/oxide-spike` (§4, flag off), one minimal
transfer from an operator account funded by Stefan (BN-H4), and only then `stage: spike`.
