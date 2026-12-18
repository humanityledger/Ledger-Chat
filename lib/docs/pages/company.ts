import type { DocPage } from "../types";
import { chatWithoutDocument } from "../../access/chat-without-document";

/** Chat first, document later (docs/design/CHAT_WITHOUT_DOCUMENT.md): the texts follow the build switch. */
const OPEN = chatWithoutDocument();

export const about: DocPage = {
  slug: "about",
  href: "/docs/about",
  label: "About",
  title: "About Humanity Ledger",
  summary: "Who we are, what we are building and how we work.",
  keywords: ["about", "company", "team", "protocol", "mission", "humanity ledger", "ledger chat"],
  updated: "2026-11-29",
  blocks: [
    {
      t: "p",
      text: OPEN
        ? "Humanity Ledger builds communication tools that people can use without handing over a phone number, and without trusting a company to keep their conversations private. Our first application is **Ledger Chat**: a messenger where every account is opened with a passkey on the person's own device, a ZKPassport proof adds the verified seal and is needed to send private payments, direct messages are encrypted on that device, and private payments run on Aztec."
        : "Humanity Ledger builds communication tools that people can use without handing over a phone number, and without trusting a company to keep their conversations private. Our first application is **Ledger Chat**: a messenger where every account belongs to one person verified with ZKPassport and is opened with a passkey on their own device, direct messages are encrypted on that device, and private payments run on Aztec.",
    },
    {
      t: "p",
      text: "Humanity Ledger is an independent decentralized communication and identity protocol. It is not yet incorporated as a company; the [legal notice](/docs/legal-notice) gives the details. It is not affiliated with Humanity Protocol or with Ledger SAS.",
    },
    { t: "h2", text: "What we build" },
    {
      t: "table",
      head: ["Part", "What it is", "Status"],
      strongFirst: true,
      rows: [
        ["Ledger Chat", "Direct messages encrypted with MLS through XMTP, communities, voice and video calls, and public payments from a wallet you connect.", "Early access, in the browser."],
        ["Private payments wallet", "Private balances on Aztec: shield, send, receive by QR code and unshield, with proofs made on your device.", "Aztec Alpha, which settles on Ethereum mainnet, with a cap per payment. No external audit yet."],
        ["Documentation", "How every part works, what it can see, and which security findings are still open.", "[Read it](/docs/overview)."],
      ],
    },
    { t: "h2", text: "Why we exist" },
    {
      t: "p",
      text: OPEN
        ? "Most messengers tie your identity to a phone number and are paid for, one way or another, by what they learn about you. We start from two other things: a passkey that only your own devices can use, and, when you want the verified seal or to send money, a zero knowledge proof, made from your passport or identity card on your phone, that you are one real person with one verified account. The proof reveals only what is needed to refuse a second verified account, nobody can take the passkey from you, and the account it opens can sign, pay and prove things without a middleman. We are building the messenger that starts from there."
        : "Most messengers tie your identity to a phone number and are paid for, one way or another, by what they learn about you. We start from two other things: a passkey that only your own devices can use, and a zero knowledge proof, made from your passport or identity card on your phone, that you are one real person with one account. The proof reveals only what is needed to refuse a second account, nobody can take the passkey from you, and the account it opens can sign, pay and prove things without a middleman. We are building the messenger that starts from there.",
    },
    { t: "h2", text: "How we work" },
    {
      t: "defs",
      items: [
        { term: "We say what is true today", text: "If a feature is not finished, or not encrypted, the app and the documentation say so. We would rather lose a comparison than win it with a claim we cannot back." },
        { term: "We publish our findings", text: "Security problems we find are listed on the [audits page](/docs/audits), including the ones that are still open." },
        { term: "You hold the keys", text: "We never take custody of funds or of keys that can move them." },
        { term: "No advertising", text: "We do not sell data and we do not show ads." },
        { term: "Open source", text: "The code is published on [GitHub](https://github.com/humanityledger/Humanity-Ledger) under MIT OR Apache-2.0, at your option, so anyone can check what it does, reuse it and build on it. The names Humanity Ledger and Ledger Chat and their logos are not part of that licence. See [Content and copyright](/docs/content-policy)." },
      ],
    },
    { t: "h2", text: "Leadership" },
    {
      t: "person",
      name: "Stefan Antonio Cirisanu",
      role: "Founder and chief executive",
      links: [{ label: "LinkedIn", href: "https://www.linkedin.com/in/stefan-antonio-cirisanu-40116140b/" }],
    },
    { t: "h2", text: "Find us" },
    {
      t: "cards",
      items: [
        { title: "LinkedIn", text: "Company news and hiring.", href: "https://es.linkedin.com/company/humanity-ledger", icon: "linkedin", external: true },
        { title: "GitHub", text: "Source code, issues and releases.", href: "https://github.com/humanityledger/Humanity-Ledger", icon: "github", external: true },
        { title: "Contact", text: "Questions, press and partnerships.", href: "/docs/contact", icon: "mail" },
        { title: "Blog", text: "How the product works and why.", href: "/docs/blog", icon: "book" },
      ],
    },
  ],
};

