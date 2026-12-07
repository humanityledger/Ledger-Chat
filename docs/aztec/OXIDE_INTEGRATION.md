# Oxide in the private wallet (F2, 7 December 2026)

> **Status: a pilot for two accounts of our own.** On 7 December 2026 they used Oxide with real money: a transfer of 0, a deposit of
> 0.58 DAI, a private payment of 0.2 DAI and a withdrawal of 0.2 DAI to Ethereum (§5). For everyone else it is off: `NEXT_PUBLIC_OXIDE=pilot` and
> `deployments/aztec-mainnet.json` → `oxide.stage` is `spike`. What the app may say about Oxide is
> generated from that entry (`lib/security/bn254.ts`, `/docs/bn254`).
> Deposits from Ethereum go straight to Oxide's portal (`deposit.ts`, at most 5 DAI while this is a test).
> Withdrawals to Ethereum are `withdraw.ts` (§10).
> `NEXT_PUBLIC_OXIDE=pilot` opens all of it only to the accounts in `OXIDE_PILOT_ACCOUNTS` (server only).
> The values below were read from the sources named next to them on 7 December 2026. Oxide is moving
> fast: read them again before using any of them.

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
- **That key is not limited to one token.** Each app's key derives from the master key and the app's public
  address (`computeAppNullifierHidingKey(master, app)`), so whoever holds it could recognise which of the
  account's private notes were spent in other tokens too. It cannot spend them. A payment of zero spends
  no note and does not send the key.
- Consequence for Ledger Chat: payments in an Oxide token are **not** private from the enclave
  operator. The consent text (§6) says both things. Question B4 asks Aztec Labs whether a key for one
  token could be enough (`docs/aztec/ASKS_FOR_AZTEC_LABS_2026-12.md` §8).

## 3. Does it fit our accounts?

- Our private wallet uses Schnorr accounts (`wallet.createSchnorrAccount`, `lib/aztec/wallet/client.ts`)
  on `@aztec-labs/*` 6.0.0 (`package.json`). Oxide's SDK pins the same scope and version, and its
  `buildSpendMetadata` **assumes a Schnorr account** (`docs/sdk/transfer.md`). It needs the account's
  secret key, salt and signing key, which our wallet derives on the device.
- Fees: `submit` pays from the sender's own Fee Juice unless a payment method is given, which matches
  our rule (fees in Fee Juice, no sponsored payer on Alpha).
- Verdict: **compatible**, shown by the live check (§5) with a Schnorr account of the same kind, not
  deployed and without funds. A payment that spends notes has not been tried.

## 4. How it would come into our code

- The SDK is **not on npm**, so the part that a transfer needs is vendored: `vendor/oxide/` (30 files) and
  Oxide's compiled token (`lib/aztec/artifacts/oxide-token-6.0.0.json`), from zkmoney-public `d3b7ea0`.
  `scripts/aztec/vendor-oxide.mjs` makes them again from a checkout and `--check` compares them with
  `VENDORED.json` (commit, hash of each file, our changes). See `docs/SUPPLY_CHAIN.md`.
- The token needs no trust in that file: its class id is computed from the code, and the address of the
  token from the class and its constants (portal, registry, name, decimals, cap). Both must equal our
  pins (`token.ts`), or nothing is registered.
