import type { DocPage } from "../types";
import { chatWithoutDocument } from "../../access/chat-without-document";

/** Chat first, document later (docs/design/CHAT_WITHOUT_DOCUMENT.md): the texts follow the build switch. */
const OPEN = chatWithoutDocument();

/*
 * Getting started, rewritten on 29 November 2026 for the account model that runs today:
 * ZKPassport first (one person, one account), then one passkey touch that opens or creates the
 * account. Wallet sign in is kept only for accounts made before ZKPassport (/connect?wallet=1).
 * Sources: components/connect/ConnectView.tsx, components/connect/PersonhoodVerify.tsx,
 * app/api/personhood/*, lib/personhood/*, lib/g8/passkeyAccount.ts, lib/g8/deviceKey.ts.
 */

export const overview: DocPage = {
  slug: "overview",
  href: "/docs/overview",
  label: "Overview",
  title: "Ledger Chat documentation",
  summary: "What Ledger Chat is, what it does today, and where to read more.",
  keywords: ["intro", "introduction", "start", "what is", "about", "ledger chat", "begin", "zkpassport"],
  updated: "2026-12-25",
  blocks: [
    {
      t: "p",
      text: OPEN
        ? "**Ledger Chat** is a private messenger for direct conversations, communities, calls, articles and private payments, where no account needs a phone number, an email address or a password, and people who send money have proved with ZKPassport that they are one real person."
        : "**Ledger Chat** is a private messenger for verified people: direct conversations, communities, calls, articles and private payments, where every account belongs to one real person and no account needs a phone number, an email address or a password.",
    },
    {
      t: "p",
      text: OPEN ? "Three ideas shape the product. Your account is a **passkey** held by your own device. Proving once with **ZKPassport** that you are one real person, from the chip of a passport or ID card and a face match made on your phone, is optional for chatting: it adds the verified seal, and private payments, which are by invitation, need it. Your conversations are **encrypted end to end** with the XMTP protocol, and your private payments run on **Aztec**, a privacy network on Ethereum." : "Three ideas shape the product. Your account is a **passkey** held by your own device. Your personhood is proved once with **ZKPassport**, from the chip of a passport or ID card and a face match made on your phone. Your conversations are **encrypted end to end** with the XMTP protocol, and your private payments run on **Aztec**, a privacy network on Ethereum.",
    },
    {
      t: "p",
      text: "This documentation describes the product as it runs today, including what is not finished. Where a feature is in development or limited, the page says so, and the date at the bottom of each page tells you when it was last checked against the code.",
    },
    { t: "h2", text: "Start here" },
    {
      t: "cards",
      items: [
        { title: "Quick start", text: OPEN ? "Open your account with a passkey and start your first conversation." : "Verify with ZKPassport, open your account with a passkey and start your first conversation.", href: "/docs/quickstart", icon: "rocket" },
        { title: "Accounts and sign in", text: "How the passkey, ZKPassport and your devices fit together.", href: "/docs/identity", icon: "key" },
        { title: "Messaging", text: "What is encrypted, what is not, and how to tell the difference.", href: "/docs/ledger-chat", icon: "message" },
        { title: "Architecture", text: "The parts of the system and what each one can see.", href: "/docs/architecture", icon: "server" },
      ],
    },
    { t: "h2", text: "What works today" },
    {
      t: "p",
      text: "Ledger Chat is in early access. The table below is the state of each feature on the date at the bottom of this page.",
    },
    {
      t: "status",
      items: [
        { label: "One person, one account", state: "available", text: OPEN
          ? "Chatting needs only a passkey. ZKPassport, a proof from the chip of a passport or ID card with a face match made on your phone, adds the verified seal and is needed to join a payments beta and send cUSDC. The server refuses a second verified account for the same document or person." 
          : "Every account passes ZKPassport: a proof from the chip of a passport or ID card with a face match, made on your phone. The server refuses a second account for the same document or person. Until 31 December 2026, an account that signs in with an Ethereum wallet may use the app without it and shows no verified seal." },
        { label: "Verified name and gold tick", state: "available", text: "Everyone sees your given name and the initial of your surname, taken from the document, with a gold tick. It cannot be edited." },
        { label: "Sign in with a passkey", state: "available", text: OPEN ? "One touch of Face ID, a fingerprint or Windows Hello opens or creates your account. No wallet, no document and no password." : "After the ZKPassport scan, one touch of Face ID, a fingerprint or Windows Hello opens or creates your account. No wallet and no password." },
        { label: "Older wallet accounts", state: "partial", text: "Accounts created with an Ethereum wallet before ZKPassport keep signing in with that wallet, from a separate link. They cannot yet be opened with a passkey." },
        { label: "Several devices", state: "available", text: "Add a phone or a computer to your account. Your other device confirms with a pairing code, and the account key travels sealed between your two devices." },
        { label: "Direct messages", state: "available", text: "Encrypted on your device and delivered through the XMTP network." },
        { label: "Fallback delivery", state: "partial", text: "When XMTP delivery fails, a message can travel through our server in readable form. The chat labels these messages." },
        { label: "Communities", state: "partial", text: "Channels, roles, posts, polls and articles. Private communities created from 24 November 2026 keep their posts in an end to end encrypted XMTP group; public and older communities are stored on our server in readable form." },
        { label: "Articles", state: "available", text: "Long pieces with headings, tables, columns, code and formulas, sent as one end to end encrypted message." },
        { label: "Voice and video calls", state: "available", text: "One to one calls in HD, encrypted by WebRTC, relayed through Cloudflare when a direct route is blocked." },
        { label: "Private payments on Aztec", state: "partial", text: "Shield, send, receive and unshield cUSDC on Aztec Alpha, for members of a closed beta, with a cap per payment. Each account pays its own network fee, and that account is public. No external audit yet." },
        { label: "Receiving from Ethereum", state: "development", text: "Receiver addresses and a portal to Aztec are written and tested, not deployed." },
        { label: "Attachments", state: "available", text: "Encrypted in your browser before upload; our storage holds only data it cannot read." },
        { label: "Languages", state: "available", text: "English, Spanish, Russian, German and Chinese, for the website and the chat. English is the reference text, and the legal pages are in English only." },
        { label: "Windows app", state: "partial", text: "An unsigned preview build. The web app is the supported client." },
        { label: "iPhone and Android apps", state: "development", text: "Not yet submitted to the App Store or Google Play. Ledger Chat works in the phone's browser." },
      ],
    },
    { t: "h2", text: "How the documentation is organised" },
    {
      t: "defs",
      items: [
        { term: "Getting started", text: "Your account, ZKPassport, passkeys, devices and the PIN screen." },
        { term: "Ledger Chat", text: "Each feature of the messenger, what it does and what it reveals." },
        { term: "Protocol", text: "The architecture, the cryptography in use, zero knowledge and the whitepaper." },
        { term: "Diagrams", text: "The same system drawn as flows: messages, payments, identity and security." },
        { term: "Security", text: "Our security model, what each party can see, the open findings and how to report a new one." },
        { term: "Company and legal", text: "Who we are, how to reach us, and the terms and policies that apply." },
      ],
    },
    {
      t: "hint",
      tone: "info",
      title: "Found a mistake?",
      text: "Every page can be corrected on GitHub, with the link at the bottom of the page. You can also write to [help@ledgerchat.org](mailto:help@ledgerchat.org).",
    },
  ],
};