export const contact: DocPage = {
  slug: "contact",
  href: "/docs/contact",
  label: "Contact",
  title: "Contact us",
  summary: "The right place for each kind of question, so it reaches the right person.",
  keywords: ["contact", "email", "support", "help", "press", "partnership", "reach", "talk"],
  updated: "2026-12-15",
  blocks: [
    {
      t: "cards",
      items: [
        { title: "Help with Ledger Chat", text: "Using the app, your account or a device. help@ledgerchat.org", href: "mailto:help@ledgerchat.org", icon: "mail", external: true },
        { title: "General questions", text: "Account help, partnerships and press. humanityledger@icloud.com", href: "mailto:humanityledger@icloud.com", icon: "mail", external: true },
        { title: "Report a bug", text: "Something is not working as it should. Open an issue on GitHub.", href: "https://github.com/humanityledger/Humanity-Ledger/issues", icon: "bug", external: true },
        { title: "Report a vulnerability", text: "A security problem. Please report it privately.", href: "/docs/bug-bounty", icon: "shield" },
        { title: "Privacy requests", text: "Access, correction or deletion of your data.", href: "/docs/privacy", icon: "file" },
      ],
    },
    { t: "h2", text: "Before you write" },
    {
      t: "ul",
      items: [
        "We will never ask for a pairing code, a passkey prompt, a recovery phrase, a private key or your PIN. Do not include them in any message.",
        "For account questions, write to us from Ledger Chat or include your account address. Never send a screenshot of your identity document or of a wallet's secret words.",
        "Many answers are already in the [documentation](/docs/overview). Try the search at the top of this page.",
      ],
    },
  ],
};

export const status: DocPage = {
  slug: "status",
  href: "/docs/status",
  label: "Status",
  title: "Service status",
  summary: "A live check of our servers, run from your browser when you open this page.",
  keywords: ["status", "uptime", "down", "outage", "incident", "health", "working", "operational"],
  updated: "2026-11-25",
  blocks: [
    { t: "h2", text: "About this page" },
    {
      t: "ul",
      items: [
        "The check above calls our health endpoint directly from your browser. It reflects what you can reach right now, not an average.",
        "For the closed alpha, [ledgerchat.org/status](/status) shows what was measured in the last 24 hours: private payments by outcome, message delivery reports, the age of the newest Aztec block and any open alert. It shows measurements only, never an uptime percentage or a target.",
        "Services run by others, such as XMTP and the blockchains, are not monitored on this page.",
      ],
    },
    {
      t: "p",
      text: "If something is broken and it is not shown here, please [open an issue](https://github.com/humanityledger/Humanity-Ledger/issues).",
    },
  ],
};

export interface BlogPost {
  slug: string;
  title: string;
  date: string;
  summary: string;
  page: DocPage;
}

const onePersonPost: DocPage = {
  slug: "one-person-one-account",
  href: "/docs/one-person-one-account",
  label: "One person, one account",
  summary: "Why every Ledger Chat account now starts with a passport chip and a passkey, and what we keep from them.",
  keywords: ["blog", "zkpassport", "passkey", "identity", "one person one account", "bots", "verification"],
  updated: "2026-11-29",
  blocks: [
    {
      t: "p",
      text: "Since 28 November 2026 every Ledger Chat account belongs to one verified person. Since 29 November an account no longer starts from a wallet either: it opens with a passkey on your own device. This post explains both decisions and what they cost.",
    },
    { t: "h2", text: "Why one person, one account" },
    {
      t: "p",
      text: "A messenger in which anyone can create a thousand accounts invites spam, impersonation and fake crowds. The usual defences, a phone number or a company that knows who you are, are the ones we set out to avoid. A zero knowledge proof offers a third way: you show that you hold a genuine document and that your face matches it, and we learn only what we need to refuse a second account.",
    },
    { t: "h2", text: "What we keep" },
    {
      t: "p",
      text: "Two keyed fingerprints, one of the document and one of the person, which let our server refuse a second account and cannot be tested against guesses without a secret that only the server holds. And the name others see: your first given name and the initial of your surname, with a gold tick. We never keep the document number, the photograph, your full surname, your date of birth or your nationality. Your own device keeps your identity card, encrypted.",
    },
    { t: "h2", text: "Why a passkey instead of a wallet" },
    {
      t: "p",
      text: "A wallet asks people to guard a recovery phrase and to read signatures they do not always understand. A passkey is already on most phones and computers, opens with Face ID, a fingerprint or Windows Hello, and is backed up by the passkey manager people already use. Ledger Chat derives the account key from the passkey on your device, so the key never leaves it and our servers never hold it. Accounts created with a wallet keep working as before.",
    },
    { t: "h2", text: "What it costs you" },
    {
      t: "p",
      text: "Two things, stated plainly. You need a passport or identity card with a chip, and a phone that can read it. And if you lose every device and the passkey, nobody can open the account again, us included; because each person can hold only one account, a new one is refused as well. Keep your passkey in a manager that backs it up, and keep a second device linked. A way to recover in that case is on our list of [open findings](/docs/audits).",
    },
    {
      t: "p",
      text: "How it works in detail is in [Accounts and sign in](/docs/identity) and in section 2 of the [whitepaper](/docs/whitepaper).",
    },
  ],
};

