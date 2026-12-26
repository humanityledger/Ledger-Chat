import type { DocPage } from "../types";
import { chatWithoutDocument } from "../../access/chat-without-document";

/** Chat first, document later (docs/design/CHAT_WITHOUT_DOCUMENT.md): the texts follow the build switch. */
const OPEN = chatWithoutDocument();

export const architecture: DocPage = {
  slug: "architecture",
  href: "/docs/architecture",
  label: "Architecture",
  title: "Architecture overview",
  summary: "The parts that make up Ledger Chat, where each one runs, and what each one can see.",
  keywords: ["architecture", "system", "design", "diagram", "stack", "infrastructure", "servers", "components", "trust", "boundary", "zkpassport", "redis"],
  updated: "2026-11-29",
  blocks: [
    {
      t: "p",
      text: "Ledger Chat is a web application that connects your device to a small set of our own services and to two open networks. The most useful way to understand it is to ask, for each part, what it holds and what it can read.",
    },
    { t: "figure", kind: "architecture", caption: "Your device talks to our servers for accounts and communities, to XMTP for messages, and to blockchains for payments you sign." },
    { t: "h2", text: "The parts" },
    {
      t: "table",
      head: ["Part", "What it holds", "Can it read your direct messages?"],
      strongFirst: true,
      rows: [
        ["Your browser", "The Ledger Chat app, your message keys and your conversation history.", "Yes. This is where messages are encrypted and decrypted."],
        ["Your passkey and account key", "The key of your account, derived on your device after your passkey's biometric check, or held by your Ethereum wallet for accounts made before ZKPassport. It signs sign in messages and opens your private wallet.", "No. It is never given message content."],
        ["Ledger Chat servers", "Accounts, sessions, profiles, contacts, communities, two keyed fingerprints of each verified person with their verified name, the hash of a PIN if one is set, and the fallback relay.", "Only messages that took the fallback path, which are labelled."],
        ["XMTP network", "Encrypted messages waiting to be collected.", "No."],
        ["Ethereum and layer 2 networks", "Public payments you send from an Ethereum wallet you connect.", "No. Payments themselves are public."],
        ["Aztec network", "Private payment notes, on Aztec Alpha with a cap per payment and on the test network.", "No."],
      ],
    },
    { t: "h2", text: "Our servers" },
    {
      t: "p",
      text: "The web application runs on Next.js. A PostgreSQL database holds accounts and community data, and a Redis cache holds short lived state such as rate limits, online status and fallback messages waiting for delivery. Device linking codes and requests to add a device also live in Redis with their expiry, so any copy of the server can complete them.",
    },
    { t: "h3", text: "The identity perimeter" },
    {
      t: "p",
      text: "Every request passes through one piece of code before it reaches any route. It deletes any identity headers the browser sent, verifies the session cookie, and only then attaches the verified address for the route to use. A route cannot be tricked into acting for someone else by a forged header or a parameter in the address bar.",
    },
    {
      t: "ul",
      items: [
        "Requests that change data must come from our own origin, which blocks cross site request forgery.",
        "A content security policy with a fresh nonce on every request limits which scripts the page can run.",
        OPEN ? "An account that has not passed ZKPassport is refused by the pages and routes where new money starts, such as the payments beta." : "An account that has not passed ZKPassport is sent to verification before any page of the app or protected route answers it.",
        "Sign in, device linking and PIN checks are rate limited. The sign in, verification and add a device routes count per device rather than per network address, so people behind one mobile network do not share a limit.",
      ],
    },
    { t: "h2", text: "Services we rely on" },
    {
      t: "table",
      head: ["Service", "Used for", "What it receives"],
      strongFirst: true,
      rows: [
        ["ZKPassport", OPEN ? "Showing that a verified account belongs to one person" : "Showing that each account belongs to one person", "Its app on your phone reads your document and makes the proof. Our server checks the proof itself; when its own verifier cannot decide, it asks ZKPassport's verifier service, which then receives that proof."],
        ["XMTP", "Delivering direct messages", "Encrypted messages and the time they were sent."],
        ["Reown WalletConnect", "Connecting wallets, for older accounts and public payments", "Your wallet address and connection requests."],
        ["Resend", "Sending the emails you ask for: the closed beta application, email alerts and the newsletter", "The email address you give and the message."],
        ["Cloudflare R2", "Storing attachments", "Encrypted files only. The key never reaches it."],
        ["Ledger Relay, Google and Cloudflare STUN, Cloudflare TURN", "Setting up and relaying calls. Signalling runs on our own Ledger Relay, with the public PeerJS service only as a fallback when the relay does not answer", "Connection details and, for relayed calls, encrypted media."],
        ["Public blockchain RPC providers", "Reading balances and sending transactions", "Your address and the transactions you send."],
      ],
    },
    { t: "h2", text: "Known limits at scale" },
    {
      t: "p",
      text: "The web servers are stateless and can be run as many copies as needed. A few parts are not ready for that yet, and we list them so nobody is surprised:",
    },
    {
      t: "ul",
      items: [
        "Some rate limits are counted in the memory of each server, with a shared check only on the routes where it is configured, so with many copies such a limit applies per copy.",
        "Some views refresh by polling rather than by push, which adds load as the number of people online grows.",
        "Checking a ZKPassport proof takes about two seconds of processor time. Each server checks a few at a time and queues the rest for up to forty seconds, so a wave of sign ups waits rather than fails.",
      ],
    },
  ],
};