export const quickstart: DocPage = {
  slug: "quickstart",
  href: "/docs/quickstart",
  label: "Quick start",
  summary: "Go from nothing to your first private conversation in a few minutes.",
  keywords: ["getting started", "setup", "first steps", "how to", "begin", "tutorial", "install", "download", "zkpassport", "passkey"],
  updated: "2026-12-25",
  blocks: [
    {
      t: "p",
      text: "Ledger Chat runs in your browser, on a phone or a computer. You do not need to install it, and signing up, signing in and sending messages are free.",
    },
    { t: "h2", text: "Before you begin" },
    {
      t: "ul",
      items: [
        "A recent version of Safari, Chrome, Edge, Firefox or Brave.",
        ...(OPEN ? [] : ["The **ZKPassport** app on your phone, from the App Store or Google Play, with your passport, national ID card or residence permit added. The document needs an NFC chip; the app reads it when you hold the phone against the document."]),
        "A device that can make a passkey: Face ID or Touch ID, a fingerprint on Android, Windows Hello, or a security key.",
        OPEN ? "No identity document. Verifying with ZKPassport is optional and can wait." : "About five minutes.",
      ],
    },
    { t: "h2", text: "Create your account" },
    {
      t: "steps",
      items: [
        ...(OPEN
          ? [
            { title: "Open Ledger Chat", text: "Go to [ledgerchat.org](/connect). A short check asks you to follow a light with your finger or the mouse, which slows down automated accounts. If you cannot follow it, there is another way below the board." },
            { title: "Create your account", text: "Choose **Create my account** and confirm with Face ID, a fingerprint, Windows Hello or your screen lock. This makes a passkey on your device, and that passkey is your account: it opens the same one every time after. Some browsers ask for a second touch to finish." },
          ]
          : [
            {
              title: "Open Ledger Chat",
              text: "Go to [ledgerchat.org](/connect). The sign in page shows a code for ZKPassport, and on a phone a button that opens the app.",
            },
            {
              title: "Verify with ZKPassport",
              text: "Scan the code with the ZKPassport app, or tap the button on your phone. Review what Ledger Chat asks for, then confirm with your face: the app compares it with the photo stored in the chip. The proof is made on your phone.",
            },
            {
              title: "Open your account with a passkey",
              text: "Back on the page, confirm once with Face ID, a fingerprint or Windows Hello. This creates your passkey and your account the first time, and opens the same account every time after. Safari may ask for a second touch to finish setting up the passkey.",
            },
            {
              title: "See your verified name",
              text: "Your profile shows your given name and the initial of your surname with a gold tick. Everyone you talk to sees the same name. It comes from the document and cannot be edited.",
            },
          ]),
        {
          title: "Start a conversation",
          text: "Search for someone by name or address, or scan their code. Your first message sets up an end to end encrypted conversation between your devices and theirs.",
        },
        ...(OPEN ? [{ title: "Verify, if you want the gold tick", text: "Install the **ZKPassport** app and add a passport, national ID card or residence permit with an NFC chip. In Ledger Chat open **Settings**, then **Verified identity**. People then see your given name and the initial of your surname with a gold tick, taken from the document. You need it to join a payments beta and to send cUSDC, not to chat." }] : []),
      ],
    },
    {
      t: "hint",
      tone: "info",
      title: "Nothing is paid and nothing is written to a blockchain",
      text: "Creating an account, verifying with ZKPassport and signing in send no transaction and cost nothing. If anything asks you to pay or approve a transaction at these steps, stop: it is not Ledger Chat.",
    },
    { t: "h2", text: "Add your other devices" },
    {
      t: "ul",
      items: [
        "**A computer, from your phone:** on the computer choose **Use your phone**, and scan the code with the phone where you are signed in.",
        "**A phone, from your computer:** on the computer open **Settings**, then **Linked devices**, and scan the code with the phone's camera.",
        OPEN ? "**A device of its own:** on a phone or computer where your account opens with its own passkey, open **Settings**, then **Linked devices**, and scan its code with the new one, which makes its own passkey. Both screens show the same pairing code." : "**A device of its own:** verify with ZKPassport on it, then confirm the request on a device where you are already signed in. Both screens show the same pairing code.",
      ],
    },
    { t: "h2", text: "Next steps" },
    {
      t: "ul",
      items: [
        "Read [Accounts and sign in](/docs/identity) to understand what keeps your account safe.",
        "Read [Messaging](/docs/ledger-chat) to see what is encrypted and how fallback messages are labelled.",
        "Join or create a [community](/docs/communities).",
        "Choose your language from the language menu: English, Spanish, Russian, German or Chinese.",
      ],
    },
    {
      t: "hint",
      tone: "warning",
      title: "Keep your account safe",
      text: "Your passkey is your account. Keep it in a passkey manager that backs it up, such as iCloud Keychain or Google Password Manager, and keep a second device linked. We cannot reset a passkey, and we will never ask you for a code, a recovery phrase or a passkey prompt by message or by call.",
    },
  ],
};