- Licence: zkmoney-public is MIT, and its NOTICE covers `vendor/oxide` ("files with an SPDX header keep
  that license"). Both files are kept. The Oxide repository itself has no top-level LICENSE at
  `e270827`; question B3 asks Aztec Labs to confirm it.

### What is written (`lib/aztec/oxide/`, pilot only)

| File | What it does | Checked against |
| --- | --- | --- |
| `cbor.ts`, `x509.ts`, `nitro.ts` | Our own check of the AWS Nitro document: pinned root, chain, ES384, PCR0, keys | A real attestation from an Oxide enclave (28 May 2026) |
| `hpke.ts`, `transport.ts` | Seals a request to the enclave's key and opens its answer | RFC 9180 vector A.3.1 |
| `fleet.ts` | Oxide's HTTP framing and envelopes; an unsealed "answer" is never the enclave's | A live enclave (§5) |
| `operation.ts` | The message the enclave signs, per note and per withdrawal; every signature must verify | The digest that Oxide's TypeScript and Noir tests pin |
| `enclave.ts`, `chain.ts`, `enclave-keys.ts` | Attestation → `PCR0_HASH()` → registered keys, then the signed answer | `TeeRegistry` ABI as verified on Etherscan |
| `token.ts`, `token-class.ts` | The token's contract, balance | Its class and address, computed and equal to the pins |
| `pipeline.ts` | One transfer on one block: simulate, enclave, rehearse, prove, submit. Stops if the notes are not exactly this payment or change after the enclave signed | Live (§5): two real transactions |
| `journal.ts`, `send.ts`, `split.ts` | One payment is never sent twice; nothing is proved before the second check | Adversarial tests |
| `deposit.ts`, `OxideDeposit.tsx` | DAI from an Ethereum wallet into the portal. The portal is simulated first and its message must be the one our token looks for; exact approval; pinned values, freeze, limits and a live enclave checked before; salts from the wallet's signature, so another device finds the deposit | Oxide's Noir test values; the real portal, simulated (live check); one real deposit (§5) |
| `withdraw.ts`, `OxideExit.tsx` | DAI back to the person's Ethereum wallet, in two steps (§10). The message, the payee, the fee and the enclave's signature are checked here before each step; withdrawals are found again from the chain alone | Oxide's TypeScript and Noir test values; the live check (§10); one real withdrawal (§5) |
| `pilot.ts`, `/api/oxide/pilot` | Who sees Oxide in the pilot | Tests |
| `zero-payment.ts` | The payment of zero of the live check, for tests only; it cannot send | — |
| `wallet.ts`, `texts.ts`, `OxideCard.tsx` | Balance, sending and payments on their way, with the wallet's own rules (limits, one at a time, exits-only, public fee consent) | Tests; used with real funds in the pilot (§5) |
| `pins.ts`, `flag.ts`, `consent.ts`, `receive.ts`, `components/zk/wallet/oxide/` | Pins, the closed gate, the consent text and the visible second check | Tests; es, ru, de and zh are machine translations, not reviewed by a native speaker |

Two checks we add to what Oxide's client does in TypeScript: it trusts the registry and does not read the
Nitro document, and it leaves the enclave's signatures for the contract to verify. We check both first.

Why the signatures are checked on the device: **the token does not check the enclave's signature when a
payment is sent.** The recipient's wallet does, and drops a note whose signature is wrong. So the pipeline
checks every signature, and that Aztec already knows the enclave's registration, before it proves.

### What is missing

1. The exact enclave and release that signed the first payments were not written down; the wallet checked them at the time (§4).
2. Answers B3 and B4 from Aztec Labs, and a review by someone outside (B8).
3. A native speaker's review of the translations.
4. An outside review before the limit of 5 DAI or the pilot's list changes.

## 5. Evidence

### The live check of 7 December 2026

[Run 47817339171](https://github.com/humanityledger/Ledger-Chat/actions/runs/47817339171) of
`.github/workflows/oxide-live.yml` at commit `4c143699`, 12:16 UTC, three tests of three. It uses
throwaway accounts, no secrets and no funds, and repeats every Tuesday.

| Step | Result |
| --- | --- |
| Ethereum, block 26578280 | `PCR0_HASH()` equals keccak256 of our pin; the DAI portal names our token, our registry, DAI and our rollup version |
| A live enclave, `0xcb88d07f…bec6` | Its Nitro document, code, keys and registration pass our whole check |
| A transfer of zero OXDAI | Simulated on block 82103 of Aztec Alpha, its two notes signed by the live enclave `0x04ffc6ad…625e`, both signatures checked, rehearsed, proved in 10.7 s on the CI machine |
| The Aztec node (6.1.0) | `isValidTx`: **valid**, with the fee check skipped |
| Sent | **No** |

It does not show: spending notes, paying the fee, a transaction in a block, or a recipient seeing the money.

That run was in Node. The workflow's second job, "Oxide in Chromium", does the same in a browser with a
production build: the private wallet's own storage, simulator and prover, the browser's own requests to the
enclaves, and then the wallet's Oxide card with a balance read from Aztec (`components/chat/e2e/OxideHarness.tsx`,
only in test builds).

[Run 47823975671](https://github.com/humanityledger/Ledger-Chat/actions/runs/47823975671) at `6f61e8a8`, 7 December
2026, both jobs green. In Chromium: both notes signed by `0x04ffc6ad…625e` and checked on the page, proved in
49.5 s on the CI machine without cross-origin isolation, `isValidTx` **valid** (fee check skipped), nothing sent, the
card showing the balance of zero that it read. CORS: the enclaves allow any origin and our header.

### The first real operations, 7 December 2026

Made by Stefan in production, from the private wallet. Read afterwards on the public explorers.

| What | Where | Result |
| --- | --- | --- |
| Transfer of 0 | [Aztec `0x2ff76e17…07ac`](https://aztecscan.xyz/tx-effects/0x2ff76e174df16c34064d6ce3eb67e885fad05590e2b267bc561a2c7c861607ac) | Mined in block 82,308 at 16:27:23 UTC, fee 1.887 AZTEC |
| Deposit of 0.5821 DAI | Ethereum, at 16:32:59 UTC. The hash is not here because it names the person's address | Succeeded, 139,164 gas; in the private balance minutes later |
| **Payment of 0.2 DAI**, spending that deposit | [Aztec `0x13364826…b25f`](https://aztecscan.xyz/tx-effects/0x133648265c5b9ec280fb3716af42644a040ee526eee72e318ce806d6a146b25f) | Mined in block 82,317 at 16:38:11 UTC, fee 1.526 AZTEC. The other account found 0.2 |
| Withdrawal of 0.2 DAI, step 1 | [Aztec `0x01084467…25ce`](https://aztecscan.xyz/tx-effects/0x01084467daf25ff05aca14d52d4688557f8c03f404c3f6146a62f145e5aa25ce) | Mined in block 82,366 at 17:36:59 UTC, one message to Ethereum, fee 1.262 AZTEC |
| Withdrawal, step 2 | Ethereum block 26,580,071, at 18:15:35 UTC, 39 minutes later. The hash is not here, for the same reason | Succeeded. The portal paid 0.2 DAI: 0.1 to Oxide as its fee and 0.1 to the person. Gas 0.0000417 ETH |

An explorer shows that a private transaction was mined, not who paid whom or how much: the amounts above are what both accounts
showed on screen. `oxide.firstOperation` is the payment.

### Values read on 7 December 2026 (verify again before use)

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

`oxide.pins.verifiedOnChain` is `true` since the pilot: [run 47852835306](https://github.com/humanityledger/Ledger-Chat/actions/runs/47852835306)
read the registry's code hash, the portal's values and a live enclave on 7 December 2026, and simulated a deposit on the
real portal (its message is the one our token looks for; 149,874 gas).

Reproducing the enclave image: zkmoney-public `scripts/build-enclave.sh` (Linux x86_64, Docker buildx,
`nitro-cli` 1.5.0 and its v1.5.0 blobs) prints PCR0–2 to compare with the release values. We have not
run it.

## 6. Consent text (version 2, shown once per device before the first Oxide payment)

> Payments in DAI through Oxide are checked twice: by Aztec’s proof and by a hardware enclave (AWS Nitro)
> run by zk.money and Aztec Labs. Both must agree before funds can leave the bridge. The enclave sees who
> sends, who receives and how much. It also receives a key of your account that cannot spend your money,
> but could show which of your private notes were spent, in this and in other tokens. The servers around
> the enclave see only encrypted data. Taking funds out of Oxide needs a live enclave.
> [Learn more] [Continue] [Not now]

Adjust after Aztec Labs answers B4.

## 7. Open risks

- **Availability.** Withdrawals and refunds need a live enclave with the approved image; today the
  registered signers are run by Aztec Labs (L2BEAT). Anyone may register one, which we have not tried.
- **Privacy.** As §2: the enclave is a party to every operation.
- **Refunds after a freeze** are verified by Honk proofs (BN254 too) against the frozen archive.
- **Composability.** A contract cannot check Oxide note signatures (Oxide `docs/guide/introduction.md`),
  so our escrows and streams could not hold Oxide tokens as they are.
- **No USDC.** Dollars through Oxide are DAI, sUSDS or steakUSDC, not cUSDC.

## 8. Who decides

Only Stefan changes `stage`, `enabled`, `firstOperation` and `verifiedOnChain`, in a pull request.

## 9. Runbook for Stefan

**Step 1. Look at the live check.** GitHub → Actions → "Oxide live check" → Run workflow. It must be green;
the report is on the run's page. To run only the reading part on your computer:

```
# PowerShell
$env:ETH_RPC_URL="https://your-ethereum-rpc"
node scripts/aztec/oxide-preflight.mjs
npx tsx scripts/aztec/oxide-enclave-check.ts
```

If it is red, change nothing and keep the report: a new enclave release changes the PCR0, and then the
pins must be read and reviewed again.

**Step 2. The pilot, in production, for your own accounts only.**

1. Merge the pull request that sets `oxide.stage` to `"spike"` and `oxide.pins.verifiedOnChain` to `true`.
2. In Railway: `NEXT_PUBLIC_OXIDE=pilot` and `OXIDE_PILOT_ACCOUNTS=0xFIRST,0xSECOND` (the Ethereum addresses of the two
   accounts). The first is read when the site is built, so it needs a new deployment.
3. Open the private wallet with the first account: the Oxide card appears. With any other account it must not.
4. **Zero first.** Paste the second account's Aztec address as the recipient and press "Send a test of 0 DAI". It is a
   real transaction and costs only Fee Juice. Wait for "Confirmed". If this fails, stop: no DAI has moved.
5. **1 DAI.** "Add DAI from Ethereum", amount 1. The Ethereum wallet asks twice (approve, deposit). It appears in the
   balance when it reaches Aztec.
6. Send 0.5 to the second account, and find it there (add the first account's Aztec address under the recipient).

If a deposit does not appear: do not make another one. Press Refresh, or open the same account on another
device: it is searched on Ethereum from the account's own signature.

No key goes into the repository or to an agent.

**Step 3. Record it.** Transaction hash, block, the enclave's address and the PCR0 read that day, here and
in the registry (`stage: spike`, `firstOperation`, `verifiedOnChain: true`). Only then the reply to Aztec
Labs' announcement (`docs/outreach/2026-12-07-bn254/reply-joe-andrews.md`).

**Step 4. Switch it on for everyone.** `NEXT_PUBLIC_OXIDE=on` in Railway and a new build. To switch it off
again, remove the variable and build. The card disappears for everyone, people with a balance included:
the money stays in their Aztec account, but Ledger Chat is then no way to reach it. Once anyone holds OXDAI
here, prefer pausing new value on the server (`AZTEC_VALUE_MODE`, which stops every new Aztec payment, not only
these) and keep the card.

## 10. Withdrawals to Ethereum

**Step 1, on Aztec.** A private transaction spends the amount, keeps the change in this account and sends one message to the
portal: the executor, the hash of (recipient, tip), the amount and a random value. The enclave signs that message as it signs
notes. The pipeline refuses it unless there is exactly one message, for our order, and the notes add up. The same
transaction writes, encrypted to the account itself, all that step 2 needs (Oxide's `WithdrawalRecoveryChunk` event), so
another device finds it.

**The wait.** The portal only pays from blocks that Aztec has proved on Ethereum. We offer no tip to provers, so it takes as
long as the network's normal proofs.

**Step 2, on Ethereum.** Any wallet may send it and pays the gas. An enclave that passes our whole check signs that the message is in the
proved chain. We accept only its own signature, over the digest the portal computes. The call is simulated first. The portal pays Oxide's
`PlainWithdrawalExecutor` (pinned as `withdrawalExecutor`), which takes its fee (0.1 DAI, read from the contract each time)
and sends the rest to the address of step 1. `$isWithdrawalSpent` makes a second payment impossible.

**What can go wrong.** After step 1 the money depends on step 2: if Oxide had no live enclave with the approved code, it would wait.
Frozen portals are refused before step 1. The recipient is the connected wallet, never a typed address. Withdrawals stay
possible when Ledger Chat accepts no new value (exits-only mode).

**What the live check shows** (`test/live/oxide-enclave.live.test.ts`): a withdrawal of zero is signed by a live enclave,
proved and found valid by a node (not sent); and for a withdrawal of someone else that Ethereum has already paid, our code rebuilds
the same id, epoch and leaf, the signature that Ethereum accepted is of a registered enclave over our digest, and a live enclave
reads our request up to the owner's signature, which we do not have. A real withdrawal of ours is in §5.

## 11. Our own review of 7 December 2026, before asking anyone else

Done by the same author as most of the code, so it does not replace an outside review. Nothing found let someone take another
person's money. What was found and changed, each with a test:

| Found | What could happen | Now |
| --- | --- | --- |
| The card kept reading balances while a payment ran, which moves the private node to a newer block | The payment stopped with "Nothing was sent", more often with a deposit or withdrawal on its way | The card does not read meanwhile, and a payment first waits for reads that had begun |
| Sign-out deleted the record of payments still on their way | After signing in again, the same payment could be made twice | Sign-out keeps only their public hash and times, until they settle or expire |
| "Confirmed" was final when a block reached Ethereum, before its proof | If Aztec undid that block, the payment still said "Confirmed" | It is looked up until its block is proved |
| A wallet that lost its answer after sending a deposit was told "your DAI is still in your wallet" | A false sentence, and a second deposit | "Your wallet did not say whether it sent it", the deposit is searched for, and another one waits |
| A deposit in an Ethereum block that is undone kept its old place in the queue | "On its way" for ever, and no new deposits on that device | It is matched with its new place |
| One deposit that could not be stored held back the others | A balance that looked too low | Each one on its own |
| One enclave was asked; if it was down, the payment stopped | Failed payments when one enclave of several restarts | Up to three, each checked whole |
| The browser's only backup server for Ethereum (cloudflare-eth.com) refuses every request | Without Reown's server, no deposits or withdrawals | Two that answer (`config/mainnet-rpcs.ts`) |
| The public page did not name the account key that the enclave receives (the consent did) | People could think that it sees one payment only | /docs/bn254 says it |
| The live check ran once a week | Oxide could change its enclaves and we would learn it days later | Every day |

**Still open, before more people use it**

1. An outside review of `lib/aztec/oxide/`.
2. An Ethereum server of our own. Reown's and the two free ones promise nothing and have limits we do not control.
3. A way out that does not depend on the pilot's list: if an account leaves the list, or the flag goes off, its card disappears with
   its money behind it. The money is not lost (its keys and Oxide's contracts still work), but this app would not show it.
4. A payment that the network drops blocks the next one for up to 25 hours, because until then Aztec could still mine it.
5. A new Aztec version with another rollup, or a new Oxide release with another enclave code, needs a new build of ours before
   money can move again.
6. After a sign-out, payments received from someone who is not a chat contact appear again only when their address is added again.
7. No load test. On 7 December the server answered 6,896 requests in six hours with no 5xx error, which says little about many people.
