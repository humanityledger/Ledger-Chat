/**
 * The claims register, as data (landing brief of 21 November 2026, "Claims register").
 *
 * Every sentence on the landing, the brief and the record page falls under one row of this table.
 * A sentence that fits no row is not published. The labels are the only status words allowed:
 * Live, Closed alpha, Not enabled yet, In design.
 *
 * Rules enforced by test/unit/landing/claims-register.test.ts:
 *  - every evidence path exists in the repository;
 *  - a row marked Live has no controlling switch that is off;
 *  - the landing copy contains none of the banned words or items.
 *
 * A label changes only in a pull request that cites the merged code and, where the row has a
 * switch, the switch Stefan turned on. Nothing here is a figure typed by hand.
 */
import { cusdcReady } from '@/lib/payments/assets';
import { CUSDC_PUBLIC } from '@/lib/aztec/wallet/config';
import { r2ConfigFromEnv } from '@/lib/storage/r2';
import { personhoodRequired } from '@/lib/personhood/config';
import { chatWithoutDocument } from '@/lib/access/chat-without-document';
import { ethereumAccessOpen } from '@/lib/access/ethereum-wallet';
import { legacyReadOnlyOn } from '@/lib/communities/legacy';

export type ClaimLabel = 'Live' | 'Closed alpha' | 'Not enabled yet' | 'In design';

export const LABELS: readonly ClaimLabel[] = ['Live', 'Closed alpha', 'Not enabled yet', 'In design'];

/** What a reader sees for a register word. The register keeps "Live" (the tests and the tones key on it);
 *  the page says "Available", plainly, with no badge language (19 Dec 2026). */
export function labelText(label: ClaimLabel): string {
  return label === 'Live' ? 'Available' : label;
}

export interface ClaimSwitch {
  /** The name Stefan uses for it (verdict prompt, "Switches only Stefan changes"). */
  name: string;
  /** Read from the code, never typed. */
  on: boolean;
}

export interface Claim {
  id: string;
  topic: string;
  label: ClaimLabel;
  /** What the page may say, in the register's words. */
  may: string;
  /** What it must never say. */
  mustNot: string;
  /** Repository paths that back the row. */
  evidence: readonly string[];
  switch?: ClaimSwitch;
}

/**
 * Communities on MLS (2 Dec 2026, corrected): since 24 November 2026 every new community is created
 * with an XMTP MLS group, flagged on the community row at creation (app/api/chat/communities/route.ts), and since
 * 25 November the older ones are read-only (lib/communities/legacy.ts). The switch is the operator's:
 * COMMUNITY_MLS_NEW=off (or COMMUNITY_LEGACY_READONLY=off) goes back to server-stored communities,
 * and then every sentence below returns to "stored on our server". Before this change the register
 * still read a hard-coded `false` written before 24 November.
 */
export const COMMUNITY_MLS_ON = legacyReadOnlyOn();

/** Large files need encrypted file storage on the server (R2, set in Railway by Stefan). Read per process. */
const FILE_STORAGE_ON = Boolean(r2ConfigFromEnv());

