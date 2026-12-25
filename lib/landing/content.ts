/**
 * Everything the landing says, in one typed file (docs: the landing brief of 18/11/2026).
 *
 * Copy, figures with a source, and links live here; the scenes in components/landing/immersive
 * only lay them out. Rules this file keeps:
 *  - every figure comes from deployments/*.json, the build, or GET /api/stats/live, never by hand;
 *  - no word that suggests an external audit, E2E posts for communities made before 24 November 2026
 *    (or for any community while COMMUNITY_MLS_NEW=off), or a deployed Ethereum portal;
 *  - the state of the protocol (Alpha, portal "next") is derived from the record and the build.
 */
import { chatWithoutDocument } from '../access/chat-without-document';
import mainnet from '../../deployments/aztec-mainnet.json';
import testnet from '../../deployments/aztec-testnet.json';
import { AZTEC_WORDMARK } from '@/lib/brand/aztec';
import { EXTERNAL_LINKS } from '@/lib/constants/links';
import { legacyReadOnlyOn } from '@/lib/communities/legacy';

/** New communities are MLS groups unless the operator set COMMUNITY_MLS_NEW=off (lib/communities/legacy.ts). */
const NEW_COMMUNITIES_MLS = legacyReadOnlyOn();

const REPO = EXTERNAL_LINKS.github.repo;
const blob = (path: string) => `${REPO}/blob/main/${path}`;
const tree = (path: string) => `${REPO}/tree/main/${path}`;

/** The first private payment sent from Ledger Chat on Aztec Alpha (moved from LaunchSections.tsx). */
export const FIRST_PAYMENT = {
  date: '14 November 2026',
  block: 29012,
  tx: '0x1eb2bb76ae52d876e0ef8e107bf9de5b83ce9cb42850a1a1a938cae3c24040a5',
  amount: '0.10 of a test token, since retired',
  token: '0x1f49571a48699da4e70e1b7dbc5afcea5bb712f7b2cfaf432353e694851e24e5',
  tokenBlock: 28992,
  tokenDecimals: 6,
  preflightRun: '43583640304',
  preflightUrl: 'https://github.com/humanityledger/Ledger-Chat/actions/runs/43583640304',
} as const;

/** A point on the record line. Only entries with a real hash are added. */
export interface Milestone {
  date: string;
  block: number;
  hash: string;
  label: string;
}
export const MILESTONES: Milestone[] = [
  { date: FIRST_PAYMENT.date, block: FIRST_PAYMENT.tokenBlock, hash: FIRST_PAYMENT.token, label: 'Test token deployed on Aztec Alpha (since retired)' },
  { date: FIRST_PAYMENT.date, block: FIRST_PAYMENT.block, hash: FIRST_PAYMENT.tx, label: 'First private payment from Ledger Chat' },
];

/* ── Protocol state, from the record and the build ───────────────────── */

/** HLPortal is "next" until its address is configured for the build. */
export const PORTAL_DEPLOYED = Boolean(process.env.NEXT_PUBLIC_HL_PORTAL);
/** The record never claims an audit; the landing reads it rather than assume. */
export const HAS_EXTERNAL_AUDIT = !!(mainnet as { audit?: unknown }).audit;

type Rec = { name?: string; contract?: string; classId?: string };
const classes: string[] = ((mainnet as { closedAlpha?: { classes?: string[] } }).closedAlpha?.classes ?? []).slice();
/** The wave-1 classes (deployments/aztec-mainnet.json → closedAlpha.classes), named from the test-network record. */
export const WAVE1_CLASSES = classes.map((id) => {
  const rec = ((testnet as { contracts?: Rec[] }).contracts ?? []).find((c) => c.classId === id);
  return { id, name: (rec?.name ?? rec?.contract ?? 'Contract').replace(/\s*\(.*\)$/, '') };
});

/* ── Copy ─────────────────────────────────────────────────────────────── */

export const ONE_LINE = 'A messenger where your wallet is your account, with private payments on Aztec Network.';
export const EYEBROW = 'Private messaging and payments on Aztec Network';

export const NAV = [
  { id: 'messages', label: 'Messages' },
  { id: 'payments', label: 'Payments' },
  { id: 'network', label: 'Network' },
  { id: 'live', label: 'Live' },
  { id: 'how', label: 'How it works' },
  { id: 'devices', label: 'Devices' },
] as const;

/**
 * The anatomy every scene and chapter shares: an index, an eyebrow, a title with one emphasis,
 * a lead of one or two lines, the visual, and one line of proof that links to the code, the
 * record or the documentation.
 */
