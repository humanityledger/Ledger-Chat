import type { DocPage } from "../types";
import { chatWithoutDocument } from "../../access/chat-without-document";

const OPEN = chatWithoutDocument();

export const securityModel: DocPage = {
  slug: "security-model",
  href: "/docs/security-model",
  label: "Security model",
  summary: "What Ledger Chat protects you from, what it does not, and what you can do yourself.",
  keywords: ["security", "threat model", "safety", "protect", "hack", "breach", "attack", "risk", "trust"],
  updated: "2026-12-25",
  blocks: [
    {
      t: "p",
      text: "No product protects against everything. This page explains, in plain terms, which risks Ledger Chat is designed to handle and which ones remain your responsibility or are still open.",
    },
    {
      t: "hint",
      tone: "warning",
      title: "BN254 warning, 6 December 2026",
      text: "Some protections below rest on proofs over BN254, which the Ethereum Foundation advised to treat as insecure: one person behind many accounts (ZKPassport proofs) and private payments on Aztec. Your messages do not. See the [BN254 notice](/docs/bn254).",
    },
    { t: "h2", text: "What we protect against" },
    {
      t: "table",
      head: ["Risk", "How Ledger Chat handles it"],
      strongFirst: true,
      rows: [
        ["Someone reading your direct messages on the way", "Messages are encrypted on your device and only decrypted on the recipient's."],
        ["Our own servers being breached", "Direct messages delivered through XMTP are not on our servers in readable form. The private wallet's keys never reach our servers; a passkey backup is ciphertext we cannot open."],
        ["Someone pretending to be you", "Signing in needs a signature by your account key, which only your passkey, or for older accounts your wallet, can produce. Our servers ignore any identity the browser claims that is not backed by a valid session."],
        ["One person behind many accounts", OPEN
          ? "Chatting needs a passkey and a short check that a person is present, which slows down automated accounts and does not stop a patient person. ZKPassport adds the verified seal and is needed to join a payments beta and to send cUSDC. The server refuses a second verified account for the same document, or for another document with the same names and date of birth."
          : "Every account passes ZKPassport, except that until 31 December 2026 an account that signs in with an Ethereum wallet may use the app without it and shows no verified seal. The server refuses a second verified account for the same document, or for another document with the same names and date of birth."],
        ["Password leaks and SIM swaps", "There is no password to leak and no phone number to steal."],
        ["A private payment going to the wrong person", "Before you pay, Ledger Chat checks a proof that the Aztec address belongs to the person in the conversation. The proof names the network, so an address announced on the test network cannot receive a payment of real value."],
        ["Losing a device", "Your passkey, if your passkey manager syncs it, or another device that holds your account opens the same account. Before any key is used, the app checks that what a passkey unlocked is your own account."],
        ["A wrong or tampered configuration", "The private wallet refuses an Aztec node on another network. The Ethereum portal, once deployed, turns itself off if a token address is not the official one."],
        ["An incident in progress", "We can stop new private payments from the app at once. Claims, refunds and withdrawals of your own money keep working."],
      ],
    },
    { t: "h2", text: "What we do not protect against yet" },
    {
      t: "ul",
      items: [
        "**Messages sent through the fallback path** and **posts in public communities and in those created before 24 November 2026** can be read by our servers. Attachments are encrypted on your device. See [Who sees what](/docs/data-inventory) for the full list.",
        "**Metadata.** Our servers know who your contacts are, which communities you belong to and when you are online. XMTP nodes can see when encrypted messages are sent.",
        "**Your IP address in calls**, unless you turn on the setting that relays every call.",
        "**Someone using your unlocked browser profile.** The local message history and the private wallet live in your browser. Anyone who can use it while it is unlocked can read the history and open the wallet.",
        "**The fee payer of a private payment.** Your account pays each network fee publicly, so its transactions can be linked to each other, although amounts and recipients stay private. Paying the fee through a shared private fee contract is written and off by default.",
        "**Losing every device and your passkey.** Nobody can open the account again, and because each person may hold only one account, a new one is refused. A recovery path for this case does not exist yet.",
        "**A future quantum computer.** The connection to our site and the secrets of every conversation are already agreed with hybrid post-quantum key exchange; payments, proofs and signatures remain classical and move with Aztec and Ethereum. See [Post-quantum plan](/docs/post-quantum).",
        "**Code without an audit.** None of our code or contracts has an external audit, and no auditor is engaged yet. When a report exists, it will be published in full on the [audits page](/docs/audits).",
      ],
    },
    { t: "h2", text: "What no messenger can protect against" },
    {
      t: "ul",
      items: [
        "Malware on your device, which can see whatever you see.",
        "A person you are talking to who saves or shares what you send.",
        "Someone who controls your passkey, or one of your devices while it is unlocked. They are you, as far as any system can tell.",
      ],
    },
    { t: "h2", text: "What you can do" },
    {
      t: "steps",
      items: [
        { title: "Protect your passkey", text: "Keep it in a passkey manager that backs it up, lock your devices, and never confirm a device request you did not start yourself." },
        { title: "Check what you sign", text: "A sign in message for Ledger Chat names this website. A message for any other domain, or a request to approve a transaction, is not our sign in." },
        { title: "Watch for the label", text: "If a message is marked **Not end to end encrypted**, treat it like an email: fine for most things, not for secrets." },
        { title: "Lock your devices", text: "Use a screen lock on every device where you use Ledger Chat." },
        { title: "Review your devices and passkeys", text: "In **Settings**, open **Linked devices**; in the private wallet, open **Security**. Remove any device or passkey you no longer control: it can open your account and spend from it." },
      ],
    },
  ],
};