export const identity: DocPage = {
  slug: "identity",
  href: "/docs/identity",
  label: "Accounts and sign in",
  summary: "How ZKPassport, your passkey and your devices make one account for one person, and what happens if you lose access.",
  keywords: ["passkey", "zkpassport", "login", "log in", "sign in", "account", "recovery", "lost", "face id", "windows hello", "wallet", "siwe", "session", "identity", "gold tick", "verified"],
  updated: "2026-12-25",
  blocks: [
    {
      t: "p",
      text: OPEN ? "A Ledger Chat account has two parts that are deliberately kept apart. **What opens your account** is a passkey on your device. **Who you are** is something you may prove once with ZKPassport, for the verified seal and to send private payments; it is turned into two keyed fingerprints that let the server refuse a second verified account for the same person. The server never holds your document, and it never holds a key that could open your account or read your messages." : "A Ledger Chat account has two parts that are deliberately kept apart. **Who you are** is proved with ZKPassport, once, and turned into two keyed fingerprints that let the server refuse a second account for the same person. **What opens your account** is a passkey on your device. The server never holds your document, and it never holds a key that could open your account or read your messages.",
    },
    { t: "h2", text: "One person, one account: ZKPassport" },
    {
      t: "p",
      text: "[ZKPassport](https://zkpassport.id) is an open source identity protocol. In May 2026 Aztec Labs acquired Obsidion, the company behind it, and the protocol remains open source. Its app reads the NFC chip of a passport, national ID card or residence permit, checks the issuing state's signature on the chip, compares your face with the photo stored in it, and produces a zero knowledge proof on your phone. Ledger Chat checks that proof on its server before anything is trusted.",
    },
    {
      t: "table",
      head: ["What Ledger Chat receives", "What it does with it"],
      strongFirst: true,
      rows: [
        ["That the document is genuine and the face matched", "Checked once, with the proof. A failed face match is refused."],
        ["A unique identifier of the document, scoped to ledgerchat.org", OPEN ? "Turned into a keyed fingerprint (HMAC with a server secret) and kept, so the same document cannot verify a second account." : "Turned into a keyed fingerprint (HMAC with a server secret) and kept, so the same document cannot open a second account."],
        ["Your given name, surname and date of birth", "Used only while the proof is checked, to make a second keyed fingerprint of the person, so a second document of the same person is refused too. Only the given name and the initial of the surname are kept, for the gold tick."],
        ["Your nationality", "Shown on your own identity card in Settings, kept encrypted on your device only. The server does not store it."],
      ],
    },
    {
      t: "p",
      text: "The proof is bound to a single use request: a random value issued by the server for this browser, which expires after ten minutes. A proof cannot be replayed for another request or another account.",
    },
    { t: "h2", text: "Your account: a passkey" },
    {
      t: "p",
      text: "A passkey is a key pair made and kept by your device or your passkey manager, unlocked with Face ID, a fingerprint, Windows Hello or a security key. Ledger Chat uses the passkey's **PRF** extension, which returns a secret only after your biometric check. Your account key is derived from that secret on your device, and the address of your account comes from that key.",
    },
    {
      t: "steps",
      items: [
        ...(OPEN ? [] : [{ title: "You verify with ZKPassport", text: "The server checks the proof and keeps the two fingerprints on your request for up to thirty minutes." }]),
        { title: "You touch your passkey", text: "Your device derives your account key and signs a sign in message in the [EIP-4361](https://eips.ethereum.org/EIPS/eip-4361) format, with a single use value from the server. Nothing leaves the device except the signature." },
        { title: "The server opens a session", text: OPEN ? "It checks the signature, the domain and the single use value. The session lives in a cookie that scripts on the page cannot read, for seven days or until you sign out." : "It checks the signature, the domain and the single use value, then binds your verified person to your account. The session lives in a cookie that scripts on the page cannot read, for seven days or until you sign out." },
        ...(OPEN ? [{ title: "If you verify, your person is bound to the account", text: "The server checks the ZKPassport proof, keeps the two fingerprints with the account you are signed in to and adds the gold tick to your name." }] : []),
      ],
    },
    {
      t: "hint",
      tone: "info",
      title: "Your passkey must open the same account every time",
      text: "If you come back and your passkey opens a different address from the one your person is bound to, Ledger Chat does not create a second, empty account. It offers to add this device to your existing account instead.",
    },
    { t: "h2", text: "Several devices" },
    {
      t: "p",
      text: "A passkey made with Windows Hello does not reach an iPhone, and a passkey in iCloud Keychain does not reach Windows. Ledger Chat therefore lets a device that already holds your account hand the account key to a new device, sealed so that only that device can open it:",
    },
    {
      t: "steps",
      items: [
        { title: "The new device asks", text: "It creates its own passkey and a temporary key pair, and opens a request that lives fifteen minutes. A request is opened either with a fresh ZKPassport proof of the same document, or with a single use code shown on your computer." },
        { title: "Both screens show a pairing code", text: "The code is derived from the new device's public key. If it differs between the screens, someone is in the middle: refuse the request." },
        { title: "Your other device confirms", text: "It asks for its own passkey, then seals the account key to the new device with X-Wing and P-256 together, HKDF-SHA-256 and AES-256-GCM. The server relays public keys and ciphertext only." },
        { title: "The new device keeps it", text: "It wraps the account key under its own passkey. From then on, its Face ID or fingerprint opens the same account, with the same address and balances." },
      ],
    },
    {
      t: "p",
      text: "If the device that holds your account is signed out or closed, the request waits. Sign in there, keep Ledger Chat open, and confirm. A notification is sent to that device when push notifications are set up. See [Linked devices](/docs/devices).",
    },
    { t: "h2", text: "Accounts created with a wallet" },
    {
      t: "p",
      text: OPEN
        ? "Before 29 November 2026 an account could be an Ethereum wallet. Those accounts keep working: the sign in page has a separate link for them, and they sign the same EIP-4361 message with the wallet. They open the chat and the private wallet, and show no verified seal until the person verifies with ZKPassport. Their balances stay where they are. A wallet account cannot yet be opened with a passkey, because its key is held by the wallet and not by Ledger Chat."
        : "Before 29 November 2026 an account could be an Ethereum wallet. Those accounts keep working: the sign in page has a separate link for them, and they sign the same EIP-4361 message with the wallet. Until 31 December 2026 they may use the app without ZKPassport and show no verified seal; after that date the chat asks for ZKPassport, and their private wallet still opens so the money can be moved out. Their balances stay where they are. A wallet account cannot yet be opened with a passkey, because its key is held by the wallet and not by Ledger Chat.",
    },
    { t: "h2", text: "If you lose access" },
    {
      t: "ul",
      items: [
        "**You lose one device.** Open your account on another device that holds it, and add a new device from there.",
        "**You lose every device but your passkey is synced.** A passkey kept in iCloud Keychain, Google Password Manager or another passkey manager comes back on a new device signed in to the same manager, and opens the same account.",
        OPEN ? "**You lose every device and the passkey.** Nobody can open the account again, including us: the key that opens it was never on our servers. You can open a new account and chat, but if the lost one was verified, the same document cannot verify the new one. Contact us if this happens; a recovery path for this case is not yet available." : "**You lose every device and the passkey.** Nobody can open the account again, including us: the key that opens it was never on our servers. Because each person can hold one account, ZKPassport will also refuse a new account for the same document. Contact us if this happens; a recovery path for this case is not yet available.",
      ],
    },
    {
      t: "hint",
      tone: "danger",
      title: "We will never ask you for a code or a passkey prompt",
      text: "Not by email, not in a chat, not on a call. A pairing code is only ever compared between your own two screens. Anyone asking you to read one out, or to approve a request you did not start, is trying to take your account.",
    },
  ],
};