export const EYEBROWS = {
  hero: 'Ledger Chat',
  hi: 'Messages',
  enc: 'Encryption',
  name: 'Usernames',
  pay: 'Payments',
  record: 'On chain',
  eth: 'Settlement',
  calls: 'Calls',
  live: 'Live',
  features: 'Today',
  how: 'How it works',
  protects: 'Security',
  open: 'In the open',
  faq: 'Questions',
  devices: 'Every screen',
} as const;

export const HERO = { title: ['Your wallet is ', 'your account', '.'], line: 'Messages, calls and private payments. One app.' };
export const SAY_HI = { typed: 'Hi how are you', title: ['Say hi. ', 'To anyone', ' with a wallet.'] };
export const ENCRYPTION = {
  layers: ['Ledger Chat', 'XMTP with MLS', 'Network'],
  title: ['Read by the ', 'two of you', '.'],
  line: NEW_COMMUNITIES_MLS
    ? 'Direct messages are end-to-end encrypted with MLS, through XMTP, and so are the posts of private communities created since 24 November 2026. Posts in public and older communities are stored on our server, and we say so.'
    : 'Direct messages are end-to-end encrypted with MLS, through XMTP. Community posts are stored on our server, and we say so.',
};
export const NAME = {
  handle: 'yourname',
  title: ['One name. ', 'Yours', '.'],
  line: 'Each @username exists once. Your code opens a chat without showing your wallet address.',
};
export const PAYMENTS = {
  title: ['Private payments on ', 'Aztec Network', '.'],
  line: 'Amounts and recipients stay private; the account that pays the fee is public. Private payments use cUSDC in a closed beta, with a cap on every payment.',
  small: HAS_EXTERNAL_AUDIT
    ? 'Aztec Alpha is an early network.'
    : 'Aztec Alpha is an early network. Our contracts have had an internal security review, not an external audit.',
};
export const RECORD = {
  title: ['Not a promise. ', 'A record', ' on chain.'],
  note: 'Sent between two accounts of the operator, with fees paid in Fee Juice. The contracts have had an internal security review, not an external audit, and payments on Alpha have a cap per payment.',
};
export const ETHEREUM = {
  title: ['Aztec settles on ', 'Ethereum', '.'],
  small: PORTAL_DEPLOYED
    ? 'Deposits from Ethereum go through our portal, with L1 → L2 messages.'
    : 'Deposits from Ethereum through our portal are next: written and tested, not yet deployed.',
};
export const CALLS = {
  title: ['Voice and video, ', 'device to device', '.'],
  line: 'Calls connect peer to peer over WebRTC, with media encrypted in transit (DTLS-SRTP). When a network blocks a direct path, a relay passes the encrypted stream.',
};
export const LIVE = {
  title: ['People on Ledger Chat. ', 'Right now', '.'],
  method: 'Visits are counted by time zone, one per page load. Nothing is stored in your browser and no IP address is kept beyond a one-minute rate limit. Counting started on 18 November 2026.',
};

/**
 * What the app does today, grouped. Each line rests on the code: lib/xmtp (MLS through XMTP),
 * components/chat (groups, communities, burn timer, voice notes, payment requests, @usernames,
 * QR), components/zk/wallet (send, shield, unshield, Fee Juice), lib/calls (WebRTC).
 */
export const FEATURES: { group: string; items: { title: string; body: string }[] }[] = [
  {
    group: 'Messages',
    items: [
      { title: 'Direct messages', body: 'End-to-end encrypted with MLS, through XMTP. Only the people in the chat can read them.' },
      { title: 'Groups', body: 'Group chats on the same MLS protocol, with the same encryption.' },
      { title: 'Disappearing messages', body: 'Set a timer and messages delete themselves.' },
      { title: 'Voice messages', body: 'Record and send audio in any conversation.' },
    ],
  },
  {
    group: 'Payments',
    items: [
      { title: 'Private payments', body: 'Send privately on Aztec Alpha. The amount and the recipient stay private; the account that pays the fee is public.' },
      { title: 'Requests in the chat', body: 'Ask for a payment inside the conversation and get paid in one tap.' },
      { title: 'Shield and unshield', body: 'Move tokens between your public and private balances.' },
      { title: 'Your own fees', body: 'Network fees are paid in Fee Juice from your wallet. Ledger Chat pays no one’s fees.' },
    ],
  },
  {
    group: 'Identity',
    items: [
      { title: 'Your wallet is your account', body: 'No phone number to give. Sign in with an Ethereum wallet.' },
      { title: '@usernames', body: 'Each name exists once, so people find you without your address.' },
      { title: 'QR codes', body: 'Scan a code to open a chat or save a contact.' },
    ],
  },
  {
    group: 'Calls and communities',
    items: [
      { title: 'Voice and video calls', body: 'Peer to peer over WebRTC, with media encrypted in transit.' },
      { title: 'Communities', body: NEW_COMMUNITIES_MLS
        ? 'Spaces you join with an invite. Private communities created since 24 November 2026 keep their posts in an end-to-end encrypted MLS group. Public ones, and older ones, are stored on our server and are not end-to-end encrypted.'
        : 'Spaces you join with an invite. Their posts are stored on our server and are not end-to-end encrypted.' },
    ],
  },
];