export const cryptography: DocPage = {
  slug: "cryptography",
  href: "/docs/cryptography",
  label: "Encryption",
  title: "Encryption in use",
  summary: "Every cryptographic mechanism in the product, where it applies, and where none applies yet.",
  keywords: ["crypto", "cryptography", "encryption", "keys", "cipher", "mls", "tls", "argon2", "argon2id", "signature", "jwt", "dtls", "srtp", "hmac", "passkey", "prf", "webauthn", "zkpassport", "ecdh"],
  updated: "2026-12-03",
  blocks: [
    {
      t: "p",
      text: "We use published standards and do not design our own ciphers. Most of the code that runs them comes from widely used libraries. ML-KEM-768 and X-Wing, used when you add a device or link a computer, are our own code: it matches the official vectors, it always works next to a classical key agreement, and nobody outside has reviewed it. This page lists each mechanism and what it protects.",
    },
    { t: "h2", text: "Mechanisms" },
    {
      t: "table",
      head: ["Protects", "Mechanism", "Notes"],
      strongFirst: true,
      rows: [
        ["Direct messages", "MLS ([RFC 9420](https://www.rfc-editor.org/rfc/rfc9420)) through XMTP", "Keys are created and kept in your browser, one set per device. The Welcome message that hands a device the secrets of a conversation is wrapped with X-Wing, a hybrid of ML-KEM-768 and X25519."],
        ["Calls", "DTLS-SRTP ([RFC 5764](https://www.rfc-editor.org/rfc/rfc5764))", "Negotiated between the two browsers by WebRTC."],
        ["Every connection", "TLS", "Between your browser and our servers, XMTP and RPC providers. To ledgerchat.org, browsers that support it agree the key with hybrid X25519MLKEM768."],
        ["Signing in", "ECDSA signatures on secp256k1, by the key a passkey opens (WebAuthn PRF) or by a wallet", "Over a Sign in with Ethereum message ([EIP-4361](https://eips.ethereum.org/EIPS/eip-4361))."],
        ["Your account key", "HKDF-SHA256 over the output of your passkey's WebAuthn PRF extension, giving a secp256k1 key", "Derived on your device after the biometric check and dropped after use. Older accounts use the key of their Ethereum wallet."],
        ["One person, one account", "A ZKPassport zero knowledge proof, then two HMAC-SHA256 fingerprints under a server secret", "The proof shows that the document is genuine and that the face matched, without revealing the document. The fingerprints let the server refuse a second account and cannot be tested against guesses without the secret."],
        ["Adding a device", "X-Wing and ECDH on P-256 together, HKDF-SHA256 and AES-256-GCM, with a pairing code from a slow hash of the new device's public key", "The account key travels sealed to the new device. The server relays public keys and ciphertext only."],
        ["Your identity card", "AES-GCM under a key the browser cannot export", "Kept only on your devices. See [Accounts and sign in](/docs/identity)."],
        ["Sessions", "JWT signed with HMAC-SHA256", "The algorithm is fixed on the server, so a token cannot downgrade it."],
        ["Your PIN", "Argon2id ([RFC 9106](https://www.rfc-editor.org/rfc/rfc9106))", "With a salt per account and a secret held only by the server."],
        ["Attachments", "AES-256-GCM with a key from HKDF-SHA256, a fresh secret per file", "Encrypted in your browser before upload. The key travels inside the encrypted XMTP message; a SHA-256 digest is checked before decrypting."],
        ["Posts in private communities created from 24 November 2026", "MLS through XMTP", "The first channel is an XMTP group. Our server keeps only its identifier."],
        ["Community invite links", "HMAC-SHA256", "So a link cannot be forged or altered."],
        ["Private payments wallet key", "HKDF-SHA256 over an EIP-712 signature by your account key", "Computed in your browser. The derived secret is never sent to our servers."],
        ["Private payments", "Zero knowledge proofs on Aztec, written in Noir", "Aztec Alpha, which settles on Ethereum mainnet, with a cap per payment. No external audit yet. See [Private payments on Aztec](/docs/zero-knowledge)."],
      ],
    },
    { t: "h2", text: "Post-quantum status", id: "post-quantum" },
    {
      t: "p",
      text: "Three layers already establish keys with hybrid ML-KEM-768 and X25519: the connection to ledgerchat.org, the XMTP Welcome messages, and the keys that travel when you add a device or link a computer. Payments, proofs and signatures remain classical and move with Aztec and Ethereum. The full analysis is in [Post-quantum plan](/docs/post-quantum).",
    },
    { t: "h2", text: "Where encryption does not apply yet" },
    {
      t: "p",
      text: "Some data is protected only by TLS on the way to our servers and by access controls once it is there. That means we can read it.",
    },
    {
      t: "ul",
      items: [
        "Messages that took the [fallback path](/docs/p2p-routing). They are labelled in the conversation.",
        "Posts and messages in public [communities](/docs/communities) and in those created before 24 November 2026.",
        "Your profile, your contacts and your community memberships.",
      ],
    },
    {
      t: "hint",
      tone: "info",
      text: "When any of these changes, this table changes with it, and the change is recorded in the [changelog](/changelog).",
    },
  ],
};

