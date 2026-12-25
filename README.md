<div align="center">

<a href="https://ledgerchat.org/chat">
<picture>
<source media="(prefers-color-scheme: dark)" srcset="assets/readme/hero-dark.webp">
<img src="assets/readme/hero-light.webp" width="100%" alt="Ledger Chat. Speak freely. Pay privately. Messages, calls and private payments in one conversation. Beside the words, an open folding phone shows the app with example data: the list of chats on the left, and on the right a conversation with Jonas that holds a confirmed private payment of 25 cUSDC.">
</picture>
</a>

# Ledger Chat

**Encrypted messages and private payments in one conversation.**

No phone number. No email. One passkey opens your account.

**[Open Ledger Chat](https://ledgerchat.org/chat)** · [Join the payments beta](https://ledgerchat.org/beta) · [How it works](#how-it-works) · [Built to scale](#built-to-scale) · [Run it locally](#run-it-locally) · [Contribute](#contribute)

[![Messages: MLS over XMTP](https://img.shields.io/badge/messages-MLS_over_XMTP-141900?style=flat-square&labelColor=626554)](#how-it-works)
[![Payments: closed beta on Aztec Alpha](https://img.shields.io/badge/payments-closed_beta_on_Aztec_Alpha-141900?style=flat-square&labelColor=626554)](#where-we-are-today)
[![External audit: none yet](https://img.shields.io/badge/external_audit-none_yet-8f5b00?style=flat-square&labelColor=626554)](#where-we-are-today)
[![Licence: MIT or Apache 2.0](https://img.shields.io/badge/licence-MIT_or_Apache_2.0-c8fa00?style=flat-square&labelColor=141900)](#licence)

</div>

## Where we are today

> [!IMPORTANT]
> **25 December 2026.** Chat is open to everyone. Private payments are a **closed technical beta** on Aztec Alpha: at most 100 invited members, in cUSDC, never more than 100 cUSDC per payment, until 23 February 2027. **There is no external audit, and no auditor is engaged.** Aztec Alpha carries real value and is early software.

> [!NOTE]
> Ledger Chat is an independent open source project. It is not affiliated with, endorsed by or connected to Ledger SAS or Ledger hardware wallets. We will never ask for your recovery phrase.

## Why Ledger Chat

You agree on a price in one app, copy a long address into another, and leave the amount on a public chain for good. Ledger Chat keeps the agreement and the payment in the same conversation, and keeps the amount between the two of you.

* **Talk without giving your number.** A passkey on your device opens the account. That is all it takes to chat.
* **Pay the person you are talking to.** The payee is the Aztec address bound by cryptography to that contact. Nobody types it and nobody pastes it.
* **Keep the amount private.** Your device proves the payment is valid. The network never learns how much you sent or who received it.
* **Check us.** The code is open, and the limits are written next to the promises.

## Talk, call, pay

<img src="assets/readme/screens.webp" width="100%" alt="Three screens of Ledger Chat with example data. Talk: the list of chats. Call: an incoming voice call from Ana, with Decline, Message and Answer. Pay: a private payment of 1.20 cUSDC while the device makes the proof.">

<sub>Screens of the app as it is today, with example data.</sub>

<!-- DEMO VIDEO (15 to 20 s, chat to private payment). Record and upload as described in assets/launch/README.md, then paste the github.com/user-attachments URL on the line below, alone on its line. -->

| What you get | How it works | State |
|---|---|---|
| **Messages** | Direct and group chats, voice notes, photos, polls and reactions, encrypted end to end with MLS (RFC 9420) through XMTP | Live |
| **Calls** | Voice, video and screen sharing, encrypted in transit between devices, with a relay when a network blocks the direct path | Live |
| **Private payments** | An Aztec account inside your browser: send, request, shield and unshield without leaving the chat | Closed beta |
| **Files** | Encrypted in your browser before they are uploaded. The key travels inside the encrypted message | Live |
| **Communities** | Private ones are encrypted MLS groups. Public ones are open, our server stores their posts, and the app says so | Live |
| **Verified people** | An optional proof from the chip of a passport or ID card, through ZKPassport. We never receive the document. Sending cUSDC requires it | Live |
| **Gifts** | Numbered objects to give in a chat, free, three a day. They live on our server, not on a blockchain | Live |
| **Your AI agent** | [`ledgerchat-agent`](packages/ledgerchat-agent) lets Claude Code, or any MCP client, ask for your approval in the chat | Built, first live run under way |
| **Android** | A chat edition with no wallet and no payments, in [`android/`](android) | In preparation |

The interface speaks English, Spanish, Russian, German and Chinese.

## How it works

<img src="assets/readme/architecture.webp" width="100%" alt="Architecture. Your browser holds the wallet, the message store, the G7 peer check and the Aztec PXE. Messages go to the XMTP network as MLS ciphertext. Payments go to Aztec Network Alpha as a proof, encrypted notes and a public fee, and Aztec settles on Ethereum. The Ledger Chat server handles sign in, presence, encrypted files and public posts, with no keys and no direct message content.">

1. **Talk.** Your device encrypts each message and XMTP carries it. XMTP sees which inboxes exchange traffic, never what they say.
2. **Verify.** Before the first payment, your device checks a proof that the Aztec address belongs to the same XMTP inbox as the chat, and pins it. We call it G7. It passes its unit tests. A run between two independent people is not archived yet. ([specification](docs/aztec/G7_BINDING_SPEC.md))
3. **Pay.** Your browser builds a zero knowledge proof of the transfer. Only the proof, nullifiers, encrypted notes and a public fee leave the device. Aztec verifies them and settles on Ethereum.

<div align="center">

<img src="assets/launch/payment-progress.gif" width="320" alt="The payment card moving through its real stages: checking the fee, making the proof on this device, sent to Aztec, settled.">

<sub>The payment card of the private wallet, with example data.</sub>

</div>

## Built to scale

Our goal is a messenger where paying is as natural as talking, for anyone, on Ethereum. One rule guides the design: **the work that grows with people should not pile up on our server, and neither should their secrets.**

| Layer | How it grows | Today |
|---|---|---|
| **Proofs** | Every device proves its own payments, so each new person brings the computing power they need | Running in the beta |
| **Payments** | They settle on Aztec, and Aztec settles on Ethereum. We run no sequencer, no prover and no bridge | Aztec Alpha |
| **Messages** | They travel as ciphertext over XMTP. Next, over an open source XMTP backend that we run ourselves | Hosted by XMTP Labs; our own backend answers in staging |
| **Server** | It holds no wallet keys and no direct messages. Rate limits and queues live in Redis, and busy reads can move to a replica, so instances can be added | Ready in code; production runs one instance and one database |
| **Open tabs** | A test in CI fails if a visible tab asks our server for 0.2 background requests per second or more. With the event stream on, the ceiling drops to 0.06 | [Enforced](test/unit/scale/polling-budget.test.ts) |
| **Call set up** | [Ledger Relay](relay), a small service that any community or company can run | Live for calls; files and notifications in design |

**What we have not proved yet.** The full load test is [written and has not been run](docs/ops/LOAD_TEST_40K.md). Until it runs, we publish no user count and no throughput, and we claim no record. When it does, the method and the numbers will be in the open, good or bad. The full plan: [`docs/SCALABILITY_PLAN.md`](docs/SCALABILITY_PLAN.md).

## What is private and what is not

| Stays private | Can be seen |
|---|---|
| What you write in direct chats, groups and private communities | That two XMTP inboxes exchange messages, and when |
| How much you pay and who receives it | That a transaction happened, its fee, and **the account that paid the fee, which today is yours** |
| Your keys, which stay on your device | Posts in public communities and Status, which our server stores |
| The content of your files | Your IP address to the other side of a call, unless you turn on "Hide my IP address" |

Two limits worth knowing:

* **Your browser keeps a copy of your messages that is not encrypted.** The XMTP browser SDK writes it in the clear. Keep your device locked. ([details](docs/security/XMTP_DB_KEY.md))
* **The BN254 curve is weakened.** On 6 December 2026 the Ethereum Foundation advised treating it as insecure. Your messages do not use it. Aztec and ZKPassport proofs do. ([layer by layer](https://ledgerchat.org/docs/bn254))

Everything on one page: [`docs/TRUST.md`](docs/TRUST.md).

## Where we are going

| Next | Why it matters | State |
|---|---|---|
| **Our own XMTP backend** | XMTP Labs closes its hosted network in early 2027, and every direct message uses it today. This comes first | In staging, no user moved yet ([plan](docs/xmtp/SELF_HOSTED_MIGRATION.md)) |
| **A payment between two independent people** | Every payment archived so far went between accounts of the operator | Waiting for archived evidence ([record](docs/alpha/R8_LEVEL2_RECORD.md)) |
| **A second lock beside the proof** | Oxide, by Aztec Labs, adds an enclave check for funds bridged through it, on top of BN254 proofs | Pilot with two operator accounts, off for everyone else ([notes](docs/aztec/OXIDE_INTEGRATION.md)) |
| **Load test, second instance, read replica** | To replace design with measured numbers | Code ready, not run and not turned on |
| **Private network fees** | So the account that pays the fee stops being public | Written, off ([design](docs/PRIVATE_FEES.md)) |
| **Escrow and payment streams** | Agreements that settle inside the chat | Aztec test network only |
| **Ethereum portal** | Move value between Ethereum and the private wallet | Written and tested, deployed nowhere ([design](docs/PORTAL.md)) |

## Evidence on chain

Private payments already run on Aztec Alpha. Do not take our word for it: open the transactions.

<details>
<summary><b>See the transactions</b></summary>

<br>

Network: Aztec Alpha 6.0.0 "Tierra", on Ethereum mainnet. All of them went between accounts run by the operator.

| What | Block | Transaction |
|---|---|---|
| First private payment, 14 November 2026, in a test token without value | L2 29012 | [`0x1eb2…40a5`](https://aztecscan.xyz/tx-effects/0x1eb2bb76ae52d876e0ef8e107bf9de5b83ce9cb42850a1a1a938cae3c24040a5) |
| First payment from the wallet screen, 14 November 2026 | L2 29771 | [`0x0a33…cc94`](https://aztecscan.xyz/tx-effects/0x0a333fc0b698454e51f28d8ee18dcf3174a21605479a40a67568d4295c6fcc94) |
| A new user, first payment from a new account | L2 29923 | [`0x14a7…ef49`](https://aztecscan.xyz/tx-effects/0x14a71087ff658c6d85d37e11a79b487f46aff73b0eea1b4252ece00ebf8bef49) |
| First private transfer in cUSDC between two beta accounts, 23 November 2026 | L2 46420 | [`0x2aab…2a13`](https://aztecscan.xyz/tx-effects/0x2aab3a187a96f645d838abd3291331d859d421f28e36f29941e2921fbc212a13) |
| Oxide pilot, private payment, 7 December 2026 | L2 82317 | [`0x1336…b25f`](https://aztecscan.xyz/tx-effects/0x133648265c5b9ec280fb3716af42644a040ee526eee72e318ce806d6a146b25f) |

Sources: [`deployments/aztec-mainnet.json`](deployments/aztec-mainnet.json) and [`docs/EVALUATION_DOSSIER.md`](docs/EVALUATION_DOSSIER.md).

</details>

## Run it locally

You need Node 22 and Docker.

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

Then check our claims yourself:

```bash
npm run test:run          # unit and integration tests
npm run test:contracts    # Solidity contracts
npm run check:copy        # fails if these pages claim what the code does not support
```

More in [`docs/QUICKSTART.md`](docs/QUICKSTART.md).

## Find your way around

| Path | What lives there |
|---|---|
| [`app/`](app), [`components/`](components) | The web app, its screens and its API (Next.js 15, React 19) |
| [`lib/xmtp/`](lib/xmtp), [`lib/chat/`](lib/chat) | Encrypted messaging, files and device sync |
| [`lib/aztec/`](lib/aztec) | The private wallet, the PXE in the browser and the G7 check |
| [`contracts/aztec/`](contracts/aztec) | Aztec contracts: escrow, streams, identity, portal token |
| [`contracts/portal/`](contracts/portal) | The Ethereum portal, in Solidity |
| [`relay/`](relay) | Ledger Relay, with the steps to run your own |
| [`packages/ledgerchat-agent/`](packages/ledgerchat-agent) | The bridge for AI agents, over MCP |
| [`deployments/`](deployments) | What is deployed, with addresses, hashes and switches |
| [`docs/`](docs) | Specifications, decisions and evidence |

**Sister repositories.** [`ledger-record`](https://github.com/humanityledger/ledger-record) seals notes and files for the members of one conversation; the version the app uses is in [`vendor/ledger-record`](vendor/ledger-record). [`ledger-relay`](https://github.com/humanityledger/ledger-relay) is a snapshot of this repository from November 2026; the relay itself lives here, in [`relay/`](relay). [`aztec-packages`](https://github.com/Ledger-Chat/aztec-packages) is our fork of the Aztec monorepo.

**If you are reviewing the project,** start with [`docs/audit/START_HERE.md`](docs/audit/START_HERE.md) and then [`docs/EVALUATION_DOSSIER.md`](docs/EVALUATION_DOSSIER.md).

## Questions people ask

<details>
<summary><b>Do I need crypto or a passport to chat?</b></summary>

<br>

No. A passkey is enough. Sending cUSDC needs a ZKPassport check and an invitation to the closed beta.

</details>

<details>
<summary><b>Can you read my messages?</b></summary>

<br>

Not your direct chats, your groups or your private communities. Our server never receives their content. We can read posts in public communities and Status, because our server stores them.

</details>

<details>
<summary><b>Who holds my money?</b></summary>

<br>

You do. Ledger Chat holds no user funds and issues no token with value. cUSDC is issued by human.tech. If we ever stop new payments, members can still move their own funds out.

</details>

<details>
<summary><b>Who pays the network fee?</b></summary>

<br>

Each account pays its own, in Fee Juice. A contact can also cover it for you with a fee link. Ledger Chat sponsors no fees.

</details>

## Contribute

If you believe a private conversation should be able to hold a private payment, help us build it.

* **Star the repository** so that more people find it.
* **Read [`CONTRIBUTING.md`](CONTRIBUTING.md)** before your first pull request. Translations, accessibility, documentation and load testing are good places to begin.
* **Found a vulnerability?** Report it in private, as [`SECURITY.md`](SECURITY.md) explains. Please do not open a public issue.
* **Anything else:** `help@ledgerchat.org`

## Licence

[MIT](LICENSE-MIT) or [Apache 2.0](LICENSE-APACHE), as you prefer. The names and logos are covered by [`TRADEMARKS.md`](TRADEMARKS.md), and third party material by [`NOTICE`](NOTICE).

Ledger Chat is built on XMTP, Aztec Network and Ethereum. It is not affiliated with, endorsed by or audited by Aztec Labs, the Aztec Foundation, XMTP Labs or human.tech.
