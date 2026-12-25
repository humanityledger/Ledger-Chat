import type { Block, DocPage } from "../types";
import { LEGAL_ENTITY, LEGAL_EMAIL_LINK, PROVIDER_LINE } from "@/lib/constants/legalEntity";

/**
 * Legal pages.
 *
 * Rules for this file, on top of CLAUDE.md:
 *   - The provider is named only through lib/constants/legalEntity.ts. No
 *     company exists yet, so nothing here may say "S.L." or "Foundation".
 *   - Every statement about data must match what the code does today. When a
 *     route, cookie or provider changes, the matching row here changes in the
 *     same commit.
 *   - These texts were drafted carefully but have not been reviewed by a
 *     lawyer. That review is tracked in the backlog (block N) and must happen
 *     before public launch.
 */

const REVIEWED = "2026-12-25";
const CONTACT = LEGAL_EMAIL_LINK;

/* -------------------------------------------------------------------------- */
/* Legal notice                                                               */
/* -------------------------------------------------------------------------- */

const identityRows: string[][] = [
  ["Provider", `${LEGAL_ENTITY.name}, a private individual. No company has been incorporated.`],
  ["Trading name", LEGAL_ENTITY.tradingName],
  ...(LEGAL_ENTITY.taxId ? [["Tax identification number (NIF)", LEGAL_ENTITY.taxId]] : []),
  ...(LEGAL_ENTITY.postalAddress ? [["Postal address", LEGAL_ENTITY.postalAddress]] : []),
  ["Country", LEGAL_ENTITY.country],
  ["Email", CONTACT],
  ["Website", `[ledgerchat.org](${LEGAL_ENTITY.website})`],
];

export const legalNotice: DocPage = {
  slug: "legal-notice",
  href: "/docs/legal-notice",
  label: "Legal notice",
  summary: "Who provides Ledger Chat, and how to reach them.",
  keywords: ["legal notice", "aviso legal", "imprint", "impressum", "provider", "owner", "lssi", "company", "nif", "who runs"],
  updated: REVIEWED,
  blocks: [
    {
      t: "p",
      text: "This notice identifies the provider of ledgerchat.org and of Ledger Chat, as required by Spanish Law 34/2002 on information society services and electronic commerce (LSSI-CE).",
    },
    { t: "h2", text: "Provider" },
    { t: "table", head: ["Item", "Details"], strongFirst: true, rows: identityRows },
    {
      t: "hint",
      tone: "info",
      title: "No company yet",
      text: `Ledger Chat is the trading name of a project run by ${LEGAL_ENTITY.name} as a private individual. It is not a company, a foundation or a financial institution. If a company is incorporated, this page will name it, with its registry details, before it takes over the service.`,
    },
    { t: "h2", text: "Not affiliated" },
    {
      t: "p",
      text: "Ledger Chat is not affiliated with Humanity Protocol, with Ledger SAS or its hardware wallets, with Aztec Labs or with XMTP. Those names belong to their owners and appear on our websites only to describe software we use or to avoid confusion.",
    },
    { t: "h2", text: "Other legal pages" },
    {
      t: "ul",
      items: [
        "[Terms of Service](/docs/terms): the agreement for using the service.",
        "[Privacy Policy](/docs/privacy): what personal data we process and your rights.",
        "[Cookie Policy](/docs/cookies): the cookies and browser storage we use.",
        "[Content and copyright](/docs/content-policy): how to report illegal content or an infringement, and the licence of our code.",
        "[Risk disclosure](/docs/disclaimer): what can go wrong when software touches blockchains.",
      ],
    },
  ],
};

/* -------------------------------------------------------------------------- */
/* Terms of Service                                                           */
/* -------------------------------------------------------------------------- */