export const audits: DocPage = {
  slug: "audits",
  href: "/docs/audits",
  label: "Audits and findings",
  title: "Security audits and open findings",
  summary: "Which reviews have taken place, what they found, what has been fixed and what is still open.",
  keywords: ["audit", "security", "pentest", "penetration test", "review", "findings", "vulnerability", "report", "fixed", "open issues"],
  updated: "2026-11-29",
  blocks: [
    { t: "h2", text: "Independent reviews" },
    {
      t: "status",
      items: [
        { label: "External audit", state: "unavailable", text: "None yet, and no auditor is engaged. Until a report is published here, nothing is externally audited." },
        { label: "Application penetration test", state: "unavailable", text: "Not carried out yet." },
        { label: "Internal code review", state: "available", text: "October 2026, the private wallet and portal in November 2026, the chat and test suite on 24 November 2026, and identity, sign in and device linking from 26 to 29 November 2026. Results below." },
      ],
    },
    {
      t: "p",
      text: "When an independent report is published, it will be linked here in full, including any findings we disagree with.",
    },
    { t: "h2", text: "Internal review, October 2026" },
    {
      t: "p",
      text: "The review read the code that handles identity, sessions, messages and private balances, rather than relying on documentation. Findings are described here by their effect on you. Technical detail lives in the repository.",
    },
    { t: "h3", text: "Fixed" },
    {
      t: "table",
      head: ["Finding", "Effect before the fix"],
      strongFirst: true,
      rows: [
        ["Identity taken from request headers", "Some routes trusted an address sent by the browser. Every route now reads identity only from the verified session."],
        ["Shielded balance readable by address", "Anyone could query the private balance of any address. The endpoint now answers only for the signed in account."],
        ["Public route matching too broad", "A route whose name began like a public one was treated as public. Matching now respects path boundaries."],
        ["Cross site requests", "State changing requests from other websites were not reliably refused. They now are."],
        ["Sign in nonce", "The nonce could be chosen by the browser. It is now issued and checked by the server."],
        ["PIN check failing for everyone", "A bug made every PIN check fail after the PIN was set. Verification now works as intended."],
        ["Session token algorithm", "One path accepted tokens without fixing the signing algorithm. It is now fixed to HMAC-SHA256."],
      ],
    },
    { t: "h2", text: "Internal review, November 2026" },
    {
      t: "p",
      text: "A review of the passkey unlock, the private wallet's Ethereum portal code and their configuration, made before any of it holds funds.",
    },
    { t: "h3", text: "Fixed before release" },
    {
      t: "table",
      head: ["Finding", "Effect before the fix"],
      strongFirst: true,
      rows: [
        ["Passkey unlock trusted the unwrapped key", "A corrupted or planted passkey record could have opened an account other than yours. The key a passkey unlocks must now be your own wallet's signature before anything is derived from it."],
        ["Backup could replace a record on your device", "A bad copy from the server would have overwritten the good record on your device and stopped the passkey from working there. Records on your device now always win."],
        ["Passkeys tied to the exact host", "A passkey enrolled on www.ledgerchat.org did not work on ledgerchat.org. Passkeys are now tied to ledgerchat.org on every subdomain."],
        ["Exits blocked during a pause", "Pausing new payments would also have blocked claiming a deposit or withdrawing to Ethereum. Those exits now always work."],
        ["Portal token not checked against the portal", "A token wired to another Ethereum contract would have burned a withdrawal. The wallet now reads the token's portal on your device and refuses a mismatch."],
        ["Look alike tokens in the configuration", "A release could have listed a fake USDC. On Ethereum, every token must now be the official contract with its real decimals, or the portal stays off."],
        ["A withdrawal the wallet could not finish", "Starting a withdrawal needs a second step on Ethereum that the wallet does not send yet. The withdraw form stays off until it does."],
        ["Attachments stored as uploaded", "Files could be opened by anyone with the link. They are now encrypted in the browser before upload; storage holds only ciphertext."],
      ],
    },
    { t: "h2", text: "Internal review, 24 November 2026" },
    {
      t: "p",
      text: "A pass over the chat, the documentation site and the continuous integration checks that guard every change.",
    },
    { t: "h3", text: "Fixed" },
    {
      t: "table",
      head: ["Finding", "Effect before the fix"],
      strongFirst: true,
      rows: [
        ["Replies in chats with an unresolved sender", "When Ledger Chat could not resolve who wrote, the chat was filed under an XMTP identifier and every reply failed with Not sent. Those chats now reach the same conversation, and a failed message can be sent again."],
        ["Install step of the checks", "The lockfile lacked a package the code required, so the required checks stopped before running. The lockfile is complete and the four required checks run on every change."],
        ["Stale tests", "Nineteen tests matched comments or older code instead of the guarantee they protect. They now check the code, with the same guarantees."],
        ["Build settings", "Three public settings, including the switch for private fee payment, never reached the production build. They now do."],
        ["Documentation pages", "After the translation release, every page under /docs failed to render. A test now walks every server page and fails if one reaches a browser only function."],
      ],
    },
    { t: "h2", text: "Internal review, 26 to 29 November 2026" },
    {
      t: "p",
      text: "A review of ZKPassport verification, passkey accounts, adding a device and communities, made while they went into production. Each finding was reproduced before it was fixed.",
    },
    { t: "h3", text: "Fixed" },
    {
      t: "table",
      head: ["Finding", "Effect before the fix"],
      strongFirst: true,
      rows: [
        ["Every ZKPassport check failed", "The server could not load the ZKPassport library and answered every proof with an error. It now loads the library's server build, and proofs are checked end to end."],
        ["Phone sign in stopped while waiting for the computer", "A phone whose passkey lived on another device waited for that device, and the request expired unseen after five minutes. Requests now last fifteen minutes, reach hidden tabs and can be asked again without a new scan."],
        ["Sign in limits per network address", "Hundreds of phones behind one mobile network address shared one limit, so a few people could lock out the rest. Limits now count per device, with a wide ceiling per address."],
        ["A sign in setting that could lock everyone out", "On 26 November a server setting required a presence check that the page did not show, and every sign in was refused. The setting now applies only when the page can show the check."],
        ["Many proofs at once", "Each ZKPassport check takes about two seconds of processor time. Checks now wait in a short queue instead of failing, and a busy answer keeps the proof so the page can send it again."],
        ["Administrators acting on each other", "An administrator could demote or remove another administrator. A role now acts only on members ranked below it, and our server checks every change."],
        ["A community channel no device could reach", "If the only browser holding a new channel's encrypted group was cleared, nobody could post. The group is now published at once, and an owner or administrator can restore the channel."],
      ],
    },
    { t: "h3", text: "Open" },
    {
      t: "table",
      head: ["Finding", "Effect today", "Status"],
      strongFirst: true,
      rows: [
        ["Readable fallback messages", "Messages that fail XMTP delivery are stored readable on our server.", "Labelled in the chat. Server side rejection is ready and waits for client side sealing."],
        ["Community content", "In public communities and in those created before 24 November 2026, posts and channel messages are stored readable on our server.", "Private communities keep their posts in an end to end encrypted XMTP group. Public ones are readable by design, and older ones are not migrated."],
        ["Session cookies", "Two cookie names carry the same session while older code is migrated.", "In progress."],
        ["Dependencies", "Some third party packages have published advisories.", "Being upgraded in order of severity."],
        ["Public fee payer", "Each private transaction names the account that pays its fee.", "Payment through the shared PrivateFPC is written and off by default; not tried on Aztec Alpha yet."],
        ["Passkeys on real devices", "Passkey unlock is tested against a simulated authenticator only.", "To be tested on iPhone, Android, Windows and a security key."],
        ["Contracts not audited", "Escrow, streams, the identity contract and the Ethereum portal have no external audit.", "There is no external audit, and none is sought. Escrow, streams and the portal stay off Aztec Alpha and Ethereum until each has its internal release and a recorded deployment."],
        ["Second account with a differently spelled document", "Two documents that spell a name differently can still give one person two accounts.", "Open. The same names and date of birth are caught."],
        ["Same name and date of birth", "A second, different person with the same full name and date of birth is refused.", "Open. A manual path is not built yet."],
        ["No recovery after losing every device and passkey", "The account cannot be opened again, and ZKPassport refuses a new one for the same person.", "Open."],
      ],
    },
    {
      t: "hint",
      tone: "info",
      text: "Found something that is not on this list? Please tell us privately first. See [Report a vulnerability](/docs/bug-bounty).",
    },
  ],
};