export const zeroKnowledge: DocPage = {
  slug: "zero-knowledge",
  href: "/docs/zero-knowledge",
  label: "Private payments on Aztec",
  summary: "How the private payments wallet works, what it hides, what it does not, and what runs on Aztec Alpha today.",
  keywords: ["zk", "zero knowledge", "aztec", "shielded", "private payment", "proof", "noir", "notes", "nullifier", "shield", "unshield", "send", "receive", "qr", "testnet", "privacy", "wallet", "escrow", "stream", "agreement", "alpha", "cusdc"],
  updated: "2026-11-29",
  blocks: [
    {
      t: "hint",
      tone: "warning",
      title: "Aztec Alpha: real network, no audit, small amounts",
      text: "The private payments wallet on ledgerchat.org runs on Aztec Alpha V6 (Tierra), settled on Ethereum mainnet, which Aztec itself describes as early, unaudited software where bugs, including critical ones, are expected. The wallet is built against Aztec 6.0.0; the public Alpha nodes report software version 6.1.0 on the same rollup and contracts. Private payments there are in cUSDC, a dollar token issued by human.tech, for members of the closed beta, with a cap per payment. No contract of ours has an external audit yet. Fees are paid in Fee Juice, which you bridge from Ethereum yourself or a contact pays for you through a fee link; Ledger Chat does not pay network fees for anyone. Escrows and payment streams are refused on Alpha. Use amounts you can afford to lose.",
    },
    {
      t: "p",
      text: "A normal blockchain payment is public: anyone can see who paid whom and how much. [Aztec](https://aztec.network) is an Ethereum layer 2 network with private state, where a payment can be valid without revealing those details. The private payments wallet in Ledger Chat uses it to hold private balances and to send them.",
    },
    { t: "h2", text: "Your private wallet" },
    {
      t: "steps",
      items: [
        { title: "Your account signs a statement", text: "The first time you open the private wallet, your account key, opened by your passkey, signs a typed message (EIP-712) that names Humanity Ledger and the Aztec network it is for; for accounts made with a wallet, the wallet signs it. Alpha and the test network give different accounts. Signing is free and sends no transaction." },
        { title: "Your browser derives the keys", text: "The signature is turned into the secret of an Aztec account with HKDF-SHA256, inside your browser. The same account key always produces the same Aztec account, so it opens on every device that holds your account, and nothing that can spend it is ever sent to us." },
        { title: "Your browser runs a private node", text: "A Private eXecution Environment (PXE) runs in your browser, stores your notes in its local database, decrypts them and produces the proofs for your transactions." },
        { title: "The account is deployed", text: "Your Aztec account contract is deployed the first time it is needed. On Alpha that first transaction is paid in Fee Juice: the wallet waits until AZTEC has been bridged from Ethereum through Aztec's Fee Juice portal, by you or by a contact through a fee link, then deploys and claims in one transaction. On the test network, Aztec's sponsored fee contract pays instead." },
      ],
    },
    { t: "h2", text: "The four actions" },
    {
      t: "table",
      head: ["Action", "What it does", "What is public"],
      strongFirst: true,
      rows: [
        ["Shield", "Moves tokens from your public Aztec balance into private notes.", "Your Aztec address and the amount, because the tokens leave a public balance."],
        ["Send", "Spends some of your notes and creates new ones that only the recipient can read.", "That a transaction happened. Not the amount, the sender or the recipient."],
        ["Receive", "Shows your Aztec address as a QR code, optionally with a token and an amount, so someone can send to you.", "Nothing. Your address is shared only with the people you show it to. Our server never stores it."],
        ["Unshield", "Moves tokens from your private notes back to a public Aztec balance.", "The receiving address and the amount."],
      ],
    },
    {
      t: "p",
      text: "Timing can still leak information. If you shield an amount and an identical amount is unshielded shortly afterwards, an observer may connect the two. Shield and unshield round amounts, and leave time in between.",
    },
    { t: "h2", text: "How privacy is achieved" },
    {
      t: "defs",
      items: [
        { term: "Private notes", text: "A private balance is a set of encrypted notes that only the owner can read. Sending spends some notes and creates new ones for the recipient and, if there is change, for you." },
        { term: "Proofs made on your device", text: "Your browser proves that the transaction follows the rules of the token contract, for example that you own the notes and are not creating tokens. The network checks the proof without learning the amounts. The first proof on a device downloads several megabytes of proving data and can take a minute or more." },
        { term: "Nullifiers", text: "When a note is spent, a nullifier is published. It stops the same note being spent twice, without revealing which note it was." },
      ],
    },
    { t: "h2", text: "History" },
    {
      t: "p",
      text: "**Recent transactions** and **shielded notes** are assembled in your browser. Payments you receive are found by the PXE, which decrypts the notes and events addressed to you, so they appear on any device you open the wallet on. Payments you send, and your own shield and unshield operations, are recorded by the device that sends them and appear there. Our server never sees any of it.",
    },
    {
      t: "p",
      text: "Each action is a real transaction: your browser makes the proof, then the network includes it in a block. On a recent laptop that takes about a minute from pressing the button to the balance changing. The list shows each step as it happens: proving on this device, waiting for the network, settled.",
    },
    { t: "h2", text: "Agreements in a conversation" },
    {
      t: "p",
      text: "In a direct conversation, **Private agreement** in the attach menu opens an escrow or a payment stream to the other person. Each agreement is its own contract on the Aztec test network, with keys that only the two of you hold, so nobody else can read its balance.",
    },
    {
      t: "steps",
      items: [
        { title: "Share Aztec addresses", text: "Each of you shares your Aztec address in the chat. Ledger Chat saves the other person's address the first time it sees it, and warns you if a different one appears later instead of replacing it." },
        { title: "Open the agreement", text: "Choose escrow (the other person can claim before a deadline; after it you can take the amount back) or stream (the amount is paid out second by second, and you can cancel at any time). Your browser creates the contract and funds it from your private balance." },
        { title: "Verify and accept", text: "The invitation arrives as a card. Nothing is trusted until the recipient presses Verify and accept: the browser checks that the contract is ours, for an accepted token, from the address this person shared, and that the contract holds the amount and deadline the invitation says." },
        { title: "Settle", text: "The card shows the agreement as the contract holds it and offers the actions that apply: claim, refund, withdraw or cancel. Each is a real transaction proven on your device." },
      ],
    },
    {
      t: "ul",
      items: [
        "The invitation is an encrypted message in your conversation. It carries the agreement's secrets, so it is never shown as text, put in a notification or copied.",
        "Saving the other person's address on first sight is trust on first use: it proves the address came from this conversation, not that they control that Aztec account.",
        "The agreement contracts have no external audit. On the test network the tokens have no value.",
      ],
    },
    { t: "h2", text: "Test tokens (test network only)" },
    {
      t: "p",
      text: "The wallet shows three test tokens, zkUSDC, zkDAI and zkETH. They are instances of Aztec's standard token contract that we deployed on the test network, and they have no relation to the real USDC, DAI or ETH. A faucet in the wallet mints a small public amount so you can try shielding and sending. The faucet's key is published on purpose so that anyone can mint, which is one more reason the tokens have no value.",
    },
    { t: "h2", text: "What is not built yet" },
    {
      t: "status",
      items: [
        { label: "Private balances, send and receive", state: "partial", text: "Working on the Aztec test network. On Alpha the first private payment from Ledger Chat settled on 14 November 2026 (L2 block 29012). Not independently audited." },
        { label: "Bridge from Ethereum", state: "development", text: "An Ethereum portal for DAI, USDC, USDT and ETH, with caps, pause, timelock and sunset, and its private Aztec token are written and tested in CI. They are not deployed and stay off until their internal release; on Ethereum mainnet each withdrawal also needs a second, independent check (BN254)." },
        { label: "Private fee payment", state: "development", text: "Paying the network fee through the shared PrivateFPC recommended by the Aztec documentation, so the public fee payer is that contract and not your account. Written and off by default; not tried on Alpha yet. Ledger Chat runs no fee contract of its own." },
        { label: "Agreements (escrow and payment stream)", state: "partial", text: "In conversations on the Aztec test network. Contracts not independently audited. Two hardening changes to the contract source (a nullifier on each deposit and on each stream creation) are not compiled into the deployed contracts yet, so the app uses the previous versions until they are." },
        { label: "Pausing new payments", state: "partial", text: "We can switch the app to exits only: new payments and agreements are refused, while claiming, refunding, cancelling and withdrawing keep working. This stops our interface, not the contracts, which have no pause. A modified client can still call them." },
        { label: "Aztec Alpha (mainnet)", state: "partial", text: "Production is built for Alpha. The first private payment settled there in block 29012, with a test token, since retired. Since 23 November 2026 the wallet lists only cUSDC there, for the closed beta (first cUSDC transfer in block 46420). Fees in Fee Juice and per token caps are built; agreements are refused; there is no external audit yet." },
      ],
    },
    { t: "h2", text: "Status of the Aztec network" },
    {
      t: "p",
      text: "Aztec describes its mainnet as alpha, where bugs, including critical ones, are expected. In August 2026 its contributors reported a critical vulnerability in the proving system of Alpha V5, fixed in version 6. Since 3 November 2026 Alpha runs V6 (Tierra), which Aztec says also brings formal verification of its proving system; at the end of November 2026 the public Alpha nodes moved to software version 6.1.0 on the same rollup. See the [Aztec network page](https://docs.aztec.network/networks) for the current versions.",
    },
  ],
};