export const terms: DocPage = {
  slug: "terms",
  href: "/docs/terms",
  label: "Terms of Service",
  summary: `The agreement between you and ${LEGAL_ENTITY.name}, who provides Ledger Chat.`,
  keywords: ["terms", "tos", "agreement", "legal", "conditions", "rules", "acceptable use", "liability", "age", "sanctions", "termination"],
  updated: REVIEWED,
  blocks: [
    {
      t: "p",
      text: `These terms apply to ledgerchat.org and to Ledger Chat, which together we call the service. The service is provided by **${PROVIDER_LINE}** ("we", "us"). The provider's details are in the [legal notice](/docs/legal-notice). By using the service you agree to these terms. If you do not agree, please do not use it.`,
    },
    { t: "h2", text: "1. What the service is" },
    {
      t: "p",
      text: "Ledger Chat is a messenger. Each account is opened with a passkey kept on that person's own devices. A person may verify once with ZKPassport to show the verified seal, and must do so before joining a payments beta or sending private payments. It offers direct messages, communities, voice and video calls, public payments that you sign in a wallet you connect, and an experimental private payments wallet on Aztec. The [documentation](/docs/overview) describes each feature, including the ones that are not finished. The Android app distributed on Google Play offers messages, calls and communities only: it has no wallet and no payments, so what these terms say about them applies to ledgerchat.org.",
    },
    {
      t: "p",
      text: "The service is free. We do not charge for accounts, messages or payments, and we do not add a fee to any transaction. Networks charge their own fees, which your wallet shows you before you approve.",
    },
    { t: "h2", text: "2. Who can use the service" },
    {
      t: "ul",
      items: [
        "You must be at least 16 years old and able to enter into this agreement under the law where you live.",
        "You must not be located in, or ordinarily resident in, a country or region subject to comprehensive sanctions by the European Union or the United Nations, and you must not be named on a sanctions list of either.",
        "If you use the service for an organisation, you confirm that you can bind it to these terms.",
        "You may hold only one account. If you verify, you must use a passport or identity document that is genuinely yours, and you must not try to verify a second account with another document. Opening several accounts to evade a block, a suspension or these terms is not allowed.",
      ],
    },
    { t: "h2", text: "3. Your account and your keys" },
    {
      t: "ul",
      items: [
        "Your account is opened with a passkey created on your own device. Verifying with ZKPassport is needed for the verified seal, to join a payments beta and to send private payments. Accounts created before 29 November 2026 with an Ethereum wallet continue to be opened with that wallet. You are responsible for keeping your passkey, your devices and, where relevant, your wallet secure.",
        "We never hold your passkey, your account key, your private keys or a recovery phrase, and we cannot recover them. If you lose every device and your passkey, you may permanently lose access to your account and to anything it controls. Because each person may hold only one account, we may be unable to open a new account for you.",
        "The keys of your private payments wallet are derived in your browser from a signature by your account key. We never receive them.",
        "You are responsible for every transaction you approve. We cannot cancel or reverse it.",
      ],
    },
    { t: "h2", text: "4. Early access" },
    {
      t: "p",
      text: "Ledger Chat is in early access. Features may change, be limited or be withdrawn, and the service may be unavailable at times. Our contracts have not been reviewed by an independent auditor. Known problems are listed on the [audits page](/docs/audits). Please read the [risk disclosure](/docs/disclaimer) before you use the service with anything of value.",
    },
    { t: "h2", text: "5. Private payments on Aztec Alpha" },
    {
      t: "p",
      text: "The private payments wallet (shield, unshield, send and receive) runs on **Aztec Alpha**, the initial phase of the Aztec mainnet, which Aztec describes as early software in which bugs, including critical ones, are expected. It is open only to members of a closed beta, in cUSDC, a dollar token issued by a third party (human.tech), with a cap on each payment. Each account pays its own network fees. Our contracts have not yet been reviewed by an independent auditor; a review began on 25 November 2026 and its report is not yet published. You may lose the amounts you use. Do not use more than you can afford to lose.",
    },
    { t: "h2", text: "6. Acceptable use" },
    { t: "p", text: "You agree not to use the service to:" },
    {
      t: "ul",
      items: [
        "break the law, or help anyone else do so, including laws on sanctions, money laundering, terrorist financing and fraud;",
        "harass, threaten, exploit or incite violence against anyone;",
        "share any sexual content involving minors, or any content that sexualises minors;",
        "share content that infringes someone else's intellectual property, privacy or image rights;",
        "send spam, malware or phishing, or impersonate another person or organisation, including us;",
        "interfere with the service, test its security outside our [disclosure guidelines](/docs/bug-bounty), or access data that is not yours.",
      ],
    },
    { t: "h2", text: "7. Content and moderation" },
    {
      t: "p",
      text: "You keep ownership of what you send and post. You give us the limited, non exclusive permission needed to store it, deliver it to the people you send it to, and show community content to the members of that community. This permission ends when the content is deleted, except for copies we must keep by law.",
    },
    {
      t: "p",
      text: "Anyone can report content they believe is illegal or breaks these terms, as explained in [Content and copyright](/docs/content-policy). We can remove community content and suspend access to the parts of the service we operate. When we do, we tell the person affected and give our reasons, unless the law prevents it. We cannot read, and therefore cannot moderate, direct messages that are encrypted end to end.",
    },
    { t: "h2", text: "8. Payments" },
    {
      t: "p",
      text: "Payments are sent from your own wallet directly on a public blockchain or on Aztec. We are not a party to them and we never hold funds for you. We are not a bank, a payment institution, an electronic money institution, a crypto asset service provider, an exchange or a broker, and we do not offer custody, exchange or transfer services for crypto assets on your behalf. Nothing in the service is financial, investment, legal or tax advice. You are responsible for any tax that applies to your transactions.",
    },
    { t: "h2", text: "9. Our software and our name" },
    {
      t: "p",
      text: "The source code of the service is published in our [GitHub repository](https://github.com/ledgerchatapp/Ledger-Chat) so that anyone can read what it does. It is **open source**, dual-licensed under the MIT License or the Apache License 2.0, at your option, as set out in the repository's `LICENSE` file. The licence does not cover the name Ledger Chat or our logos, which may not be used for another product (see the repository's `NOTICE` file). Software by others that we use keeps its own licence.",
    },
    { t: "h2", text: "10. Services we do not control" },
    {
      t: "p",
      text: "The service depends on wallets, blockchains, the XMTP network, the Aztec network and other providers listed in the [Privacy Policy](/docs/privacy). We are not responsible for how they work, for their availability, or for losses caused by them.",
    },
    { t: "h2", text: "11. Disclaimers and liability" },
    {
      t: "p",
      text: "The service is provided free of charge, as it is and as available. To the extent the law allows, we do not promise that it will be uninterrupted, error free or secure, and we are not liable for indirect or consequential losses, for lost profits, or for losses caused by networks, wallets or services we do not control.",
    },
    {
      t: "p",
      text: "Nothing in these terms limits or excludes liability for death or personal injury caused by negligence, for fraud or wilful misconduct, or any other liability that cannot be limited by law, and nothing affects the rights you have as a consumer under the law of the country where you live.",
    },
    { t: "h2", text: "12. Suspension and ending" },
    {
      t: "p",
      text: "You can stop using the service at any time and ask us to delete your account as explained in the [Privacy Policy](/docs/privacy). We may suspend or end your access if you seriously or repeatedly break these terms, if the law requires it, or if we stop providing the service. Where possible we will warn you first and give you time to save your data.",
    },
    { t: "h2", text: "13. Changes to these terms" },
    {
      t: "p",
      text: "We may update these terms, for example when the service changes or the law requires it. We will tell you about significant changes in the app or on this page at least fifteen days before they take effect, unless a change is needed sooner for legal or security reasons. If you keep using the service after that date, the new terms apply.",
    },
    { t: "h2", text: "14. Law and disputes" },
    {
      t: "p",
      text: "These terms are governed by the laws of Spain. If you are a consumer, you also keep the protection of the mandatory rules of the country where you live, and you can bring a claim in the courts of that country. We would rather solve a problem directly, so please write to us first.",
    },
    { t: "h2", text: "15. Contact" },
    { t: "p", text: `Questions about these terms can be sent to ${CONTACT}.` },
  ],
};

