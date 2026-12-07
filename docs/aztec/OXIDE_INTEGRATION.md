# Oxide in the private wallet: reconnaissance and spike (F2, 7 December 2026)

> **Status: switched off, and not a payment path yet.** `lib/aztec/oxide/` holds our checks of an Oxide
> enclave and the rules for sending. Nothing in the app imports it, `NEXT_PUBLIC_OXIDE` is empty, and no
> operation has been signed by a live enclave for us. `deployments/aztec-mainnet.json` → `oxide.stage` is
> `evaluating`; what the app may say about Oxide is generated from that entry (`lib/security/bn254.ts`,
> `/docs/bn254`). What exists and what is missing: §4.
> Every value below was read from the sources named next to it on 7 December 2026. Read them again
> before using any of them: Oxide is moving fast.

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
- Mainnet bridges (`v6-prod`, rollup version `2070860440`, the one we pin). Oxide's
  `docs/supported-assets.md` lists WETH, DAI, WBTC, AZTEC, sUSDS and steakUSDC; the live manifest
  `https://v6-prod.oxide.zk.money/v6/v6-prod/bridges/current.json` (updated 25 November 2026) holds only
  **DAI, sUSDS and steakUSDC**. The cap (DAI: 5,166) applies to each portal operation and, on Aztec, to
  each transfer and each note, change included. **USDC and USDT are not bridged**; zk.money swaps them
  to DAI before depositing.