export const whitepaper: DocPage = {
  slug: "whitepaper",
  href: "/docs/whitepaper",
  label: "Whitepaper",
  title: "The Ledger Chat platform paper",
  summary: "A technical description of the platform: its design goals, each subsystem, the threat model and the open problems.",
  keywords: ["whitepaper", "paper", "yellow paper", "technical", "specification", "design", "threat model", "research", "zkpassport", "passkey", "personhood"],
  updated: "2026-12-07",
  blocks: [
    {
      t: "hint",
      tone: "info",
      text: "Revised 17 December 2026: the Ledger Studio section was removed, so each section after it moved up by one.",
    },
    {
      t: "hint",
      tone: "info",
      text: "Revised 29 November 2026: accounts opened with a passkey (2), one person, one account with ZKPassport (2.2), adding a device (2.3), message requests (3.3), communities (4), threat model, scaling and open problems (10 to 12). Revised 25 November 2026: email sign in removed (2), encrypted attachments (3.2), communities on MLS (4), call signalling on our own relay (5), cUSDC and private fee payment (7, 7.1), threat model and open problems (10, 12). Revised 11 November 2026: linked devices (2.1), private payments on Aztec Alpha with their fees (7), and Ledger Studio on open models (8). The 21 October revision had replaced earlier versions that described components the product does not use, such as Waku routing and a Double Ratchet over X3DH.",
    },
    { t: "h2", text: "Abstract", id: "abstract" },
    {
      t: "p",
      text: OPEN ? "Ledger Chat is a communication platform in which an account is opened with a passkey held on the person's own devices. A zero knowledge proof that ZKPassport makes from the chip of a passport or identity card can show, once, that the account belongs to one real person: it adds the verified seal and is required to send cUSDC, not to chat. It offers direct messages encrypted with MLS through the XMTP network, communities, WebRTC calls, public payments signed by a wallet the user connects, and private payments on Aztec. This paper describes each subsystem, states what each party can observe, and lists the properties the system does not yet provide." : "Ledger Chat is a communication platform in which each account belongs to one verified person. The account is opened with a passkey held on the person's own devices, and its uniqueness is shown once with a zero knowledge proof that ZKPassport makes from the chip of a passport or identity card. It offers direct messages encrypted with MLS through the XMTP network, communities, WebRTC calls, public payments signed by a wallet the user connects, and private payments on Aztec. This paper describes each subsystem, states what each party can observe, and lists the properties the system does not yet provide.",
    },
    { t: "h2", text: "1. Design goals", id: "goals" },
    {
      t: "ol",
      items: [
        "**No phone number, no password.** A passkey on the person's own device opens the account; no secret held by the server can open it.",
        OPEN ? "**One person, one account.** Each verified account is backed by a proof that its holder holds no other, while the server keeps only keyed fingerprints and a short display name." : "**One person, one account.** Each account is backed by a proof that its holder holds no other, while the server keeps only keyed fingerprints and a short display name.",
        "**Content belongs to the endpoints.** Our servers should not be able to read direct messages.",
        "**No custody.** The platform never holds user funds or keys that can move them.",
        "**Stated limits.** Where a goal is not met, the product says so in the interface and in this paper.",
      ],
    },
    { t: "h2", text: "2. Identity and sessions", id: "identity" },
    {
      t: "p",
      text: "An account is a secp256k1 key. For accounts created since 29 November 2026 it is derived on the device from the output of the WebAuthn PRF extension of a discoverable passkey, with HKDF-SHA256 under the fixed label `hl/g8/passkey-account/v1`, after the authenticator has verified the user. Nothing secret is stored: the key is derived again at each use and then dropped. The same key signs the sign in message and the XMTP identity, and signs the typed data from which the user's Aztec account is derived (7). Accounts created earlier hold their key in an Ethereum wallet.",
    },
    {
      t: "p",
      text: "Authentication follows EIP-4361. The message is signed by the key the person's passkey opens on their device (WebAuthn PRF, `lib/g8/passkeyAccount.ts`), or by an Ethereum wallet for accounts made before ZKPassport. The client requests a nonce from the server, which returns it together with a cookie sealed by the server and valid for ten minutes, so only a nonce the server issued can be used. The client constructs a Sign in with Ethereum message containing the domain, the address, the nonce, the issue time and the chain, and the wallet signs it. The server checks the domain against its configured address (with or without `www.`), checks the nonce and its age, marks the nonce as used so it cannot be used twice, and recovers the signer, which must match the address in the message. Smart contract wallets are checked on their own chain (ERC-1271 and ERC-6492). Any EVM chain is accepted, since a wallet signature does not depend on the chain.",
    },
    {
      t: "p",
      text: "Sessions are JSON Web Tokens signed with HMAC-SHA256 and held in a cookie unavailable to scripts, valid for seven days. A perimeter function in front of every route removes identity headers supplied by the client and attaches the address taken from the verified token. Routes read identity only from that value.",
    },
    {
      t: "p",
      text: "There is no email or password sign in. Email sign in with a one time code was removed; its routes answer 410 Gone at the edge. A computer can become a linked device of a phone (2.1) or hold the account itself (2.3).",
    },
    { t: "h3", text: "2.1 Linked devices", id: "linked-devices" },
    {
      t: "p",
      text: "A computer is used the way WhatsApp Web or Signal Desktop is: it becomes a linked device of the phone that holds the account, and it never receives the account key. The computer generates a one-time key pair (P-256 and X-Wing) and shows the SHA-256 of its public key in a QR code that expires after five minutes; the phone gets the key from our server and refuses it unless that hash matches. The signed in phone scans it, shows a description of the computer taken from its own request (for example Chrome on macOS) and links nothing until the person confirms. It then encrypts to the computer's key, through both agreements and HKDF-SHA256, a random claim code, a device identifier and a fresh 256-bit channel key. The server keeps only that ciphertext and the SHA-256 of the claim; it mints the computer's session and releases it, in HttpOnly cookies, only to the browser that opened the code and proves it decrypted the claim.",
    },
    {
      t: "p",
      text: OPEN ? "A phone that holds the account can link a computer, verified or not. When the computer needs a signature by the account key, to register its own XMTP installation or to open the private wallet, it sends the request through our server sealed with AES-256-GCM under the channel key, with the request identifier and its kind bound as associated data, so an answer cannot be replayed onto another request. The phone states what the signature is for and signs only on approval, which in a passkey account means a new biometric check. A computer cannot link further devices or answer requests. The phone lists linked computers and unlinks any of them at once by revoking its session token; at most five are linked, and a link lasts seven days." : "Only an account verified with ZKPassport can link a computer. When the computer needs a signature by the account key, to register its own XMTP installation or to open the private wallet, it sends the request through our server sealed with AES-256-GCM under the channel key, with the request identifier and its kind bound as associated data, so an answer cannot be replayed onto another request. The phone states what the signature is for and signs only on approval, which in a passkey account means a new biometric check. A computer cannot link further devices or answer requests. The phone lists linked computers and unlinks any of them at once by revoking its session token; at most five are linked, and a link lasts seven days.",
    },
    { t: "figure", kind: "device-link", caption: "Figure 1. Linking a computer from the phone. The server relays ciphertext and holds no key that opens it." },
    { t: "h3", text: "2.2 One person, one account", id: "personhood" },
    {
      t: "p",
      text: (OPEN ? "An account chats with a passkey alone; it passes ZKPassport for the verified seal and before it joins a payments beta or sends cUSDC." : "Every account passes ZKPassport before it can use the application.") + " The ZKPassport app reads the NFC chip of a passport, identity card or residence permit, checks the issuing state's signature over the chip data, compares a live image of the holder's face with the photograph in the chip, and makes a zero knowledge proof on the phone. Our server creates the request with a single use nonce valid for ten minutes and ties it to the browser with an HttpOnly cookie. The proof is bound to that nonce, to the domain `ledgerchat.org` and to a fixed scope, from which ZKPassport derives an identifier of the document that is unique to this service.",
    },
    {
      t: "p",
      text: "The server rebuilds the expected query itself, burns the nonce before it verifies, and checks the proof with the ZKPassport SDK; when its local verifier cannot decide, it asks ZKPassport's verifier service. It then computes two fingerprints with HMAC-SHA256 under a server secret: `docKey` over the document identifier, and `personKey` over the sorted parts of the name and the date of birth. The account, `docKey` and `personKey` are each unique in the database, so a second account for the same document, or for another document with the same names and date of birth, is refused. The server keeps the two fingerprints and a display name made of the first given name and the initial of the surname; the full name, the date of birth and the nationality exist only in the memory of the request that checks the proof. The middleware admits an account to the application only with a signed pass for that account, valid for twelve hours.",
    },
    {
      t: "p",
      text: "For the Aztec human credential, the server also compares the disclosed nationality, at every scan, with the four countries the `IdentityCredential` contract refuses (North Korea, Iran, Syria and Cuba). It keeps only a row with `docKey`, the time of the last passing scan and the version of the list, never the nationality. A credential leaf carries jurisdiction 1000, which means \"screened\", and lasts 90 days.",
    },
    {
      t: "p",
      text: "The credential, and the rule of one person per account, are only as strong as ZKPassport's proof. That proof is made over BN254, which the Ethereum Foundation advised on 6 December 2026 to treat as insecure: a forged proof could create a verified account, or a credential, for a person who does not exist. What we do about it is on the [BN254 notice](/docs/bn254).",
    },
    {
      t: "p",
      text: "Two documents that spell the holder's name differently can still give one person two accounts, and two different people with the same name and date of birth collide: the second is refused and needs a manual path that does not exist yet.",
    },
    { t: "h3", text: "2.3 Adding a device", id: "add-device" },
    {
      t: "p",
      text: "A passkey created with one platform's authenticator does not reach another platform, so the account key of a passkey account must be able to move between devices. A new device creates its own passkey and a one-time key pair (P-256 and X-Wing) and opens a request, valid for fifteen minutes, either with a fresh ZKPassport proof for the same document or with a single use invitation, valid for two minutes, shown as a QR code by a computer that holds the account. Both devices display a 50-bit pairing code taken from PBKDF2 over the new device's public key. The holding device confirms with its own passkey and seals the account key to the new device with both agreements, HKDF-SHA256 and AES-256-GCM, binding the request identifier and the account as associated data. The new device checks that the key derives the expected account, wraps it under its own passkey's PRF output and keeps the record locally and, as ciphertext, on the server. The server relays public keys and ciphertext only; the pairing code defeats a relay that substitutes its own key.",
    },
    { t: "h2", text: "3. Direct messages", id: "messages" },
    {
      t: "p",
      text: "Direct messages use the XMTP network, which implements the Messaging Layer Security protocol (RFC 9420). Each browser installation generates its own key material after the user authorises it with a signature by the account key. Conversations are MLS groups; the epoch key schedule gives forward secrecy and post compromise security at the granularity of group updates.",
    },
    {
      t: "p",
      text: "XMTP nodes store ciphertext so that offline recipients can collect it. At the time of writing they are operated by a single company and retain payloads without a time limit. Decrypted history is stored in the browser.",
    },
    { t: "figure", kind: "message-path", caption: "Figure 2. The two delivery paths for a direct message." },
    { t: "h3", text: "3.1 The fallback relay", id: "fallback" },
    {
      t: "p",
      text: "When delivery through XMTP fails, typically because the recipient has no XMTP installation yet, the client may submit the message to our server. The server stores it in PostgreSQL and in a Redis sorted set with a seven day expiry until the recipient collects it. **Messages on this path are readable by the server.** The client labels them on both sides of the conversation.",
    },
    {
      t: "p",
      text: "A guard on the server rejects or reports any message body that is not a sealed envelope of the form `hlv1.<algorithm>.<payload>`. In its default mode it records that a readable body arrived without recording the body. Rejection is enabled with a configuration flag once clients seal fallback messages.",
    },
    { t: "h3", text: "3.2 Attachments", id: "attachments" },
    {
      t: "p",
      text: "Each file is encrypted in the sender's browser with AES-256-GCM under a key derived with HKDF-SHA256 from a fresh 32 byte secret and salt, following the scheme of XMTP's RemoteAttachment. Only the ciphertext is uploaded; the server computes its SHA-256 digest, which the sender checks against its own, and refuses an upload that looks like a plain file. The message, sent through XMTP, carries the URL (always our own attachment path), the digest and the key material. The recipient checks the digest before decrypting. When storage is unavailable, a file of up to 700 KB travels inline inside the XMTP message instead.",
    },
    { t: "h3", text: "3.3 Message requests", id: "requests" },
    {
      t: "p",
      text: "An optional privacy shield, off by default, holds the first message or call from an address the user has never talked to, never accepted and that did not redeem one of the user's single use invitations. The message is stored, but it neither rings nor notifies until the user accepts it. The decision is taken by the recipient's client, because the server cannot read messages delivered through XMTP; it does not stop a sender from writing to the network.",
    },
    { t: "h2", text: "4. Communities", id: "communities" },
    {
      t: "p",
      text: "Communities, channels, members and roles are rows in PostgreSQL, and permissions are enforced by the server on every request. Invite links carry an HMAC-SHA256 tag so they cannot be forged, and can be revoked.",
    },
    {
      t: "p",
      text: "Since 24 November 2026 a new private community starts on MLS when its creator's XMTP client is ready: the client creates the first channel's XMTP group and the server stores only the group identifier; the post routes answer 410 for that community. Any member's client adds people who joined while no administrator was online; only an administrator's client removes. Communities created earlier are not migrated: their posts and channel messages are stored in readable form on the server. An operator switch (`COMMUNITY_MLS_NEW=off`) returns new communities to the earlier form.",
    },
    {
      t: "p",
      text: "In MLS communities, posts, reactions, replies, votes and pins are application messages in the group, and search and the shared media index are built on the device over decrypted posts. The server enforces roles for membership changes, where an actor can act only on members ranked below them, and the owner's client makes administrators administrators of the XMTP group so that their removals reach it. Posting rules, slow mode and the spam filter are applied by every member's client, since the server cannot read the posts; a modified client can ignore them.",
    },
    { t: "h2", text: "5. Calls", id: "calls" },
    {
      t: "p",
      text: "Calls use WebRTC. Ringing, answer, decline and hang up travel as encrypted XMTP messages. Session descriptions and candidates are exchanged through the PeerJS protocol on our own Ledger Relay; when the relay does not answer its health check, call set up falls back to the public PeerJS service so calls keep working. Connectivity uses Google and Cloudflare STUN servers and, when a direct path is unavailable, Cloudflare's TURN service over UDP, TCP and TLS on port 443, with short lived credentials issued by our server. Media is encrypted with DTLS-SRTP negotiated between the browsers, so neither signalling nor relays can decode it. Camera video is sent at 720p and 30 frames per second, up to 2.5 Mbps, with balanced degradation under congestion; a data saver caps it at 360p, 15 frames per second and 0.5 Mbps. A setting forces relay only connections, which prevents the remote party from learning the user's IP address.",
    },
    { t: "h2", text: "6. Payments", id: "payments" },
    {
      t: "p",
      text: "Payments are ordinary EVM transactions constructed by the client with wagmi and viem and signed by the user's wallet through EIP-1193 or WalletConnect. Native transfers use value transfers; ERC-20 transfers call `transfer(address,uint256)`. The server never receives a signing key. After confirmation the client sends a receipt into the conversation. Payment requests can be encoded as EIP-681 URIs for display as QR codes.",
    },
    { t: "h2", text: "7. Private payments", id: "private-payments" },
    {
      t: "p",
      text: "The private wallet runs on Aztec Alpha, the Aztec network that settles on Ethereum mainnet, with cUSDC, a dollar token issued by human.tech that runs the AIP-20 Token of aztec-standards 6.0.0, for members of the closed beta. The client derives the secret of a Schnorr account contract from an EIP-712 signature by the user's account key (opened by a passkey through WebAuthn PRF, or held by an Ethereum wallet for older accounts) using HKDF-SHA256, so the same account key always recovers the same account and the server never holds a spending key. A Private eXecution Environment runs in the browser with encrypted storage, decrypts the user's notes and generates proofs on the device. Before any step that moves value the client rereads the node's identity (L1 chain, rollup version and address, Fee Juice portal and token) and refuses a node that differs from the pins compiled into the build.",
    },
    {
      t: "p",
      text: "A payment from a direct message goes only to the Aztec address the peer announced in that conversation with a Schnorr signature by its account key, which the client reverifies every time value moves. Amounts are capped per token by the operator, and the sender acknowledges that the contracts are unaudited and that the fee payer is public. The transfer calls `transfer_private_to_private`: the amount and the recipient stay private. The receiver's wallet registers every chat contact with a pinned address as a known sender, so the new note is discovered on its next sync without any manual step.",
    },
    { t: "figure", kind: "private-payment", caption: "Figure 3. A private payment between two people in a direct message." },
    { t: "h3", text: "7.1 Fees", id: "fees" },
    {
      t: "p",
      text: "Alpha has no sponsored fee contract, and Ledger Chat sponsors no fee. Every transaction, including the one that creates the account, pays with the account's own Fee Juice: AZTEC bridged one way from Ethereum through the enshrined FeeJuicePortal. A new account waits until a deposit arrives and deploys itself by claiming it in the same transaction. Claim secrets are derived from the wallet signature, so a deposit is recoverable from Ethereum on any device. Paying a fee from one's own balance makes the account the visible fee payer of its transactions.",
    },
    {
      t: "p",
      text: "Written and off by default (`NEXT_PUBLIC_AZTEC_PRIVATE_FEES=on`): a payment can pay its fee through the shared PrivateFPC recommended by the Aztec documentation (npm `@alejoamiras/private-fee-juice`, no operator), so the public fee payer is that contract rather than the account. It is gated on the node running Aztec 6.0.0 and on simulated gas limits with a ceiling on the client, keeps the maximum fee of each payment without refund, and has not been tried on Alpha. Ledger Chat operates no fee contract.",
    },
    {
      t: "p",
      text: "Because most people hold no AZTEC, a contact can pay the fees for them. The new user shares a link that carries their Aztec address and the hash of a claim secret reserved for this purpose; the contact deposits AZTEC for that address from their own Ethereum wallet. Only the recipient can claim it, and the deposit is public on Ethereum: the contact's address, the recipient's Aztec address and the amount.",
    },
    { t: "h2", text: "8. Device protection", id: "pin" },
    {
      t: "p",
      text: OPEN ? "Since 11 November 2026 the PIN screen is off (build flag `NEXT_PUBLIC_ENCLAVE_PIN_LOCK`); a passkey, or the wallet for older accounts, together with a check that a person is present is what admits somebody. When it is on, access to Ledger Chat on a device is gated by a six digit PIN. The server stores Argon2id of the PIN with a per account salt and a server held pepper, limits concurrent hashing work, and allows eight attempts per five minute window. The PIN gates the interface; it is not used to derive message keys." : "Since 11 November 2026 the PIN screen is off (build flag `NEXT_PUBLIC_ENCLAVE_PIN_LOCK`); a passkey, or the wallet for older accounts, together with ZKPassport is what admits a person. When it is on, access to Ledger Chat on a device is gated by a six digit PIN. The server stores Argon2id of the PIN with a per account salt and a server held pepper, limits concurrent hashing work, and allows eight attempts per five minute window. The PIN gates the interface; it is not used to derive message keys.",
    },
    { t: "h2", text: "9. Threat model", id: "threat-model" },
    {
      t: "table",
      head: ["Adversary", "Can", "Cannot"],
      strongFirst: true,
      rows: [
        ["Someone with full control of our servers", "Read fallback messages, posts in public communities and in those created before 24 November 2026, contacts and account data. See who is online and the size of encrypted attachments. See the name, date of birth and nationality disclosed by a ZKPassport proof while it is being checked. Deny service.", "Read direct messages delivered through XMTP, attachments or posts in MLS communities. Learn a document number or photograph. Sign as a user. Move user funds."],
        ["An XMTP node operator", "See encrypted messages, their size and timing, and the conversations they belong to.", "Read them."],
        ["An observer on the user's network", "See which services the user connects to and when.", "Read any content protected by TLS."],
        ["Someone with the user's unlocked device", "Open Ledger Chat if they know the PIN. Read data stored by the browser with developer tools, even without it.", "Open the account on another device without a passkey that opens it or the approval of a device that holds it."],
        ["Someone who tricks the user into scanning their QR code", "Ask to be linked. The phone names the computer and asks for confirmation; once linked, read and send messages until unlinked.", "Obtain the account key, or any signature the user does not approve on the phone."],
        ["Someone who controls the user's passkey", "Everything the user can do: read, send, pay and add devices.", "Nothing prevents this. The passkey is the account."],
        ["A person trying to hold two accounts", "Succeed with a second document that spells the name differently.", "Open a second account with the same document, or with another document carrying the same names and date of birth."],
        ["Malware on the user's device", "Everything the user can see.", "Nothing prevents this. No software only design can."],
      ],
    },
    { t: "h2", text: "10. Scaling", id: "scaling" },
    {
      t: "p",
      text: "Web servers are stateless. PostgreSQL is reached through a connection pooler, with a direct connection reserved for migrations. Online status, device linking codes and requests to add a device are written to Redis with an expiry rather than to the database or to a server's memory. Rate limits counted in each server's memory where no shared check is configured, and polling in parts of the interface, are the current limits on horizontal scaling. ZKPassport proofs are checked a few at a time on each server; further proofs wait in order for up to forty seconds.",
    },
    { t: "h2", text: "11. Open problems", id: "open-problems" },
    {
      t: "ul",
      items: [
        "Removing the readable fallback path, by sealing fallback messages on the client or by ensuring both parties have XMTP installations.",
        "Moving communities created before 24 November 2026 to MLS groups.",
        "A penetration test of the application. No external audit is sought: each part opens after its internal release, recorded in the repository.",
        "A recovery path for a person who loses every device and every passkey, which today leaves the account unreachable and the person unable to open another.",
        "A manual path for two different people with the same name and date of birth, and a defence against a second account opened with a differently spelled document.",
        "Testing passkeys on every major authenticator, and moving an older wallet account to a passkey.",
        "Removing the public PeerJS fallback, so that call set up never depends on a public service.",
        "Trying the shared PrivateFPC on Aztec Alpha and turning it on, so that a user's transactions cannot be linked to each other through the public fee payer.",
        "Post-quantum protection beyond key exchange: the connection to our site, XMTP Welcome messages, and adding a device or linking a computer already use hybrid ML-KEM-768; payments, proofs and signatures move with Aztec and Ethereum. See [Post-quantum plan](/docs/post-quantum).",
      ],
    },
    { t: "h2", text: "References", id: "references" },
    {
      t: "ul",
      items: [
        "[EIP-4361: Sign in with Ethereum](https://eips.ethereum.org/EIPS/eip-4361)",
        "[RFC 9420: The Messaging Layer Security protocol](https://www.rfc-editor.org/rfc/rfc9420)",
        "[Web Authentication Level 3, with the PRF extension](https://www.w3.org/TR/webauthn-3/)",
        "[RFC 5869: HKDF](https://www.rfc-editor.org/rfc/rfc5869)",
        "[ZKPassport](https://zkpassport.id)",
        "[RFC 9106: Argon2](https://www.rfc-editor.org/rfc/rfc9106)",
        "[RFC 5764: DTLS extension for SRTP](https://www.rfc-editor.org/rfc/rfc5764)",
        "[EIP-681: URL format for transaction requests](https://eips.ethereum.org/EIPS/eip-681)",
        "[XMTP documentation](https://docs.xmtp.org)",
        "[Aztec documentation](https://docs.aztec.network)",
      ],
    },
  ],
};