/* -------------------------------------------------------------------------- */
/* Privacy Policy                                                             */
/* -------------------------------------------------------------------------- */

export const privacy: DocPage = {
  slug: "privacy",
  href: "/docs/privacy",
  label: "Privacy Policy",
  summary: "What personal data we process, why, where it is stored, how long we keep it and how to exercise your rights.",
  keywords: ["privacy", "data", "gdpr", "rgpd", "lopdgdd", "retention", "personal data", "delete", "erasure", "access", "tracking", "controller", "transfers"],
  updated: REVIEWED,
  blocks: [
    {
      t: "p",
      text: `This policy explains how personal data is processed when you use ledgerchat.org and Ledger Chat. The controller of that data is **${LEGAL_ENTITY.name}**, who provides the service as a private individual under the name Ledger Chat. You can reach the controller at ${CONTACT}. Full details are in the [legal notice](/docs/legal-notice). The Android app distributed on Google Play has no wallet and no payments: what this policy says about them applies to ledgerchat.org.`,
    },
    {
      t: "hint",
      tone: "info",
      title: "The short version",
      text: "We cannot read direct messages delivered through XMTP, and we never receive your passkey, your account key or the keys of your private payments wallet. Verifying with ZKPassport is optional: if you do, we check a proof and keep two keyed fingerprints, never your document. We can read some other things, listed below, and we say exactly which. We do not sell data, we do not show advertising, and we do not use analytics or advertising trackers.",
    },
    { t: "h2", text: "1. Data we process" },
    {
      t: "table",
      head: ["Data", "Why", "Kept for"],
      strongFirst: true,
      rows: [
        ["Account address", "It is your account identifier.", "Until you ask us to delete your account."],
        ["If you verify: ZKPassport proof, including your given names, surname, date of birth and nationality", "To check that your document is genuine, that the face matched, and that you have no other account. Processed in server memory only. The face comparison happens on your phone; we never receive an image of your face.", "Discarded once the proof is checked."],
        ["If you verify: two keyed fingerprints (HMAC under a server secret) of your document and of you", "To refuse a second account for the same document or the same person. They cannot be linked to a document or a name without the server secret.", "Kept after you delete your account, so that the same person cannot open a second one."],
        ["If you verify: your verified name, your first given name and the initial of your surname", "Shown with the gold tick to people you talk to.", "Until you delete your account."],
        ["Wrapped account key backups (ciphertext that only your passkey opens)", "So that a device you added can open your account again.", "Until you remove the passkey or delete your account."],
        ["Session data", "To keep you signed in. Held in cookies described in the [Cookie Policy](/docs/cookies).", "Seven days, or thirty days for the email refresh token."],
        ["Display name and profile picture, if you set them", "So that people you talk to can recognise you.", "Until you change or remove them."],
        ["Username, if you choose one", "So that people can find you by it.", "Until you change it or delete your account."],
        ["Contacts and contact requests", "So that your contacts follow you to new devices.", "Until you remove them or delete your account."],
        ["People you blocked", "To refuse their contact requests and messages.", "Until you unblock them or delete your account."],
        ["Stories, and who opened them", "To show them to the people you share them with, and to show you who saw them. They are not end to end encrypted.", "24 hours; the list of who opened them, 48 hours."],
        ["Community memberships, roles, posts and channel messages", "To run communities.", "Until deleted by you or a moderator, or until the community is deleted."],
        ["Messages sent through the fallback path", "To deliver a message when XMTP delivery fails. These are readable by us and labelled in the chat.", "Up to seven days in our cache, and in our database until deleted."],
        ["Attachments (ciphertext)", "So the recipient can download them. They are encrypted on your device and we do not have the key.", "Until deleted."],
        ["Hash of your PIN", "To check the PIN you enter.", "Until you remove the PIN or delete your account."],
        ["When you were last online", "So that contacts can see when you are available. You can hide it from them in Settings.", "30 days."],
        ["Device linking codes and requests to add a device", "To link or add a device. Requests carry public keys and ciphertext only.", "Five minutes for a code from your phone, two minutes for an invite from your computer, fifteen minutes for a request to add a device."],
        ["Settings", "So that your devices share them.", "Until you delete your account."],
        ["Gifts", "To show who gave each gift and who has it.", "While somebody has the gift. If you delete your account, your address is removed from it."],
        ["Notification address of each device you subscribe", "So that your browser's push service can deliver notifications to it.", "Until you turn them off or delete your account."],
        ["Support tickets", "To answer you. They are not end to end encrypted.", "Until you delete your account. Tickets about abuse or a child at risk stay without your address."],
        ["Reports you send, with the text or details you add", "To review abuse and protect other people.", "They stay after you delete your account, without your address."],
        ["Suspensions", "So that a suspended person cannot come back with a new account.", "They stay after the account is deleted."],
        ["Technical reports when something fails", "To find and fix what breaks. They carry the kind of problem, the error text with identifiers removed and the browser family, not your account or your messages.", "Counts expire within 14 days. Our hosting provider keeps the logs for a limited period."],
        ["IP address and request details", "To keep the service secure and to limit abuse, for example by rate limiting.", "Rate limit counters expire within minutes. Our hosting provider keeps request logs for a limited period."],
      ],
    },
    {
      t: "p",
      text: "**What we do not receive.** The content of direct messages delivered through XMTP, which is encrypted on your device. Your passkey, your account key, or a wallet's private key or recovery phrase. The number, photograph or chip data of your identity document, and any image of your face. The keys of your private payments wallet, which are created in your browser. Your Aztec address, your private balances, your transactions and the content of your private notes: the private wallet runs in your browser and talks to the Aztec network directly, without our server. If you send a private payment from a conversation, the chat message that announces it is handled like any other message.",
    },
    { t: "h2", text: "2. Legal bases" },
    {
      t: "ul",
      items: [
        "**Contract** (article 6.1.b GDPR). Most processing is needed to provide the service you asked for.",
        "**Legitimate interests** (article 6.1.f). Security, abuse prevention and keeping the service working. You can object at any time.",
        "**Consent** (article 6.1.a). Optional features such as push notifications. You can withdraw consent in your settings at any time.",
        "**Legal obligation** (article 6.1.c). Where a law requires us to keep or disclose data.",
      ],
    },
    {
      t: "p",
      text: "We do not make decisions about you based solely on automated processing that have legal or similarly significant effects, and we do not build advertising profiles.",
    },
    { t: "h2", text: "3. Service providers" },
    {
      t: "p",
      text: "We use a small number of providers to run the service. They process data only on our instructions or, for open networks, as part of the network's normal operation.",
    },
    {
      t: "table",
      head: ["Provider", "Purpose"],
      strongFirst: true,
      rows: [
        ["Hosting, database and cache providers", "Running our servers, our PostgreSQL database and our Redis cache."],
        ["XMTP network", "Delivering encrypted direct messages."],
        ["ZKPassport (Obsidion, part of Aztec Labs)", "The app on your phone that reads your document and makes the proof. Our server checks the proof itself; when its own verifier cannot decide, it sends the proof to ZKPassport's verifier service."],
        ["Resend", "Delivering applications to the private payments beta to our inbox, if you send one."],
        ["Cloudflare", "Storage of encrypted attachments, and call relays."],
        ["Reown", "Connecting wallets through WalletConnect, for older accounts and public payments."],
        ["PeerJS, Google and Cloudflare", "Setting up and relaying voice and video calls. Call content is encrypted between browsers."],
        ["Your browser's push service (for example, Google or Apple)", "Delivering notifications, if you turn them on."],
        ["GIPHY", "GIF search. Our server passes your words without your account; the images load from GIPHY, which sees your IP address."],
        ["OpenStreetMap", "Drawing the map when a location is shown in a chat. It sees that place and your IP address."],
        ["Anthropic", "Answering you in Ledger Chat Agent, if you use it, with your own key and straight from your browser. We receive neither the question nor the answer, unless you report one."],
        ["Blockchain RPC providers", "Reading balances and broadcasting the transactions you approve."],
        ["Aztec network nodes", "Receiving the private payment transactions your browser has already proven. They see that a transaction exists, not its amount or its parties."],
      ],
    },
    {
      t: "p",
      text: "Some providers are outside the European Economic Area. Where that is the case, transfers rely on an adequacy decision of the European Commission or on its standard contractual clauses.",
    },
    { t: "h2", text: "4. Public blockchains" },
    {
      t: "p",
      text: "Payments you send on Ethereum and similar networks are public and permanent. Neither we nor anyone else can delete them. Moving funds into or out of a private Aztec balance is also public. Think carefully before linking a wallet address to your real name.",
    },
    { t: "h2", text: "5. Requests from authorities" },
    {
      t: "p",
      text: "We disclose personal data to public authorities only when Spanish or European law requires it, in response to a request that is valid in form and scope. We can only hand over what we hold, as listed in section 1. We cannot hand over the content of direct messages delivered through XMTP or private payment details, because we do not have them.",
    },
    { t: "h2", text: "6. Security" },
    {
      t: "p",
      text: "Connections are encrypted with TLS. Sessions are held in cookies that scripts cannot read, PINs are stored as Argon2id hashes, and access to production systems is limited to the provider. The measures in place, and the weaknesses we know about, are described openly in the [security model](/docs/security-model) and on the [audits page](/docs/audits). If a breach puts your rights at risk, we will tell the supervisory authority and, where required, you.",
    },
    { t: "h2", text: "7. Your rights" },
    {
      t: "p",
      text: `Under the GDPR and Spanish Organic Law 3/2018 you can ask for access to your data, to correct it, to delete it, to receive it in a portable format, to restrict its processing and to object to processing based on legitimate interests. Write to ${CONTACT} from Ledger Chat, or include your account address and a message signed by your account, so that we can confirm the request is yours. We answer within one month.`,
    },
    {
      t: "p",
      text: `You also have the right to complain to a data protection authority. In Spain this is the [${LEGAL_ENTITY.supervisoryAuthority.name}](${LEGAL_ENTITY.supervisoryAuthority.url}).`,
    },
    { t: "h2", text: "8. Deleting your account" },
    {
      t: "p",
      text: "When you ask us to delete your account, we delete your profile, contacts, PIN hash and the fallback messages we hold for you. Posts you made in communities are deleted or anonymised. We keep, without your address, the reports you filed and the tickets about abuse or a child at risk. We keep the two keyed fingerprints of your document, if you verified, and any suspension. We cannot delete what lives outside our systems: messages on the XMTP network, history stored on your own devices, and transactions on public blockchains.",
    },
    { t: "h2", text: "9. Children" },
    {
      t: "p",
      text: "The service is not intended for anyone under 16. If you believe a child has given us personal data, contact us and we will delete it.",
    },
    { t: "h2", text: "10. Changes" },
    {
      t: "p",
      text: "When this policy changes, we update the date on this page. If the change is significant, we also tell you in the app before it takes effect.",
    },
  ],
};

