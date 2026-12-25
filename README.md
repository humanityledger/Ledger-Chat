<div align="center">

# Ledger Chat

**Encrypted messages and private payments in one conversation.**

Messages travel over XMTP (MLS, RFC 9420). Payments are proved on your device and settled privately on Aztec.

[Open Ledger Chat](https://ledgerchat.org/chat) · [Join the payments beta](https://ledgerchat.org/beta) · [Run it locally](#quick-start) · [How it works](#how-it-works) · [Security and limits](#security-and-limits) · [Evidence](#mainnet-evidence)

<sub>BUILT ON</sub>

<a href="https://aztec.network"><picture><source media="(prefers-color-scheme: dark)" srcset="public/brand/aztec/aztec-wordmark-paper.svg"><img src="public/brand/aztec/aztec-wordmark-ink.svg" width="112" alt="Aztec Network"></picture></a>

<img src="assets/launch/payment-progress.gif" width="320" alt="The payment card in the Ledger Chat private wallet moving through its real stages: checking the fee, making the proof on this device, sent to Aztec, settled. The card states what is visible on chain: that a transaction happened and its fee, not the amount, the sender or the recipient.">

<sub>The payment card of the private wallet as it is today, with example data. A real payment, captured on Aztec Alpha on 14 November 2026, is in [docs/readme](docs/readme/payment-card.jpg).</sub>

<!-- DEMO VIDEO (15 to 20 s, chat to private payment). Record and upload as described in assets/launch/README.md, then paste the github.com/user-attachments URL on the line below, alone on its line. -->

</div>

> [!IMPORTANT]
> **Status on 23 December 2026.** Anyone can open an account with a passkey and chat. Private payments run only in a **closed technical beta** on Aztec Alpha (6.0.0 "Tierra"): at most 100 invited members, in cUSDC, with a cap per payment and never more than 100 cUSDC (`ALPHA_MAX_AMOUNT`, `lib/protocol/fees.ts`), until 23 February 2027 (`cusdcBeta` in `deployments/aztec-mainnet.json`). **There is no external audit, and no auditor is engaged**, so nothing here is externally audited (`"audit": null`). Aztec Alpha carries real value and is early software. On 6 December 2026 the Ethereum Foundation advised treating BN254 as insecure (even classically); see our layer-by-layer breakdown at [`/docs/bn254`](https://ledgerchat.org/docs/bn254) (`lib/security/bn254.ts`). An Oxide (2-of-2 proof + AWS Nitro enclave) browser integration runs only as a **two-account operator pilot** (`oxide.stage: "spike"`, off for everyone else). Ledger Chat is not affiliated with, endorsed by or audited by Aztec Labs, the Aztec Foundation, XMTP Labs, human.tech or Ledger SAS.

> [!NOTE]
> Ledger Chat is an independent open-source project. It is not affiliated with, endorsed by or connected to Ledger SAS or Ledger hardware wallets. We will never ask for your recovery phrase.

## Why it matters

* **Pay where you agreed.** Request and send money inside the conversation, without copying an address into another app.
* **The amount and the people stay private.** On Aztec, a transfer shows that it happened and its fee. It does not show who paid, who was paid or how much.
* **Proofs are made on your device.** The browser runs Aztec's Private Execution Environment. Your keys and the amount never leave it.
* **You pay the person you are talking to.** The payee is the Aztec address cryptographically bound to the chat contact (G7). It is never typed, pasted or taken from a request. The binding is in code and unit tests; it has not yet been run between two different people (`docs/audit/START_HERE.md`, G7-R8).

## What it is

Ledger Chat is a web messenger. Direct messages are end-to-end encrypted by XMTP, which implements MLS; our server never sees their content. Next to the message box there is a private wallet: an Aztec account whose keys are derived on your device, from a passkey (WebAuthn PRF) or, for accounts opened with an Ethereum wallet, from a signature of that wallet; its proofs are built in the browser. Voice and video calls, encrypted attachments, communities, gifts and five interface languages complete it. The code is open, MIT OR Apache-2.0.

## How it works

<img src="assets/launch/architecture.png" width="900" alt="Architecture. Your browser holds the wallet, an encrypted message store, the G7 peer check and the Aztec PXE. Messages go to the XMTP network as MLS ciphertext. Payments go to Aztec Network Alpha as a proof, encrypted notes and a public fee; Aztec settles on Ethereum. The Ledger Chat server handles sign-in, presence and encrypted files, with no keys and no direct message content.">

1. **Talk.** Messages are encrypted on your device with MLS and relayed by the XMTP network. XMTP sees which inboxes exchange traffic, not what they say.
2. **Verify.** Before the first payment, your client checks a G7 proof that the other person's Aztec address belongs to the same XMTP inbox, and pins it. ([spec](docs/aztec/G7_BINDING_SPEC.md))
3. **Pay.** The PXE in your browser builds a zero-knowledge proof of the transfer and sends only the proof, nullifiers and encrypted notes to Aztec. Your own account pays the network fee in Fee Juice; Ledger Chat sponsors no fees. The recipient's wallet discovers the note and decrypts the amount.

## Security and limits

| Stays private | Is public or visible | Limits today |
|---|---|---|
| Message content (MLS) | That two XMTP inboxes exchange traffic | Payments: closed beta, invited members only |
| Payment amount, sender and recipient | That an Aztec transaction happened, and its fee | Cap per payment; at most 100 cUSDC on Alpha |
| Private keys, viewing keys, message database key | The account that pays the fee, so its transactions are linkable | Exits-only switch stops new payments at once, without a deploy |
| Posts in private communities (MLS) | Posts in public communities: our server stores them, and the app says so | Public communities are not end-to-end encrypted |
| Attachment keys (files are encrypted in the browser) | Your IP to call peers, unless "Hide my IP address" is on | No external audit report yet; BN254 weakened ([`/docs/bn254`](https://ledgerchat.org/docs/bn254)) |

Every transaction **with an archived hash in this repository** went between accounts run by the operator; independent two-person verification (R8 Level 2) awaits archived hashes and written consent in [`docs/alpha/R8_LEVEL2_RECORD.md`](docs/alpha/R8_LEVEL2_RECORD.md). Note also that XMTP Labs announced its hosted network closes in early 2027; our self-hosted backend migration is underway in [`docs/xmtp/SELF_HOSTED_MIGRATION.md`](docs/xmtp/SELF_HOSTED_MIGRATION.md), and after `2026-12-31T23:59:59Z` unverified wallet-only accounts remain exits-only on `/wallet` (R6 Option B). Read [`docs/TRUST.md`](docs/TRUST.md) for the one-page picture, [`SECURITY.md`](SECURITY.md) to report a vulnerability, and [`docs/EVALUATION_DOSSIER.md`](docs/EVALUATION_DOSSIER.md) for every claim with its evidence.

## Quick start

**Use it.** Open **[ledgerchat.org/chat](https://ledgerchat.org/chat)** and make a passkey: no phone number, no email, no passport. Sending cUSDC needs two more things: a ZKPassport verification and an invitation to the closed beta, at **[ledgerchat.org/beta](https://ledgerchat.org/beta)**.

**Run it locally** (Node 22, Docker):

```bash
git clone https://github.com/humanityledger/Ledger-Chat.git && cd Ledger-Chat
npm ci
POSTGRES_PASSWORD=postgres docker compose up -d postgres redis
cat > .env.local <<EOF
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/humanity_ledger"
REDIS_URL="redis://localhost:6379"
JWT_SECRET="$(node -e "console.log(require('crypto').randomBytes(48).toString('hex'))")"
NEXT_PUBLIC_APP_URL="http://localhost:3000"
EOF
npx prisma generate && npx prisma db push
npm run dev    # http://localhost:3000/chat
```

**Check the claims yourself:**

```bash
npm run test:run                          # unit and integration tests (Vitest)
node scripts/check-forbidden-copy.mjs     # no claim the code does not support
npm run test:contracts                    # Solidity, including the portal (Hardhat)
```

The aztec-nr contracts compile and run their TXE tests in CI with the official Aztec 6.0.0 toolchain ([`.github/workflows/aztec-contracts.yml`](.github/workflows/aztec-contracts.yml)). More in [`docs/QUICKSTART.md`](docs/QUICKSTART.md).

## Current status

| Component | State |
|---|---|
| Direct messages (XMTP v3, MLS) | Live |
| Private wallet: send, shield, unshield | Live on Aztec Alpha for beta members (cUSDC); first private cUSDC transfer in L2 block 46420, 23 Nov 2026 |
| Payment requests and cards in the chat | Live; incoming cUSDC is detected client-side via balance deltas (`lib/aztec/wallet/history.ts`, A-06 mitigation, no sender/txHash until upstream adds a private event) |
| Oxide 2-of-2 browser integration (pilot) | Mainnet pilot cycle completed 7 Dec 2026 (0.5821 DAI in → 0.2 DAI private pay, block `82317` → 0.2 DAI exit, block `82366`); client-side AWS Nitro attestation & signature check; `spike`, off for general users |
| G7 binding of chat identity to Aztec address | In code and unit tests; independent two-person Alpha hashes pending archive ([`docs/alpha/R8_LEVEL2_RECORD.md`](docs/alpha/R8_LEVEL2_RECORD.md)) |
| Self-hosted XMTP backend (early 2027 continuity) | Staging on `8.0.0-rc5`, SDK 8 loader tree-shaken behind flag (`NEXT_PUBLIC_XMTP_SELF_HOSTED`, off) |
| Voice and video calls, encrypted attachments | Live |
| Communities | Live. Private ones are MLS groups; public ones, since 22 Dec 2026, are open and not end-to-end encrypted |
| Gifts, first edition | Live since 23 Dec 2026: free, three a day for each account, numbered, kept on our server. Not on a blockchain. The version for Base is written and tested, and deployed nowhere ([`docs/gifts/README.md`](docs/gifts/README.md)) |
| Agent bridge | `ledgerchat-agent` 3.1.0 in [`packages/ledgerchat-agent`](packages/ledgerchat-agent): your AI agent asks for your approval in Ledger Chat |
| Escrow and payment streams (aztec-nr) | Testnet only; refused on Alpha until their internal release (ADR 007) and a recorded deployment |
| Ethereum portal and receiver addresses | Written and tested in CI; deployed nowhere |
| External audit | None yet; no auditor is engaged |

Full table with evidence: [`docs/EVALUATION_DOSSIER.md` §1](docs/EVALUATION_DOSSIER.md#1-status-as-of-25-november-2026). Daily changes: [`docs/STATUS.md`](docs/STATUS.md).

## Mainnet evidence

Every row is read from [`deployments/aztec-mainnet.json`](deployments/aztec-mainnet.json) unless another source is named. Network: Aztec Alpha v6.0.0 "Tierra", L1 chain 1, rollup version 2070860440. All of these went between accounts run by the operator; a payment between two independent people (R8 Level 2) is still pending.

| What | Block | Transaction |
|---|---|---|
| Test token deployed (since retired) | L2 28992 | [`0x1b10…7d1c`](https://aztecscan.xyz/tx-effects/0x1b1031703d15a1cd77507a241c8d3715fb6b80baf484fc9676ad968f3ae47d1c) |
| First private payment (0.10 of that test token) | L2 29012 | [`0x1eb2…40a5`](https://aztecscan.xyz/tx-effects/0x1eb2bb76ae52d876e0ef8e107bf9de5b83ce9cb42850a1a1a938cae3c24040a5) |
| Private payment from the wallet screen, 14 Nov 2026 | L2 29771 | [`0x0a33…cc94`](https://aztecscan.xyz/tx-effects/0x0a333fc0b698454e51f28d8ee18dcf3174a21605479a40a67568d4295c6fcc94) |
| New user: Fee Juice deposit on Ethereum | L1 26415154 | [`0x8bb8…2cbd`](https://etherscan.io/tx/0x8bb89e6c377f28e055e5d7ff8f5809ddaa60585e63783ab416796d598d022cbd) |
| New user: first payment from the new account | L2 29923 | [`0x14a7…ef49`](https://aztecscan.xyz/tx-effects/0x14a71087ff658c6d85d37e11a79b487f46aff73b0eea1b4252ece00ebf8bef49) |
| First private cUSDC transfer, 23 Nov 2026 ([`docs/EVALUATION_DOSSIER.md`](docs/EVALUATION_DOSSIER.md)) | L2 46420 | [`0x2aab…2a13`](https://aztecscan.xyz/tx-effects/0x2aab3a187a96f645d838abd3291331d859d421f28e36f29941e2921fbc212a13) |
| Oxide pilot: private payment | L2 82317 | [`0x1336…b25f`](https://aztecscan.xyz/tx-effects/0x133648265c5b9ec280fb3716af42644a040ee526eee72e318ce806d6a146b25f) |
| Oxide pilot: withdrawal ([`EXECUTION_LEDGER.md`](EXECUTION_LEDGER.md)) | L2 82366, paid on L1 26580071 | not archived here |

## Built on Aztec

Aztec 6.0.0 "Tierra" (Alpha V6) · aztec-nr `v6.0.0` · `@aztec-labs/*` 6.0.0 · `EmbeddedWallet` with the PXE in the browser · gas limits from simulation · Fee Juice paid by each account · token classes checked against held artifacts before use. How each piece follows Aztec's own patterns, and where it does not yet: [`docs/AZTEC.md`](docs/AZTEC.md) and [`docs/AZTEC_ALIGNMENT_AUDIT.md`](docs/AZTEC_ALIGNMENT_AUDIT.md).

## Documentation

| For | Read |
|---|---|
| A reviewer or evaluator | [`docs/aztec-listing/EVALUATOR_GUIDE.md`](docs/aztec-listing/EVALUATOR_GUIDE.md) and [`docs/audit/START_HERE.md`](docs/audit/START_HERE.md) |
| Every claim with its source | [`docs/EVALUATION_DOSSIER.md`](docs/EVALUATION_DOSSIER.md) |
| BN254 & Oxide assessment | [`docs/aztec/OXIDE_INTEGRATION.md`](docs/aztec/OXIDE_INTEGRATION.md) and [`/docs/bn254`](https://ledgerchat.org/docs/bn254) |
| Trust, limits and what is public | [`docs/TRUST.md`](docs/TRUST.md) |
| The Aztec integration | [`docs/AZTEC.md`](docs/AZTEC.md) |
| The design: what comes from Aztec Network and what is ours | [`docs/design/BRAND.md`](docs/design/BRAND.md) |
| Contributing | [`CONTRIBUTING.md`](CONTRIBUTING.md) |

## Licence

MIT OR Apache-2.0 ([`LICENSE`](LICENSE)). Names and marks: [`TRADEMARKS.md`](TRADEMARKS.md). Built on Aztec Network; ownership and copyright in [`LICENSE`](LICENSE) and [`NOTICE`](NOTICE). Contact: `help@ledgerchat.org`.