const walletPost: DocPage = {
  slug: "why-your-wallet-is-your-account",
  href: "/docs/why-your-wallet-is-your-account",
  label: "Why your wallet is your account",
  summary: "Phone numbers were never meant to be identities. Wallets were.",
  keywords: ["blog", "wallet", "identity", "phone number", "account"],
  updated: "2026-11-29",
  blocks: [
    {
      t: "hint",
      tone: "info",
      text: "Update, 29 November 2026: new accounts no longer start from a wallet. They open with a passkey after a ZKPassport proof, and wallet accounts keep working. See [One person, one account](/docs/one-person-one-account).",
    },
    {
      t: "p",
      text: "Almost every messenger you use asks for a phone number. It is convenient: everyone has one, and it doubles as a way to find your friends. But a phone number was never designed to be an identity, and it shows.",
    },
    { t: "h2", text: "The trouble with phone numbers" },
    {
      t: "ul",
      items: [
        "Your carrier controls it. A convincing call to the right support desk can move it to someone else's SIM card.",
        "It is not private. A phone number links to your name, your address and every other service that has it.",
        "It changes. Move country or switch plans, and your identity goes with the old number.",
      ],
    },
    { t: "h2", text: "What a wallet does differently" },
    {
      t: "p",
      text: "A wallet is a key pair that you generate and keep. Nobody issues it to you, so nobody can take it back. It can prove that a message came from you by signing it, which is exactly what signing in to Ledger Chat does. And it can pay, which turns a conversation into a place where things get settled.",
    },
    { t: "h2", text: "What it costs you" },
    {
      t: "p",
      text: "There is a real trade off. If you lose your recovery phrase, nobody can reset it for you, including us. We think that is worth it, but we would rather you choose it knowing, so we say it plainly on the [sign in page](/connect) and in the [documentation](/docs/identity).",
    },
  ],
};

const encryptionPost: DocPage = {
  slug: "what-encryption-covers-today",
  href: "/docs/what-encryption-covers-today",
  label: "What encryption covers in Ledger Chat today",
  summary: "An honest map of what is encrypted end to end, what is not yet, and how the app tells you.",
  keywords: ["blog", "encryption", "e2ee", "fallback", "communities", "attachments", "honesty"],
  updated: "2026-11-25",
  blocks: [
    {
      t: "p",
      text: "Messaging apps tend to say they are encrypted and leave it there. The truth is usually more detailed, and the details are what matter when you decide what to send. Here is ours.",
    },
    {
      t: "hint",
      tone: "info",
      text: "First published on 21 October 2026, updated on 25 November 2026: attachments are now encrypted, and new communities live in encrypted groups.",
    },
    { t: "h2", text: "Encrypted end to end" },
    {
      t: "ul",
      items: [
        "**Direct messages delivered through XMTP.** They are encrypted on your device with MLS, an IETF standard, and only the devices in the conversation can read them. Our servers never see them in readable form.",
        "**Attachments.** Photos, videos, files and voice notes are encrypted in your browser before upload. Our storage holds only data it cannot read.",
        "**Communities created from 24 November 2026.** Their posts live in an XMTP MLS group, like a direct message.",
      ],
    },
    { t: "h2", text: "Not encrypted end to end yet" },
    {
      t: "ul",
      items: [
        "**Fallback messages.** When XMTP cannot deliver a message, the app can send it through our server instead. Those messages carry a label in the conversation.",
        "**Communities created before 24 November 2026.** Their posts and channel messages are stored on our server.",
      ],
    },
    { t: "h2", text: "Why say this out loud" },
    {
      t: "p",
      text: "Because you can only make a good decision about what to send if you know where it goes. A label on the message is more useful than a promise on a landing page. Each of these gaps is listed on our [audits page](/docs/audits), and each will be removed from this list when it is closed.",
    },
  ],
};

export const BLOG_POSTS: BlogPost[] = [
  { slug: onePersonPost.slug, title: onePersonPost.label, date: "2026-11-29", summary: onePersonPost.summary, page: onePersonPost },
  { slug: encryptionPost.slug, title: encryptionPost.label, date: "2026-10-21", summary: encryptionPost.summary, page: encryptionPost },
  { slug: walletPost.slug, title: walletPost.label, date: "2026-10-21", summary: walletPost.summary, page: walletPost },
];

export const blog: DocPage = {
  slug: "blog",
  href: "/docs/blog",
  label: "Blog",
  summary: "How Ledger Chat works, why we made the choices we made, and what changed.",
  keywords: ["blog", "news", "articles", "posts", "updates"],
  updated: "2026-11-29",
  blocks: [
    {
      t: "cards",
      items: BLOG_POSTS.map((p) => ({ title: p.title, text: p.summary, href: p.page.href, icon: "file" as const })),
    },
  ],
};
