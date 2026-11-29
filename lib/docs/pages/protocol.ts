import type { DocPage } from "../types";

export const architecture: DocPage = {
  slug: "architecture",
  href: "/docs/architecture",
  label: "Architecture",
  title: "Architecture overview",
  summary: "The parts that make up Humanity Ledger, where each one runs, and what each one can see.",
  keywords: ["architecture", "system", "design", "diagram", "stack", "infrastructure", "servers", "components", "trust", "boundary"],
  updated: "2026-11-25",
  blocks: [
    {
      t: "p",
      text: "Humanity Ledger is a web application that connects your device to a small set of our own services and to two open networks. The most useful way to understand it is to ask, for each part, what it holds and what it can read.",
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
        ["Humanity Ledger servers", "Accounts, sessions, profiles, contacts, communities, two keyed fingerprints of each verified person with their verified name, the hash of a PIN if one is set, and the fallback relay.", "Only messages that took the fallback path, which are labelled."],
        ["XMTP network", "Encrypted messages waiting to be collected.", "No."],
        ["Ethereum and layer 2 networks", "Public payments you send from an Ethereum wallet you connect.", "No. Payments themselves are public."],
        ["Aztec network", "Private payment notes, on Aztec Alpha with a cap per payment and on the test network.", "No."],
      ],
    },
    { t: "h2", text: "Our servers" },
    {
      t: "p",
      text: "The web application runs on Next.js. A PostgreSQL database holds accounts and community data, and a Redis cache holds short lived state such as rate limits, online status and fallback messages waiting for delivery.",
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
        "Sign in, device linking and PIN checks are rate limited.",
      ],
    },
    { t: "h2", text: "Services we rely on" },
    {
      t: "table",
      head: ["Service", "Used for", "What it receives"],
      strongFirst: true,
      rows: [
        ["XMTP", "Delivering direct messages", "Encrypted messages and the time they were sent."],
        ["Reown WalletConnect", "Connecting wallets on other devices", "Your wallet address and connection requests."],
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
        "Device linking codes and some rate limit counters live in the memory of a single server, so they do not follow a request to another copy.",
        "Some views refresh by polling rather than by push, which adds load as the number of people online grows.",
        "Community posts are served from the database on every request without a cache in front.",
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
  keywords: ["crypto", "cryptography", "encryption", "keys", "cipher", "mls", "tls", "argon2", "argon2id", "signature", "jwt", "dtls", "srtp", "hmac"],
  updated: "2026-11-25",
  blocks: [
    {
      t: "p",
      text: "We use established standards and well reviewed libraries. We do not design our own ciphers. This page lists each mechanism and what it protects.",
    },
    { t: "h2", text: "Mechanisms" },
    {
      t: "table",
      head: ["Protects", "Mechanism", "Notes"],
      strongFirst: true,
      rows: [
        ["Direct messages", "MLS ([RFC 9420](https://www.rfc-editor.org/rfc/rfc9420)) through XMTP", "Keys are created and kept in your browser, one set per device."],
        ["Calls", "DTLS-SRTP ([RFC 5764](https://www.rfc-editor.org/rfc/rfc5764))", "Negotiated between the two browsers by WebRTC."],
        ["Every connection", "TLS", "Between your browser and our servers, XMTP and RPC providers."],
        ["Signing in", "ECDSA signatures on secp256k1, by the key a passkey opens (WebAuthn PRF) or by a wallet", "Over a Sign in with Ethereum message ([EIP-4361](https://eips.ethereum.org/EIPS/eip-4361))."],
        ["Sessions", "JWT signed with HMAC-SHA256", "The algorithm is fixed on the server, so a token cannot downgrade it."],
        ["Your PIN", "Argon2id ([RFC 9106](https://www.rfc-editor.org/rfc/rfc9106))", "With a salt per account and a secret held only by the server."],
        ["Attachments", "AES-256-GCM with a key from HKDF-SHA256, a fresh secret per file", "Encrypted in your browser before upload. The key travels inside the encrypted XMTP message; a SHA-256 digest is checked before decrypting."],
        ["Posts in communities created from 24 November 2026", "MLS through XMTP", "The first channel is an XMTP group. Our server keeps only its identifier."],
        ["Community invite links", "HMAC-SHA256", "So a link cannot be forged or altered."],
        ["Private payments wallet key", "HKDF-SHA256 over an EIP-712 wallet signature", "Computed in your browser. The derived secret is never sent to our servers."],
        ["Private payments", "Zero knowledge proofs on Aztec, written in Noir", "Aztec Alpha, which settles on Ethereum mainnet, with a cap per payment. No external audit yet; one begins on 25 November 2026. See [Private payments on Aztec](/docs/zero-knowledge)."],
      ],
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
        "Posts and messages in [communities](/docs/communities) created before 24 November 2026.",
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
  keywords: ["zk", "zero knowledge", "aztec", "shielded", "private payment", "proof", "noir", "notes", "nullifier", "shield", "unshield", "send", "receive", "qr", "testnet", "privacy", "wallet", "escrow", "stream", "agreement"],
  updated: "2026-11-25",
  blocks: [
    {
      t: "hint",
      tone: "warning",
      title: "Aztec Alpha: real network, no audit, small amounts",
      text: "The private payments wallet on ledgerchat.org runs on Aztec Alpha V6 (Tierra), settled on Ethereum mainnet, which Aztec itself describes as early, unaudited software where bugs, including critical ones, are expected. The wallet is built against Aztec 6.0.0; the public Alpha nodes report software version 6.1.0 on the same rollup and contracts. Private payments there are in cUSDC, a dollar token issued by human.tech, for members of the closed beta, with a cap per payment. HLC, the test token with no monetary value issued by Humanity Ledger and used for the first payments, is no longer listed on Alpha. No contract of ours has an external audit yet; one began on 25 November 2026 and its report is not yet published. Fees are paid in Fee Juice, which you bridge from Ethereum yourself or a contact pays for you through a fee link; Ledger Chat does not pay network fees for anyone. Escrows and payment streams are refused on Alpha. Use amounts you can afford to lose.",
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
        { label: "Bridge from Ethereum", state: "development", text: "An Ethereum portal for DAI, USDC, USDT and ETH, with caps, pause, timelock and sunset, and its private Aztec token are written and tested in CI. They are not deployed and stay off until an external review." },
        { label: "Private fee payment", state: "development", text: "Paying the network fee through the shared PrivateFPC recommended by the Aztec documentation, so the public fee payer is that contract and not your account. Written and off by default; not tried on Alpha yet. Ledger Chat runs no fee contract of its own." },
        { label: "Agreements (escrow and payment stream)", state: "partial", text: "In conversations on the Aztec test network. Contracts not independently audited. Two hardening changes to the contract source (a nullifier on each deposit and on each stream creation) are not compiled into the deployed contracts yet, so the app uses the previous versions until they are." },
        { label: "Pausing new payments", state: "partial", text: "We can switch the app to exits only: new payments and agreements are refused, while claiming, refunding, cancelling and withdrawing keep working. This stops our interface, not the contracts, which have no pause. A modified client can still call them." },
        { label: "Aztec Alpha (mainnet)", state: "partial", text: "Production is built for Alpha. The HLC token is deployed there (block 28992) and checked by our preflight; the first private payment settled in block 29012. Since 23 November 2026 the wallet lists only cUSDC there, for the closed beta (first cUSDC transfer in block 46420). Fees in Fee Juice and per token caps are built; agreements are refused; the external audit begins on 25 November 2026." },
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
  title: "The Humanity Ledger platform paper",
  summary: "A technical description of the platform: its design goals, each subsystem, the threat model and the open problems.",
  keywords: ["whitepaper", "paper", "yellow paper", "technical", "specification", "design", "threat model", "research"],
  updated: "2026-11-25",
  blocks: [
    {
      t: "hint",
      tone: "info",
      text: "Revised 25 November 2026: email sign in removed (2), encrypted attachments (3.2), communities on MLS (4), call signalling on our own relay (5), cUSDC and private fee payment (7, 7.1), threat model and open problems (10, 12). Revised 11 November 2026: linked devices (2.1), private payments on Aztec Alpha with their fees (7), and Ledger Studio on open models (8). The 21 October revision had replaced earlier versions that described components the product does not use, such as Waku routing and a Double Ratchet over X3DH.",
    },
    { t: "h2", text: "Abstract", id: "abstract" },
    {
      t: "p",
      text: "Humanity Ledger is a communication platform in which an Ethereum address is the account. Ledger Chat, its first application, offers direct messages encrypted with MLS through the XMTP network, communities, WebRTC calls and payments signed by the user's own wallet. This paper describes each subsystem, states what each party can observe, and lists the properties the system does not yet provide.",
    },
    { t: "h2", text: "1. Design goals", id: "goals" },
    {
      t: "ol",
      items: [
        "**No phone number, no password.** Possession of a wallet is sufficient to create and use an account.",
        "**Content belongs to the endpoints.** Our servers should not be able to read direct messages.",
        "**No custody.** The platform never holds user funds or keys that can move them.",
        "**Stated limits.** Where a goal is not met, the product says so in the interface and in this paper.",
      ],
    },
    { t: "h2", text: "2. Identity and sessions", id: "identity" },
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
      text: "There is no email or password sign in. Email sign in with a one time code was removed; its routes answer 410 Gone at the edge. A computer without a browser wallet signs in as a linked device of the phone (2.1).",
    },
    { t: "h3", text: "2.1 Linked devices", id: "linked-devices" },
    {
      t: "p",
      text: "A computer is used the way WhatsApp Web or Signal Desktop is: it becomes a linked device of the phone that holds the account, and it never receives the account key. The computer generates an ephemeral P-256 key pair and shows its public key in a QR code that expires after five minutes. The signed in phone scans it, shows a description of the computer taken from its own request (for example Chrome on macOS) and links nothing until the person confirms. It then encrypts to the computer's key, through ECDH and HKDF-SHA256, a random claim code, a device identifier and a fresh 256-bit channel key. The server keeps only that ciphertext and the SHA-256 of the claim; it mints the computer's session and releases it, in HttpOnly cookies, only to the browser that opened the code and proves it decrypted the claim.",
    },
    {
      t: "p",
      text: "When the computer needs a wallet signature, to register its own XMTP installation or to open the private wallet, it sends the request through our server sealed with AES-256-GCM under the channel key, with the request identifier and its kind bound as associated data, so an answer cannot be replayed onto another request. The phone states what the signature is for and signs only on approval. A computer cannot link further devices or answer requests. The phone lists linked computers and unlinks any of them at once by revoking its session token; at most five are linked, and a link lasts seven days.",
    },
    { t: "figure", kind: "device-link", caption: "Figure 1. Linking a computer from the phone. The server relays ciphertext and holds no key that opens it." },
    { t: "h2", text: "3. Direct messages", id: "messages" },
    {
      t: "p",
      text: "Direct messages use the XMTP network, which implements the Messaging Layer Security protocol (RFC 9420). Each browser installation generates its own key material after the user authorises it with a wallet signature. Conversations are MLS groups; the epoch key schedule gives forward secrecy and post compromise security at the granularity of group updates.",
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
    { t: "h2", text: "4. Communities", id: "communities" },
    {
      t: "p",
      text: "Communities, channels, members and roles are rows in PostgreSQL, and permissions are enforced by the server on every request. Invite links carry an HMAC-SHA256 tag so they cannot be forged, and can be revoked.",
    },
    {
      t: "p",
      text: "Since 24 November 2026 a new community starts on MLS when its creator's XMTP client is ready: the client creates the first channel's XMTP group and the server stores only the group identifier; the post routes answer 410 for that community. Any member's client adds people who joined while no administrator was online; only an administrator's client removes. Communities created earlier are not migrated: their posts and channel messages are stored in readable form on the server. An operator switch (`COMMUNITY_MLS_NEW=off`) returns new communities to the earlier form.",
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
      text: "The private wallet runs on Aztec Alpha, the Aztec network that settles on Ethereum mainnet, with cUSDC, a dollar token issued by human.tech that runs the AIP-20 Token of aztec-standards 6.0.0, for members of the closed beta. HLC, the operator's test token with no monetary value on Aztec's standard token contract, carried the first payments and is no longer listed on Alpha. The client derives the secret of a Schnorr account contract from an EIP-712 signature by the user's account key (opened by a passkey through WebAuthn PRF, or held by an Ethereum wallet for older accounts) using HKDF-SHA256, so the same account key always recovers the same account and the server never holds a spending key. A Private eXecution Environment runs in the browser with encrypted storage, decrypts the user's notes and generates proofs on the device. Before any step that moves value the client rereads the node's identity (L1 chain, rollup version and address, Fee Juice portal and token) and refuses a node that differs from the pins compiled into the build.",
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
    { t: "h2", text: "8. Ledger Studio", id: "studio" },
    {
      t: "p",
      text: "Ledger Studio, the AI workspace, runs on open weight models (GPT-OSS 120B and 20B, Qwen) served by Groq at no cost to users. Conversations are stored on the user's device and sent with each turn; the server keeps none of them. It checks the session, the plan and an allowance counted in tokens, then fits each call to the provider's limit of 8,000 tokens per minute by leaving out the oldest messages first and telling the user. A model that is busy falls back to another. Studio is not end to end encrypted: what is sent to it is processed by the provider.",
    },
    { t: "figure", kind: "studio-path", caption: "Figure 4. One Studio turn, from the browser to the model and back." },
    { t: "h2", text: "9. Device protection", id: "pin" },
    {
      t: "p",
      text: "Since 11 November 2026 the PIN screen is off (build flag `NEXT_PUBLIC_ENCLAVE_PIN_LOCK`); sign in with the wallet is the only requirement. When it is on, access to Ledger Chat on a device is gated by a six digit PIN. The server stores Argon2id of the PIN with a per account salt and a server held pepper, limits concurrent hashing work, and allows eight attempts per five minute window. The PIN gates the interface; it is not used to derive message keys.",
    },
    { t: "h2", text: "10. Threat model", id: "threat-model" },
    {
      t: "table",
      head: ["Adversary", "Can", "Cannot"],
      strongFirst: true,
      rows: [
        ["Someone with full control of our servers", "Read fallback messages, posts in communities created before 24 November 2026, contacts and account data. See who is online and the size of encrypted attachments. Deny service.", "Read direct messages delivered through XMTP, attachments or posts in MLS communities. Sign as a user. Move user funds."],
        ["An XMTP node operator", "See encrypted messages, their size and timing, and the conversations they belong to.", "Read them."],
        ["An observer on the user's network", "See which services the user connects to and when.", "Read any content protected by TLS."],
        ["Someone with the user's unlocked device", "Open Ledger Chat if they know the PIN. Read data stored by the browser with developer tools, even without it.", "Sign in on another device without the wallet."],
        ["Someone who tricks the user into scanning their QR code", "Ask to be linked. The phone names the computer and asks for confirmation; once linked, read and send messages until unlinked.", "Obtain the wallet, or any signature the user does not approve on the phone."],
        ["Malware on the user's device", "Everything the user can see.", "Nothing prevents this. No software only design can."],
      ],
    },
    { t: "h2", text: "11. Scaling", id: "scaling" },
    {
      t: "p",
      text: "Web servers are stateless. PostgreSQL is reached through a connection pooler, with a direct connection reserved for migrations. Online status is written to Redis with an expiry rather than to the database. Remaining single instance state, such as device linking codes held in memory, and polling in parts of the interface are the current limits on horizontal scaling.",
    },
    { t: "h2", text: "12. Open problems", id: "open-problems" },
    {
      t: "ul",
      items: [
        "Removing the readable fallback path, by sealing fallback messages on the client or by ensuring both parties have XMTP installations.",
        "Moving communities created before 24 November 2026 to MLS groups.",
        "The external audit that begins on 25 November 2026, and a penetration test of the application.",
        "Removing the public PeerJS fallback, so that call set up never depends on a public service.",
        "Trying the shared PrivateFPC on Aztec Alpha and turning it on, so that a user's transactions cannot be linked to each other through the public fee payer.",
        "Post quantum key exchange for linked devices and messages, for example hybrid ML-KEM, once MLS and the browser support it.",
      ],
    },
    { t: "h2", text: "References", id: "references" },
    {
      t: "ul",
      items: [
        "[EIP-4361: Sign in with Ethereum](https://eips.ethereum.org/EIPS/eip-4361)",
        "[RFC 9420: The Messaging Layer Security protocol](https://www.rfc-editor.org/rfc/rfc9420)",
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
  summary: "Every part of Humanity Ledger, how ready it is, and where its code lives.",
  keywords: ["open source", "source code", "github", "ecosystem", "components", "status", "public goods", "map"],
  updated: "2026-11-25",
  blocks: [
    {
      t: "p",
      text: "Humanity Ledger is one account, held by one verified person and opened by their passkey, and four groups of services built on it. The map shows each one and how ready it is today. The code of all of them is published, so anyone can check what it does.",
    },
    { t: "figure", kind: "ecosystem", caption: "The platform today. Live: in use. Experimental: works, with stated limits. In development: built, not yet switched on." },
    { t: "h2", text: "Where the code lives", id: "code" },
    {
      t: "cards",
      items: [
        { title: "Linked devices", text: "QR linking and the end to end signing channel between phone and computer.", href: "https://github.com/humanityledger/Humanity-Ledger/blob/main/lib/auth/linkedDevices.ts", icon: "smartphone", external: true },
        { title: "Messaging client", text: "XMTP client, MLS conversations and delivery.", href: "https://github.com/humanityledger/Humanity-Ledger/tree/main/lib/xmtp", icon: "message", external: true },
        { title: "Private wallet", text: "Aztec account, proofs on the device, Fee Juice and network pins.", href: "https://github.com/humanityledger/Humanity-Ledger/tree/main/lib/aztec", icon: "wallet", external: true },
        { title: "Circuits and contracts", text: "Noir circuits and Aztec contracts for agreements, with their verification keys.", href: "https://github.com/humanityledger/Humanity-Ledger/tree/main/circuits", icon: "code", external: true },
        { title: "Ledger Studio", text: "Agent loop, Groq client and token metering.", href: "https://github.com/humanityledger/Humanity-Ledger/tree/main/lib/studio", icon: "server", external: true },
        { title: "Security tests", text: "Adversarial, invariant and end to end protocol tests run on every change.", href: "https://github.com/humanityledger/Humanity-Ledger/tree/main/test", icon: "shield", external: true },
      ],
    },
    { t: "h2", text: "Licence", id: "licence" },
    {
      t: "p",
      text: "The code is open source, dual-licensed MIT OR Apache-2.0 at your option: you may read, audit, modify and redistribute it. The names Humanity Ledger and Ledger Chat and their logos are not covered by the licence. See [Content and copyright](/docs/content-policy).",
    },
    { t: "h2", text: "How each part works", id: "design" },
    {
      t: "p",
      text: "The [whitepaper](/docs/whitepaper) describes every subsystem with its diagrams, the threat model and the open problems. Security reports go to [Security](/docs/security-model).",
    },
  ],
};