/* -------------------------------------------------------------------------- */
/* Cookie Policy                                                              */
/* -------------------------------------------------------------------------- */

export const cookies: DocPage = {
  slug: "cookies",
  href: "/docs/cookies",
  label: "Cookie Policy",
  summary: "Every cookie and kind of browser storage Ledger Chat uses, and what each one is for.",
  keywords: ["cookies", "storage", "local storage", "indexeddb", "session", "tracking", "consent", "banner"],
  updated: REVIEWED,
  blocks: [
    {
      t: "p",
      text: "We only use cookies and browser storage that the service needs in order to work, such as keeping you signed in. These are exempt from consent under article 22.2 of the Spanish LSSI-CE and the ePrivacy Directive. We do not use advertising or analytics cookies, so there is nothing to accept or reject.",
    },
    { t: "h2", text: "Cookies" },
    {
      t: "table",
      head: ["Name", "Purpose", "Duration"],
      strongFirst: true,
      rows: [
        ["`hl_session`", "Keeps you signed in. Scripts on the page cannot read it.", "Seven days"],
        ["`hl_refresh`", "Renews your session when you signed in with email. Scripts cannot read it.", "Thirty days"],
        ["`human_session`, `ledger_session`", "The same session under older names, kept while older parts of the app are updated. Scripts cannot read them.", "Seven days"],
        ["`siwe-nonce`", "Holds the one time value used while you sign in with your wallet.", "Ten minutes"],
        ["`qr_init_session`", "Identifies a device that is being linked by QR code.", "Up to five minutes"],
        ["`hl_ph_nonce`", "Ties a ZKPassport request to the browser that asked for it. Scripts cannot read it.", "Ten minutes"],
        ["`hl_person_pass`", "Signed note that this account passed ZKPassport. Scripts cannot read it.", "Twelve hours"],
        ["`hl_devkey`", "Identifies a device waiting for another device to approve it. Scripts cannot read it.", "Fifteen minutes"],
        ["`hl_beta_pass`", "Signed note that the account is a member of the private payments beta. Scripts cannot read it.", "Twelve hours"],
        ["`hl_locale`", "Remembers the language you chose.", "Until you change it"],
      ],
    },
    { t: "h2", text: "Browser storage" },
    {
      t: "table",
      head: ["What", "Purpose"],
      strongFirst: true,
      rows: [
        ["Message keys and history", "Created by XMTP in your browser so that you can read your conversations. Never sent to us."],
        ["Private payments wallet", "The Aztec account, notes and transaction history created by the wallet in your browser. Never sent to us."],
        ["Identity card", "The name, date of birth and nationality from your ZKPassport proof, encrypted under a key the browser cannot export. Never sent to us."],
        ["Settings", "Your preferences, such as notification and privacy settings."],
        ["Wallet connection", "Remembers which wallet you connected, so you are not asked every time."],
      ],
    },
    {
      t: "p",
      text: "You can delete all of this from your browser settings. Deleting browser storage signs you out and removes the conversation history, your identity card and the private payments wallet data kept on that device. Your private balance is not lost: it is recovered on any device that opens the same account (with your passkey, or for older accounts with your wallet), because the wallet's keys are derived from your account key.",
    },
  ],
};