export const CLAIMS = [
  {
    id: 'messages',
    topic: 'Messages',
    label: 'Live',
    may: 'End-to-end encrypted with MLS (RFC 9420) through XMTP.',
    mustNot: 'That nobody can ever read them: the network still sees metadata.',
    evidence: ['lib/xmtp/client.ts', 'package.json'],
  },
  {
    id: 'identity',
    topic: 'Account',
    label: 'Live',
    may: 'A passkey on the device opens the account (WebAuthn PRF derives its key, which signs in with Sign-In with Ethereum, EIP-4361); accounts made before ZKPassport sign in with their wallet. No phone number or email.',
    mustNot: 'That the server keeps no session.',
    evidence: ['app/api/siwe'],
  },
  {
    id: 'personhood',
    topic: 'One person, one account',
    // Live while the gate is on (PERSONHOOD_REQUIRED, default on); the emergency switch turns the label too.
    label: personhoodRequired() ? 'Live' : 'Not enabled yet',
    may: 'Every account passes ZKPassport once: a proof from the chip of a passport or ID card with a live face match, made on the phone. Ledger Chat keeps two keyed fingerprints to refuse a second account, never the document.'
      // 8 Dec 2026: the temporary Ethereum wallet access opens the whole app without it (lib/access/ethereum-wallet.ts).
      + (ethereumAccessOpen() ? ' Until 31 December 2026, an account that signs in with an Ethereum wallet uses the app without it and shows no verified seal.' : '')
      + (chatWithoutDocument() ? ' An account can chat without it; sending cUSDC and joining a payments beta need it.' : ''),
    mustNot: 'That Ledger Chat checks documents itself, stores them, or that two accounts are impossible in every case.' + (ethereumAccessOpen() ? ' That every account in the app is verified, or "verified humans only", while the Ethereum wallet access is open.' : '') + (chatWithoutDocument() ? ' That every account is verified, or "verified humans only", while people can chat without a document.' : ''),
    evidence: ['lib/personhood/config.ts', 'app/api/personhood/verify/route.ts', 'docs/PERSONHOOD.md', 'lib/access/ethereum-wallet.ts'],
    switch: { name: 'PERSONHOOD_REQUIRED', on: personhoodRequired() },
  },
  {
    id: 'calls',
    topic: 'Calls',
    label: 'Live',
    may: 'Peer to peer, encrypted in transit (DTLS-SRTP), with a relay when networks block a direct path. A call moves to a new connection when the network changes, before the old one is closed.',
    mustNot: 'End-to-end encrypted calls; that calls never fail.',
    evidence: ['lib/calls/media.ts', 'lib/calls/resume.ts', 'app/api/calls/ice', 'docs/CALLS.md'],
  },
  {
    id: 'payments',
    topic: 'Private payments',
    label: 'Closed alpha',
    may: 'Amount and recipient hidden, proved on your device with Aztec. The account that pays the network fee is public.',
    mustNot: 'Never call payments anonymous, or say they cannot be traced.',
    evidence: ['contracts/aztec', 'lib/aztec/peer-binding.ts', 'deployments/aztec-mainnet.json'],
  },
  {
    id: 'usdc',
    topic: 'USDC',
    // cUSDC for everyone (lib/payments/cusdc-public.ts) is the operator's switch; CUSDC_GATES stay a record.
    // Since 23 November 2026 cUSDC runs in a closed beta of up to 100 members (lib/beta/cusdc-beta.ts).
    label: CUSDC_PUBLIC ? 'Live' : 'Closed alpha',
    may: CUSDC_PUBLIC
      ? 'Private cUSDC payments in the chat on Aztec Alpha, with a cap per payment and no external audit.'
      : 'Private cUSDC payments in the chat on Aztec Alpha, for members of a closed beta of up to 100 people, with a cap per payment and no external audit.',
    mustNot: CUSDC_PUBLIC ? 'That payments have an external audit, no limit or no risk.' : 'That anyone can pay in cUSDC today, or that payments have an external audit.',
    evidence: ['lib/payments/assets.ts', 'lib/payments/cusdc-public.ts', 'lib/beta/cusdc-beta.ts'],
    switch: { name: 'cusdcPublic', on: CUSDC_PUBLIC || cusdcReady() },
  },
  {
    id: 'files',
    topic: 'Large files',
    label: FILE_STORAGE_ON ? 'Live' : 'Not enabled yet',
    may: 'Files of up to 32 GB, encrypted on the device in 16 MiB pieces; the server stores ciphertext only.',
    mustNot: 'Unlimited size, or that files are live while file storage is off.',
    evidence: ['lib/chat/large-file.ts', 'app/api/chat/attachments/route.ts'],
    switch: { name: 'R2 file storage', on: FILE_STORAGE_ON },
  },
  {
    id: 'agreements',
    topic: 'Escrow and payment streams',
    label: 'Not enabled yet',
    may: 'Written and tested on the Aztec test network; refused on Aztec Alpha until an external audit.',
    mustNot: 'That they run on Alpha.',
    evidence: ['contracts/aztec/escrow', 'contracts/aztec/streams', 'lib/protocol/agreement-gate.ts'],
  },
  {
    id: 'statusCommunities',
    topic: 'Status and communities',
    label: 'Live',
    may: COMMUNITY_MLS_ON
      ? 'Status, and the posts of communities created before 24 November 2026, are stored on our server and not end-to-end encrypted. Our server also holds every community’s name, description, members and invite links.'
      : 'Stored on our server, not end-to-end encrypted, today. Moving them to MLS is in design.',
    mustNot: 'Any implication that Status, an older community or community membership is private.',
    evidence: ['app/api/chat/stories', 'app/api/chat/communities', 'docs/communities/MLS_MIGRATION.md', 'docs/communities/LEGACY_READ_ONLY.md'],
  },
  {
    id: 'communityMls',
    topic: 'Communities on MLS',
    label: COMMUNITY_MLS_ON ? 'Live' : 'In design',
    may: 'Communities created since 24 November 2026 keep their posts in an MLS group through XMTP: only members’ devices can read them. Older communities are read-only.',
    mustNot: 'That every community is end-to-end encrypted, or that our server knows nothing about a community (it holds the name, description, members and invite links).',
    evidence: ['docs/communities/MLS_MIGRATION.md', 'docs/communities/LEGACY_READ_ONLY.md', 'lib/communities/legacy.ts', 'lib/communities/mls.ts'],
    switch: { name: 'COMMUNITY_MLS_NEW', on: COMMUNITY_MLS_ON },
  },
  {
    id: 'contactsOnDevice',
    topic: 'Contacts on the device',
    label: 'In design',
    may: 'Contacts held encrypted on your devices, so our server no longer holds the list.',
    mustNot: 'That our server cannot see contacts today.',
    evidence: ['prisma/schema.prisma'],
  },
  {
    id: 'relay',
    topic: 'Ledger Relay',
    label: 'In design',
    // Call set-up has run on Ledger Relay for users since 22 November 2026 (relay.ledgerchat.org,
    // lib/calls/media.ts pickPeerServer, with a fallback to the public PeerJS cloud). Files and
    // notifications through it are still in design, so the row keeps its label.
    may: 'Call set-up already runs on our own Ledger Relay. Running every server Ledger Chat needs, encrypted files and notifications included, on software anyone can run is in design.',
    mustNot: 'That files or notifications run on it today, that it carries payments, or any number of users, calls or transfers.',
    evidence: ['relay/README.md', 'lib/relay/relays.ts', 'lib/calls/media.ts'],
  },
  {
    id: 'record',
    topic: 'Ledger Record',
    label: 'Live',
    may: 'What we deployed is on a public record anyone can check, on /record.',
    mustNot: 'Block numbers, hashes or token names on the landing.',
    evidence: ['deployments/aztec-mainnet.json', 'deployments/aztec-testnet.json'],
  },
  {
    id: 'scale',
    topic: 'Scale',
    label: 'Live',
    may: 'Messages scale on the XMTP network; payments on Aztec.',
    mustNot: 'Any user count, throughput or "millions" we have not measured.',
    evidence: ['lib/xmtp/client.ts'],
  },
  {
    id: 'security',
    topic: 'Security',
    label: 'Live',
    may: 'An internal security review; the limits listed next to each claim.',
    mustNot: 'Never claim the code is audited, nor any grade superlative (military, bank, enterprise, unhackable).',
    evidence: ['docs/audit/INTERNAL_SECURITY_REVIEW_2026-11-18.md', 'SECURITY.md'],
  },
  {
    id: 'relationships',
    topic: 'Relationships',
    label: 'Live',
    may: 'Built on XMTP, Aztec Network and Ethereum.',
    mustNot: 'Partner, official, backed by, or a logo used as an endorsement.',
    evidence: ['lib/landing/content.ts'],
  },
  {
    id: 'open',
    topic: 'Open and verifiable',
    label: 'Live',
    may: 'Public repository under MIT or Apache-2.0, with CI anyone can inspect.',
    mustNot: 'Reproducible builds or signed releases, until they exist.',
    evidence: ['LICENSE', '.github/workflows'],
  },
] as const satisfies readonly Claim[];

export type ClaimId = (typeof CLAIMS)[number]['id'];

export function claim(id: ClaimId): Claim {
  const c = (CLAIMS as readonly Claim[]).find((x) => x.id === id);
  if (!c) throw new Error(`No claims-register row "${id}"`);
  return c;
}

export const labelOf = (id: ClaimId): ClaimLabel => claim(id).label;

/**
 * Words and items that never appear on the landing, the brief or the record page's prose
 * (verdict and landing prompts, "Content rules" and "Standing constraints").
 */
export const BANNED = [
  /\bpartners?\b|\bpartnership\b/i,
  /\bofficial\b/i,
  /backed by/i,
  /\banonym/i,
  /un-?trace-?able|impossible to trace/i,
  /\baudited\b/i,
  /military[- ]grade|bank[- ]level|enterprise[- ]grade|unhackable/i,
  /revolution|unprecedented|in history/i,
  /millions of|trusted by/i,
  /production[- ]ready|fully decentrali[sz]ed/i,
  /\bairdrop|\bpresale\b/i,
] as const;