export const pin: DocPage = {
  slug: "pin",
  href: "/docs/pin",
  label: "Your PIN",
  summary: "What the six digit PIN protects, how it is stored, and what to do if you forget it.",
  keywords: ["pin", "enclave", "lock", "passcode", "code", "locked out", "forgot pin", "reset pin", "attempts", "app lock"],
  updated: "2026-11-29",
  blocks: [
    {
      t: "p",
      text: "**Ledger Chat does not ask you to create a PIN.** Your account is opened with a passkey. The PIN screen is a lock in front of the app that the operator can switch on (`NEXT_PUBLIC_ENCLAVE_PIN_LOCK=on`); it is off on ledgerchat.org. When it is on, you create a PIN and the **App lock** setting asks for it each time Ledger Chat opens. The rest of this page describes the PIN for when it is on.",
    },
    {
      t: "p",
      text: "The PIN stops someone who picks up a device where you are signed in, such as a shared or unattended computer, from opening your conversations in the app.",
    },
    { t: "h2", text: "What the PIN does and does not do" },
    {
      t: "table",
      head: ["The PIN", "Details"],
      strongFirst: true,
      rows: [
        ["Unlocks Ledger Chat", "You enter it when you open Ledger Chat on a device, before any conversation is shown."],
        ["Does not encrypt messages", "Message encryption comes from the XMTP keys on your device. The PIN is a lock in front of the app, not a key to your messages."],
        ["Does not replace your passkey", "Your passkey is still your account. The PIN cannot be used to sign in on a new device."],
        ["Is not a substitute for locking your device", "Someone with technical skill and access to your unlocked computer can read data the browser has stored, with or without the PIN. Lock your device when you leave it."],
      ],
    },
    { t: "h2", text: "How the PIN is stored" },
    {
      t: "p",
      text: "Your PIN is never stored as you typed it. Our server stores the result of **Argon2id**, a password hashing function designed to be slow to guess, computed from your PIN, a salt unique to your account and a secret held only by the server.",
    },
    {
      t: "p",
      text: "After **eight wrong attempts within five minutes**, the PIN is locked for the rest of that window. The app tells you how many attempts remain and when you can try again.",
    },
    { t: "h2", text: "Changing or removing your PIN" },
    {
      t: "p",
      text: "Open **Settings** in Ledger Chat and choose the PIN option. You need your current PIN to change it or to remove it.",
    },
    { t: "h2", text: "If you forget your PIN" },
    {
      t: "p",
      text: "Wait for the lock to expire and try again carefully. If you cannot remember it, contact us at [help@ledgerchat.org](mailto:help@ledgerchat.org) from Ledger Chat or from the address you used with us before.",
    },
    {
      t: "hint",
      tone: "info",
      text: "Choose a PIN that is not your birthday, not a repeated digit and not one you use for a bank card.",
    },
  ],
};