- `portalOwner` in the manifest owns the factory that deploys portals, not a portal's funds.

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
- Licence: zkmoney-public is MIT, and its NOTICE covers `vendor/oxide` ("files with an SPDX header keep
  that license"; the Solidity sources carry Apache-2.0). The Oxide repository itself still has no
  top-level LICENSE at `e270827`. So anything vendored comes from zkmoney-public, and question B3 asks
  Aztec Labs to confirm it. Nothing is vendored today, apart from one test fixture (named in its file).

### What is written (`lib/aztec/oxide/`, switched off)

| File | What it does | Checked against |
| --- | --- | --- |
| `cbor.ts`, `x509.ts`, `nitro.ts` | Our own check of the AWS Nitro document: pinned root, chain, ES384, PCR0, keys | A real attestation from an Oxide enclave (28 May 2026) |
| `hpke.ts`, `transport.ts` | Seals a request to the enclave's key and opens its answer | RFC 9180 vector A.3.1 |
| `fleet.ts` | Oxide's HTTP framing and envelopes; an unsealed "answer" is never the enclave's | Oxide's client code; a double in tests, not a live enclave |
| `operation.ts` | The message the enclave signs, per note and per withdrawal; every signature must verify | The digest that Oxide's TypeScript and Noir tests pin |
| `enclave.ts`, `chain.ts`, `enclave-keys.ts` | Attestation → `PCR0_HASH()` → registered keys, then the signed answer | `TeeRegistry` ABI as verified on Etherscan |
| `journal.ts`, `send.ts`, `split.ts` | One payment is never sent twice; nothing is proved before the second check | Adversarial tests |
| `pins.ts`, `flag.ts`, `consent.ts`, `receive.ts`, `components/zk/wallet/oxide/` | Pins, the closed gate, the consent text and the visible second check | Tests; the texts are English until it is switched on |

Two checks we add to what Oxide's client does in TypeScript: it trusts the registry and does not read the
Nitro document, and it leaves the enclave's signatures for the contract to verify. We check both first.

### What is missing before a first payment

1. **The pipeline** (`OxidePipeline` in `send.ts`): simulate with the seed capsule, collect the offchain
   effects, build the `TokenOperation`, add the signature capsules, prove `[transfer, publish_da]`. In
   Oxide this is `l2_operations.ts`, `token_operations_collector.ts`, `capsules.ts` and the chain data
   source, plus the `OxideToken` artifact (`noir-projects/pinned-noir-artifacts.tar.gz`). To vendor from
   zkmoney-public with `VENDORED.md` (commit, hash of each file, our changes) and an entry in
   `docs/SUPPLY_CHAIN.md`.
2. **The wallet step** that uses it: the asset in the list, the send sheet, balances.
3. **A live run** (§9), which needs an account and funds from Stefan (BN-H4).
4. Answers B3 and B4 from Aztec Labs.

## 5. Values read on 7 December 2026 (verify again before use)

| Value | Read | Source |
| --- | --- | --- |
| Oxide repository | `github.com/aztec-labs-eng/oxide`, HEAD `e270827` | `git ls-remote` |
| zk.money vendored Oxide | commit `dab3d38be` (enclave code equal to release `3b5e1f7c8`) | zkmoney-public `README.md` |
| Release PCR0 | `4d28e5b10f51d67b1383f1cf738b567fe9e19efa6043d8470a5dad299d2e30c9e76e7493c0df7bb5e9c2cc2156348b73` | zkmoney-public `README.md` |
| `TeeRegistry` | `0x8b705C3519169F29850D156574ec377B686bd9CD` | bridges manifest; source verified on Etherscan |
| `TeeRegistry.PCR0_HASH()` | `0xf8c74ed4c30d08100cf653c802123b07a6880f3e2601e23d6bfd498d9db0423a`, **equal to keccak256 of the release PCR0** (computed by us) | read on Etherscan, 7 Dec 2026 |
| `TeeRegistry.ROLLUP_VERSION()` | `2070860440` | read on Etherscan, 7 Dec 2026 |
| `TEE_CERT_MANAGER`, `TEE_NITRO_VALIDATOR` | `0xe3DDDf3D…f5dd86`, `0x13114c5C…8039DF`, equal to the manifest | read on Etherscan, 7 Dec 2026 |
| Enclave fleet | `https://flt-v6.v6-prod.oxide.zk.money/rpc` | bridges manifest |
| DAI portal, L2 token | `0xCB99C58Fe81Ae6b2cB4835e46F7b703745879042`, `0x11d2bed21a36289fd6f6a6af93a546b5be7115caf957f0f700f42d56e25fe0a3` | bridges manifest |
| Rollup version | `2070860440` | Oxide `docs/supported-assets.md`; equals ours |
| DAI cap | 5,166 DAI per transaction and per note | Oxide `docs/supported-assets.md` |

`oxide.pins.verifiedOnChain` stays `false`: Etherscan is one reader, the portal's code and a live
enclave's registration have not been read yet, and a person records the result. The two commands of §9
do it.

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

`stage` stays `evaluating` until one operation of ours has been signed by a live enclave. Only Stefan
changes `stage`, `enabled`, `firstOperation` and `verifiedOnChain`, in a pull request.

## 9. Runbook for Stefan

**Step 1. No account, no funds, two minutes.** From the repository, with any Ethereum mainnet RPC:

```
# PowerShell
$env:ETH_RPC_URL="https://your-ethereum-rpc"
node scripts/aztec/oxide-preflight.mjs
npx tsx scripts/aztec/oxide-enclave-check.ts
```

The first reads the pins on Ethereum. The second asks a live enclave for its attestation and runs our
whole check on it. Both print JSON and must end with `"allPass": true` and `"ok": true`. Then run the
first again with the `tee` address that the second printed: `isTeeRegistered` must pass. Paste the three
reports here and set `verifiedOnChain: true` in a pull request. If either fails, change nothing and keep
the report: a new enclave release changes the PCR0, and then the pins must be read and reviewed again.

**Step 2. The first operation (BN-H4), once the pipeline of §4 exists.** A separate account, not your
main one: a Ledger Chat private wallet with Fee Juice for a few transactions and a small amount of DAI
bridged through zk.money (it arrives as OXDAI). Then one minimal transfer between two accounts of yours,
from a build with `NEXT_PUBLIC_OXIDE=on` that nobody else uses. Use our own Aztec node if possible: an
integrator reports that a public node stalled the wallet for minutes. No key goes into the repository
or to an agent.

**Step 3. Record it.** Transaction hash, block, the enclave's address and the PCR0 read that day, here;
`stage: spike` in the registry. Only then the reply to Aztec Labs' announcement
(`docs/outreach/2026-12-07-bn254/reply-joe-andrews.md`).