/* -------------------------------------------------------------------------- */
/* Content and copyright                                                      */
/* -------------------------------------------------------------------------- */

export const contentPolicy: DocPage = {
  slug: "content-policy",
  href: "/docs/content-policy",
  label: "Content and copyright",
  summary: "How to report illegal content or an infringement of your rights, and the licence that covers our own code.",
  keywords: ["report", "illegal content", "dsa", "digital services act", "copyright", "dmca", "takedown", "infringement", "licence", "license", "trademark", "notice and action"],
  updated: REVIEWED,
  blocks: [
    {
      t: "p",
      text: "This page explains how to tell us about content on the service that you believe is illegal or infringes your rights, what we do with your report, and how our own software is licensed.",
    },
    { t: "h2", text: "What we can and cannot act on" },
    {
      t: "table",
      head: ["Content", "Can we act on it?"],
      strongFirst: true,
      rows: [
        ["Community posts, channel messages and community names", "Yes. They are stored on our server."],
        ["Profiles: names and pictures", "Yes."],
        ["Attachments", "Yes, if you give us the link."],
        ["Messages sent through the fallback path", "Yes, if a participant reports them."],
        ["Direct messages delivered through XMTP", "No. They are encrypted end to end and we cannot read them. We can suspend the account that sent them from the parts of the service we operate."],
        ["Transactions on a blockchain", "No. Nobody can remove them."],
      ],
    },
    { t: "h2", text: "Reporting illegal content" },
    {
      t: "p",
      text: `Write to ${CONTACT}. Inside a community you can also report a post to its moderators from the app. Our email address is also our single point of contact under articles 11 and 12 of the EU Digital Services Act, for users and for authorities. We answer in English or Spanish. Please include:`,
    },
    {
      t: "ol",
      items: [
        "the exact location of the content, such as a link to the post or the community name and the date;",
        "why you believe it is illegal, with the law concerned if you know it;",
        "your name and email address, unless you are reporting child sexual abuse material, which you can report anonymously;",
        "a statement that you believe in good faith that the report is accurate and complete.",
      ],
    },
    {
      t: "p",
      text: "We acknowledge every report, review it without undue delay and tell you what we decided. If we remove content or restrict an account, we tell the person affected and give our reasons. Either of you can ask us to review the decision by replying to our message. Reports of child sexual abuse material are passed to the competent authorities.",
    },
    { t: "h2", text: "Copyright and trademark claims" },
    {
      t: "p",
      text: `If you believe content on the service infringes your copyright or your trademark, send the details above to ${CONTACT}, together with a description of your work or mark and a statement that you are its owner or are authorised to act for the owner. We handle these claims under the same process.`,
    },
    { t: "h2", text: "Our own software and names" },
    {
      t: "p",
      text: `The Ledger Chat source code is published on [GitHub](https://github.com/ledgerchatapp/Ledger-Chat) so that anyone can check what it does. It is **open source**. Copyright belongs to ${LEGAL_ENTITY.name} and the Ledger Chat contributors, and the code is dual-licensed under the MIT License or the Apache License 2.0, at your option, as set out in the repository's \`LICENSE\` file. The licence does not cover the name Ledger Chat or our logos, which may not be used for another product (see the repository's \`NOTICE\` file). Libraries written by others keep their own licences.`,
    },
    {
      t: "p",
      text: `If you find a copy of Ledger Chat presented as ours, or one that asks people for their recovery phrase, a pairing code or to approve a passkey prompt, please tell us at ${CONTACT}. It is not us, and it may be trying to steal from the people who use it.`,
    },
  ],
};