export const ecosystem: DocPage = {
  slug: "ecosystem",
  href: "/docs/ecosystem",
  label: "Ecosystem and source",
  title: "Ecosystem and source code",
  summary: "Every part of Ledger Chat, how ready it is, and where its code lives.",
  keywords: ["open source", "source code", "github", "ecosystem", "components", "status", "public goods", "map"],
  updated: "2026-11-29",
  blocks: [
    {
      t: "p",
      text: OPEN ? "Ledger Chat is one account, opened by a passkey on the person's own devices, and four groups of services built on it. The map shows each one and how ready it is today. The code of all of them is published, so anyone can check what it does." : "Ledger Chat is one account, held by one verified person and opened by their passkey, and four groups of services built on it. The map shows each one and how ready it is today. The code of all of them is published, so anyone can check what it does.",
    },
    { t: "figure", kind: "ecosystem", caption: "The platform today. Live: in use. Experimental: works, with stated limits. In development: built, not yet switched on." },
    { t: "h2", text: "Where the code lives", id: "code" },
    {
      t: "cards",
      items: [
        { title: "Identity", text: "ZKPassport verification, the keyed fingerprints and the verified name.", href: "https://github.com/ledgerchatapp/Ledger-Chat/tree/main/lib/personhood", icon: "key", external: true },
        { title: "Passkey account", text: "The account key from a passkey, and adding a device with a sealed key.", href: "https://github.com/ledgerchatapp/Ledger-Chat/blob/main/lib/g8/passkeyAccount.ts", icon: "lock", external: true },
        { title: "Linked devices", text: "QR linking and the end to end signing channel between phone and computer.", href: "https://github.com/ledgerchatapp/Ledger-Chat/blob/main/lib/auth/linkedDevices.ts", icon: "smartphone", external: true },
        { title: "Messaging client", text: "XMTP client, MLS conversations and delivery.", href: "https://github.com/ledgerchatapp/Ledger-Chat/tree/main/lib/xmtp", icon: "message", external: true },
        { title: "Private wallet", text: "Aztec account, proofs on the device, Fee Juice and network pins.", href: "https://github.com/ledgerchatapp/Ledger-Chat/tree/main/lib/aztec", icon: "wallet", external: true },
        { title: "Aztec contracts", text: "Aztec contracts (aztec-nr) for agreements. The standalone Noir circuits were retired on 25 November 2026 to archive/standalone-circuits.", href: "https://github.com/ledgerchatapp/Ledger-Chat/tree/main/contracts/aztec", icon: "code", external: true },
        { title: "Security tests", text: "Adversarial, invariant and end to end protocol tests run on every change.", href: "https://github.com/ledgerchatapp/Ledger-Chat/tree/main/test", icon: "shield", external: true },
      ],
    },
    { t: "h2", text: "Licence", id: "licence" },
    {
      t: "p",
      text: "The code is open source, dual-licensed MIT OR Apache-2.0 at your option: you may read, audit, modify and redistribute it. The name Ledger Chat and its logos are not covered by the licence. See [Content and copyright](/docs/content-policy).",
    },
    { t: "h2", text: "How each part works", id: "design" },
    {
      t: "p",
      text: "The [whitepaper](/docs/whitepaper) describes every subsystem with its diagrams, the threat model and the open problems. Security reports go to [Security](/docs/security-model).",
    },
  ],
};