export const NEXT_WAVE = 'Escrow and payment streams come next, once their contracts support cUSDC.';

export const DEVICES = [
  { name: 'iPhone', how: 'Safari or Chrome. Add it to your Home Screen.' },
  { name: 'Android', how: 'Chrome. Install it from the menu.' },
  { name: 'Mac, Windows and Linux', how: 'Any modern browser, installable as an app.' },
];

export const PROTECTS = {
  yes: [
    'Direct messages, end to end with MLS',
    'Keys and proofs made on your device',
    'Amounts and parties private on Aztec',
  ],
  notYet: [
    NEW_COMMUNITIES_MLS ? 'Posts of public communities and of those created before 24 November 2026 are readable by our server' : 'Community posts are readable by our server',
    'The account that pays the network fee is public',
    'No external audit of our contracts yet',
  ],
};

export const STACK = [
  { name: 'Ledger Chat', detail: 'On your device: the app, your keys, your proofs. You sign in with your Ethereum wallet (Sign-In with Ethereum, EIP-4361).', href: tree('components/chat') },
  { name: 'XMTP with MLS', detail: NEW_COMMUNITIES_MLS
    ? 'Direct messages, call ringing and the posts of private communities created since 24 November 2026, end-to-end encrypted with MLS (RFC 9420) over the XMTP network. Status is not.'
    : 'Direct messages and call ringing, end-to-end encrypted with MLS (RFC 9420) over the XMTP network. Community posts and Status are not.', href: tree('lib/xmtp') },
  { name: 'Aztec Network', detail: 'A PXE in your browser proves each private transaction on your device. Balances are notes; spending one publishes a nullifier, so amount and recipient stay hidden. Each account pays its own fee in Fee Juice, publicly. Contracts in Noir with aztec-nr.', href: tree('contracts/aztec') },
  { name: 'Ethereum', detail: 'Where Aztec settles.', href: 'https://ethereum.org' },
];

/** Roadmap from docs/alpha/OPERATOR_DECISIONS.md and docs/MAINNET_READINESS.md. No invented quarters. */
export const ROADMAP = [
  { when: 'Wave 1', what: 'Escrow and payment streams on Aztec Alpha with cUSDC, once their contracts support it.' },
  { when: 'Wave 2', what: 'The Ethereum portal, after its internal release and a second check of each withdrawal (BN254).' },
  { when: 'Later', what: NEW_COMMUNITIES_MLS ? 'Private fee payment through an Aztec or community FPC.' : 'Communities with MLS, and private fee payment through an Aztec or community FPC.' },
];

export const FAQ = [
  { q: 'Do I need a wallet?', a: chatWithoutDocument()
    ? 'No. A passkey on your device (Face ID or your fingerprint) opens your account and you can chat straight away. ZKPassport is needed only for the verified seal and to send money. Accounts made with a wallet before ZKPassport still sign in with it.'
    : 'No. You sign up once with ZKPassport, and a passkey on your device (Face ID or your fingerprint) opens your account. Accounts made with a wallet before ZKPassport still sign in with it.' },
  { q: 'Who can read my messages?', a: NEW_COMMUNITIES_MLS
    ? 'Direct messages and the posts of private communities created since 24 November 2026: only the people in them, encrypted with MLS through XMTP. Posts of public and older communities are stored on our server.'
    : 'Direct messages: only the people in them, encrypted with MLS through XMTP. Community posts are stored on our server.' },
  { q: 'What is Aztec Alpha?', a: 'An early Aztec network that settles on Ethereum. Aztec says to expect critical bugs, so keep amounts small.' },
  { q: 'Will there be real payments?', a: 'Yes. Private payments use cUSDC, a dollar token bridged to Aztec and issued by human.tech, not by us. Until 23 February 2027 they are open to a closed beta of up to 100 testers, with a cap on every payment.' },
  { q: 'What if I lose my phone?', a: 'Your account opens with a passkey. Add a second device in Settings → Linked devices, or keep the passkey in iCloud Keychain or Google Password Manager, so another device can open it. Private Aztec balances depend on those keys: read the wallet’s Security view before holding funds.' },
  { q: 'Does it work on iPhone and Android?', a: 'Yes, as a web app installed from Safari or Chrome. It also runs on Mac, Windows and Linux.' },
  { q: 'Is it open source?', a: 'Yes, under MIT or Apache-2.0. The code, the contracts and the CI runs are public on GitHub.' },
  { q: 'How do I know a payment address belongs to the person in the chat?', a: 'Before value moves, Ledger Chat checks a proof that the person’s Ethereum account controls that Aztec address. The proof names the network, so one made for the test network is refused on Aztec Alpha.' },
  { q: 'What are the current limits?', a: NEW_COMMUNITIES_MLS
    ? 'The account that pays a fee is public. Aztec Alpha is early. There is no external audit yet. Status, and the posts of public communities and of those created before 24 November 2026, are stored on our server, not end-to-end encrypted. Calls across two strict networks need the relay. Escrow and payment streams are not open on Alpha yet.'
    : 'The account that pays a fee is public. Aztec Alpha is early. There is no external audit yet. Community posts and Status are stored on our server, not end-to-end encrypted. Calls across two strict networks need the relay. Escrow and payment streams are not open on Alpha yet.' },
  { q: 'How do I report a security issue?', a: 'Privately first, as the Report a vulnerability page explains.' },
];