export const bugBounty: DocPage = {
  slug: "bug-bounty",
  href: "/docs/bug-bounty",
  label: "Report a vulnerability",
  summary: "How to tell us about a security problem privately, and what happens after you do.",
  keywords: ["bounty", "bug", "report", "disclosure", "vulnerability", "responsible disclosure", "security contact", "cve", "scope"],
  updated: "2026-11-29",
  blocks: [
    {
      t: "p",
      text: "If you believe you have found a security problem in Ledger Chat, we want to hear about it before anyone else does.",
    },
    { t: "h2", text: "How to report" },
    {
      t: "steps",
      items: [
        { title: "Use a private channel", text: "Report through [GitHub private vulnerability reporting](https://github.com/ledgerchatapp/Ledger-Chat/security/policy), or email [help@ledgerchat.org](mailto:help@ledgerchat.org). Please do not open a public issue." },
        { title: "Tell us how to reproduce it", text: "The affected page or endpoint, the steps you took, what you expected and what happened. A short proof of concept helps." },
        { title: "Give us time to fix it", text: "Please keep the details private until a fix is released or until we have agreed a date with you." },
      ],
    },
    { t: "h2", text: "What we most want to hear about" },
    {
      t: "ul",
      items: [
        "A way to open a second account for the same person, or to pass verification without a genuine document and a matching face.",
        "A way to act as another account: forging a session, a sign in, a linked device or a request to add a device.",
        "A way for our server, or anyone on the path, to read end to end encrypted messages, attachments or posts.",
        "A way to move or freeze someone else's funds in the private wallet, or to make a payment reach the wrong person.",
        "Anything that exposes the identity data described in [Who sees what](/docs/data-inventory).",
      ],
    },
    {
      t: "p",
      text: "A problem in ZKPassport, XMTP or Aztec themselves belongs with their teams. Tell us as well if it affects Ledger Chat, so we can protect people while it is fixed.",
    },
    { t: "h2", text: "What you can expect from us" },
    {
      t: "ul",
      items: [
        "A reply confirming we have your report.",
        "Updates while we investigate and fix it.",
        "Credit in the [changelog](/changelog) and on the [audits page](/docs/audits), if you would like it.",
      ],
    },
    { t: "h2", text: "Guidelines" },
    {
      t: "ul",
      items: [
        "Test only against accounts you own or have permission to use.",
        "Do not access, change or delete other people's data, and stop as soon as you see data that is not yours.",
        "Do not run tests that degrade the service for others, such as load or spam tests.",
      ],
    },
    {
      t: "hint",
      tone: "info",
      text: "We do not run a paid bounty programme yet. If that changes, this page will say so first.",
    },
  ],
};