/* -------------------------------------------------------------------------- */
/* Risk disclosure                                                            */
/* -------------------------------------------------------------------------- */

const riskBlocks: Block[] = [
  { t: "p", text: "Please read this before you use Ledger Chat to send or hold anything of value." },
  { t: "h2", text: "Early access software" },
  {
    t: "p",
    text: "Ledger Chat is in early access. It has bugs we know about, listed on the [audits page](/docs/audits), and certainly some we do not. Our contracts have not been reviewed by an independent auditor.",
  },
  { t: "h2", text: "Blockchain transactions are final" },
  {
    t: "p",
    text: "A payment you approve cannot be reversed by us or by anyone else. If you send funds to the wrong address, they are almost certainly lost.",
  },
  { t: "h2", text: "Private payments run on Aztec Alpha" },
  {
    t: "p",
    text: "The private payments wallet uses **Aztec Alpha**, the Aztec mainnet in its initial phase, now on version 6 (Tierra). Aztec itself describes Alpha as early software where bugs, including critical ones, are expected. Payments are in cUSDC, a token issued by a third party, for members of a closed beta, with a cap on each payment. Our contracts have not yet been reviewed by an independent auditor; a review began on 25 November 2026.",
  },
  { t: "h2", text: "Networks we do not control" },
  {
    t: "p",
    text: "Payments depend on Ethereum and on Aztec, and messages depend on XMTP. Any of them can be slow, unavailable or affected by vulnerabilities of their own. In August 2026 Aztec's contributors reported a critical vulnerability in the proving system of Alpha V5, fixed in version 6. Aztec's contracts cannot be paused by anyone, including us.",
  },
  { t: "h2", text: "Your keys" },
  {
    t: "p",
    text: "If you lose every device and your passkey, or if someone else gains control of your passkey or of an unlocked device, you can lose your account and your funds. Anyone who controls your account can also open your private payments wallet, because its keys are derived from your account key. We cannot help recover either. For accounts created with a wallet, the same applies to the wallet's recovery phrase.",
  },
  { t: "h2", text: "No advice, no financial services" },
  {
    t: "p",
    text: "Nothing on our websites or in Ledger Chat is financial, investment, legal or tax advice. We do not hold, exchange or transfer crypto assets for anyone. Digital assets can lose value quickly.",
  },
  { t: "hint", tone: "warning", text: "Only use amounts you can afford to lose." },
];

export const disclaimer: DocPage = {
  slug: "disclaimer",
  href: "/docs/disclaimer",
  label: "Risk disclosure",
  summary: "The risks of using early access software that interacts with blockchains, in plain words.",
  keywords: ["risk", "disclaimer", "warning", "loss", "funds", "liability", "alpha", "beta", "experimental", "alpha", "mainnet", "cusdc"],
  updated: REVIEWED,
  blocks: riskBlocks,
};