export const OPEN = [
  { label: 'Source code', href: REPO },
  { label: 'Public CI', href: `${REPO}/actions` },
  { label: 'Changelog', href: '/docs/changelog' },
  { label: 'Network status', href: '/docs/status' },
  { label: 'Report a vulnerability', href: '/docs/bug-bounty' },
];

export const FACT_SOURCES = {
  messages: blob('lib/xmtp/client.ts'),
  payments: blob('deployments/aztec-mainnet.json'),
  tests: `${REPO}/actions`,
  license: blob('LICENSE'),
  scale: blob('docs/MAINNET_READINESS.md'),
  classes: blob('deployments/aztec-testnet.json'),
  calls: blob('lib/calls/media.ts'),
};

/** Trademark attribution only: no sentence about independence or endorsement (master plan, decision 6). */
export const TRADEMARKS = 'Aztec and Ethereum are trademarks of their respective owners.';
/**
 * Package 5: the one statement of what a private payment reveals on Aztec Alpha, read by the web
 * and the wallet (test/unit/landing/fee-privacy.test.ts). On Alpha there is no sponsored fee payer:
 * each account pays its own network fee in Fee Juice, publicly. Private fee payment through an FPC
 * is evaluated in docs/aztec/FPC_EVALUATION.md and is not in use.
 */
export const FEE_PRIVACY = {
  /** One line, for buttons, notes and steps. */
  short: 'Amount and parties stay private; the account that pays the fee is public.',
  /** For settings and explanations. */
  long: 'On Aztec Alpha the amount and the parties of a private payment stay private. The account that pays the network fee, in Fee Juice, is public, so its transactions can be linked to each other. Nothing is sponsored.',
  /** What an observer of the chain sees for one payment. */
  onChain: 'That a transaction happened, its fee and the account that paid it. Not the amount or the recipient.',
} as const;

export const SETTLES = 'Private payments on Aztec Network. Aztec settles on Ethereum.';

/** Media. Source and licence must be confirmed in public/media/landing/README.md before launch. */
export const MEDIA = {
  hand: { play: '/media/landing/hand-phone-1920.mp4', scrub: '/media/landing/hand-phone-scrub-1280.mp4', poster: '/media/landing/hand-phone-poster.jpg' },
  typing: { play: '/media/landing/typing-1920.mp4', scrub: '/media/landing/typing-scrub-1280.mp4', poster: '/media/landing/typing-poster.jpg' },
  /** Video-call image supplied by the operator (18/11/2026), shown at its native 800 × 1290 with its own shadow. */
  call: { webp: '/media/landing/call-phone.webp', png: '/media/landing/call-phone.png' },
};

/**
 * Official marks. Each stays null until the file from the official kit is committed under
 * public/brand/ with its source and download date in public/brand/README.md. Until then the
 * landing writes the name in plain text: no redrawn or approximated logo.
 */
/**
 * Third-party marks shown on the landing. Every file here has an entry in public/brand/README.md
 * with its source, download date and conditions (test/unit/landing/brand-files.test.ts).
 * Aztec: its wordmark, on since 23/12/2026 by the operator's decision (lib/brand/aztec.ts); components/brand/AztecWordmark.tsx
 * draws it with the rules Aztec publishes. Until then the landing wrote the name in text (decision D-1, 19/11/2026).
 */
export const BRAND_FILES: { aztec: string | null; aztecOnInk: string | null; ethereum: string | null } = { aztec: AZTEC_WORDMARK.onPaper, aztecOnInk: AZTEC_WORDMARK.onInk, ethereum: '/brand/ethereum/eth-diamond-black.svg' };