export const dataInventory: DocPage = {
  slug: "data-inventory",
  href: "/docs/data-inventory",
  label: "Who sees what",
  summary: "For each kind of data in Ledger Chat: who can read it, written from the code and kept with it.",
  keywords: ["privacy", "data", "metadata", "server", "who can see", "inventory", "fee payer", "contacts"],
  updated: "2026-12-25",
  blocks: [
    {
      t: "p",
      text: "This page lists what each party can read: the people in a conversation, our server, the XMTP network and anyone watching Aztec. It is written from the code, and the same pull request that changes the code changes this page. The repository keeps the same list with file references in `docs/privacy/DATA_INVENTORY.md`.",
    },
    { t: "h2", text: "Messages and calls" },
    {
      t: "table",
      head: ["Data", "Who can read it"],
      strongFirst: true,
      rows: [
        ["Direct and group messages", "Only the people in the conversation. XMTP nodes store ciphertext."],
        ["Attachments and voice notes", "Only the people in the conversation. Our server stores ciphertext and never has the key."],
        ["Community posts", "Private communities created from 24 November 2026: only the members, in an XMTP MLS group. Public and older communities: our server can read them."],
        ["When you were last online", "Our server, which keeps the last time for 30 days, and your contacts. You can hide it from them in Settings."],
        ["That you are typing", "Only the people in the conversation, over XMTP. You can turn it off in Settings."],
        ["Your contact list", "Our server stores who you have as a contact."],
        ["People you blocked", "Our server, so that it refuses their contact requests and messages."],
        ["Gifts", "Our server stores who gave each gift, who has it, who had it before and since when. The note goes only in the encrypted chat. Other people see a gift and who gave it once its owner has opened it, unless the owner takes it off the profile."],
        ["Your username", "Our server, linked to your account address. People can find you only by your exact username."],
        ["Notifications", "By default they say only New message: not the text and not who sent it. You can turn previews on."],
        ["Stories", "The people you share them with and our server, for 24 hours: they are not end to end encrypted. You see who opened each one; that list is deleted after 48 hours."],
        ["Locations you share", "Only the people in the conversation. To draw the map, each browser asks OpenStreetMap for it, so OpenStreetMap sees that place and the IP address of whoever looks at it."],
        ["GIFs", "Our server passes your search to GIPHY without your account or your IP address. The images load from GIPHY, which sees the IP address of whoever looks at them."],
        ["Support tickets and reports", "The person who answers them. A report carries what is reported and the reason; the text of a message goes only if you attach it."],
        ["Your settings", "Our server, so that your devices share them."],
        ["What you ask Ledger Chat Agent", "Anthropic, with your own key, straight from your browser. Our server receives neither the question nor the answer, unless you report one."],
      ],
    },
    { t: "h2", text: "Identity (ZKPassport)" },
    {
      t: "table",
      head: ["Data", "Who can read it"],
      strongFirst: true,
      rows: [
        ["Your document's number, photo and chip data", "Only you. They stay on your phone; the ZKPassport proof reveals only what Ledger Chat asks for."],
        ["Your given name, surname, date of birth and nationality", "Our server, in memory only, while it checks the proof. Only the given name and the initial of the surname are kept."],
        ["Two keyed fingerprints, of the document and of the person", "Our server. They are HMACs under a server secret, used only to refuse a second account; without that secret they cannot be linked back to a document or a name."],
        ["Your verified name with the gold tick", "Everyone you talk to, and our server, which shows it."],
        ["Your identity card (name, date of birth, nationality)", "Only you, encrypted on your device. When you add a device, it travels to that device sealed, with the account key."],
      ],
    },
    { t: "h2", text: "Private payments on Aztec" },
    {
      t: "table",
      head: ["Data", "Who can see it"],
      strongFirst: true,
      rows: [
        ["Amount and recipient", "Nobody outside the conversation."],
        ["That your account sent a transaction, and its fee", "Anyone, on Aztec Alpha. Your account pays its own fee in Fee Juice, so its transactions can be linked to each other."],
        ["Shield and unshield", "Anyone: the amount and the account."],
        ["The payment message in the chat", "Only the people in the conversation."],
      ],
    },
    { t: "h2", text: "On your device only" },
    {
      t: "ul",
      items: [
        "Your private wallet keys, in a store encrypted with a key derived from a signature by your account key.",
        "Your message history. The browser keeps it without encrypting it: the lock of your device protects it. You can export it as a file sealed with a passphrase from Settings, Data and backup.",
        "The record of your private payments: amounts, dates, the other accounts and the balance it starts from. This browser is the only place that has it, so signing out keeps it. It is not encrypted.",
        "Your passkey record. A copy is backed up on our server as ciphertext we cannot open.",
      ],
    },
    {
      t: "hint",
      tone: "info",
      title: "What is still open",
      text: "Posts in older communities readable by the server, the contact list on the server and the public fee payer on Aztec Alpha are known gaps. Each one has an item in the public plan.",
    },
  ],
};
