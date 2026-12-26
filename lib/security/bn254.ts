/**
 * lib/security/bn254.ts: what the Ethereum Foundation's BN254 warning of 6 December 2026 means for
 * each layer of Ledger Chat, and where Oxide stands for us (7 Dec 2026).
 *
 * One source for /docs/bn254 (lib/docs/pages/bn254.ts), the notice on /status and in the private
 * wallet, and test/unit/security/bn254.test.ts. Every layer of the post-quantum inventory
 * (lib/security/post-quantum.ts) has exactly one entry here, so a new layer cannot be left out.
 *
 * What the warning says, and only that: BN254 "should now be treated as insecure, including against
 * classical, non-quantum attackers"; Ethereum L1 is not at risk; ETH and tokens in ordinary wallets
 * need no action; rollups, bridges and applications using BN254 proofs should re-examine their
 * defence in depth. It names no attack and gives no security level, and neither do we.
 *
 * Oxide (Aztec Labs, open-sourced on 6 December 2026) adds a second check by an AWS Nitro enclave
 * for funds bridged through it: the proof and the enclave must both agree before funds move. Ledger
 * Chat may say that it uses Oxide only when deployments/aztec-mainnet.json records `oxide` as live
 * with a first real operation. Until then every text below says plainly that it does not.
 */
import registry from '../../deployments/aztec-mainnet.json';

export const BN254_WARNING = {
  date: '2026-12-06',
  title: 'A security warning about the BN254 curve',
  authors: 'Justin Drake and Antonio Sanso, Ethereum Foundation',
  url: 'https://blog.ethereum.org/2026/12/06/bn254-security-warning',
} as const;

/** Date of the last change to this assessment; shown on /docs/bn254 and /status. */
export const BN254_ASSESSED_ON = '2026-12-24';

/**
 * The NSA's advice of 2 December 2026 on moving to post-quantum cryptography, read together with the
 * BN254 warning because both ask the same question of us: which curves do we lean on? It names no
 * curve as broken. That 256-bit curves are much weaker than thought is Filippo Valsorda's reading of
 * it, not a published result, and every text says whose reading it is.
 */
export const CURVES_NOTICE = {
  date: '2026-12-02',
  reading: 'Filippo Valsorda, What to Make of the NSA Advisory',
  url: 'https://words.filippo.io/nsa-advisory/',
} as const;

/**
 *  - exposed: the layer relies on proofs over BN254.
 *  - not-exposed: the layer uses no BN254 at all.
 *  - not-at-risk: BN254 is present (Ethereum L1 precompiles) and the Ethereum Foundation says it is not at risk.
 *  - unknown: the layer uses Grumpkin, the curve built alongside BN254; the warning does not mention it.
 */
export type Bn254Exposure = 'exposed' | 'not-exposed' | 'not-at-risk' | 'unknown';

export interface Bn254Assessment {
  exposure: Bn254Exposure;
  /** What it means for the person using Ledger Chat, in one or two sentences. */
  meaning: string;
}

/** One entry per layer id of PQ_LAYERS (lib/security/post-quantum.ts). */
export const BN254_BY_LAYER: Record<string, Bn254Assessment> = {
  transport: {
    exposure: 'not-exposed',
    meaning: 'Your connection to ledgerchat.org uses TLS 1.3. No BN254 is involved.',
  },
  'xmtp-welcome': {
    exposure: 'not-exposed',
    meaning: 'The secrets of each conversation are handed over with X-Wing (ML-KEM-768 and X25519). No BN254 is involved.',
  },
  'xmtp-rest': {
    exposure: 'not-exposed',
    meaning: 'Messages are signed with Ed25519, keys are updated with X25519 and content is sealed with a symmetric cipher. No BN254 is involved.',
  },
  calls: {
    exposure: 'not-exposed',
    meaning: 'Calls use the certificates of the browser, X25519, P-256 and ML-KEM-768. No BN254 is involved.',
  },
  'aztec-notes': {
    exposure: 'unknown',
    meaning: 'Private payment notes are encrypted with keys on Grumpkin, a curve built alongside BN254. The warning does not mention Grumpkin; we will say what Aztec says about it.',
  },
  'aztec-proofs': {
    exposure: 'exposed',
    meaning: 'Every Aztec transaction is accepted because of a proof over BN254. Someone able to forge such proofs could create transactions that should not be valid. Ledger Chat cannot change Aztec\'s proofs; Oxide adds a second, independent check for funds bridged through it.',
  },
  'device-keys': {
    exposure: 'not-exposed',
    meaning: 'When you add a device or link a computer, the key is agreed with X-Wing and P-256 together. No BN254 is involved.',
  },
  'account-key': {
    exposure: 'not-exposed',
    meaning: 'Your account key comes from a secret your passkey gives and signs with secp256k1. No BN254 is involved.',
  },
  ethereum: {
    exposure: 'not-at-risk',
    meaning: 'The Ethereum Foundation states that Ethereum L1 is not at risk and that ETH and tokens in ordinary wallets need no action.',
  },
  identity: {
    exposure: 'exposed',
    meaning: 'ZKPassport proofs, which give each person one verified account, are made over BN254. A forged proof could open a second verified account. It would not open an existing one: that takes the secret only your passkey gives.',
  },
  server: {
    exposure: 'not-exposed',
    meaning: 'Sessions and stored secrets use HMAC-SHA-256 and AES-256-GCM. No BN254 is involved.',
  },
  onion: {
    exposure: 'not-exposed',
    meaning: 'The experimental onion layer carries no messages and uses P-256. No BN254 is involved.',
  },
};

export const EXPOSURE_TEXT: Record<Bn254Exposure, string> = {
  exposed: 'Relies on BN254',
  'not-exposed': 'No BN254',
  'not-at-risk': 'Not at risk, per the Ethereum Foundation',
  unknown: 'Not mentioned by the warning',
};

/* ── Oxide ──────────────────────────────────────────────────────────────────────────────────────── */

export type OxideStage = 'evaluating' | 'spike' | 'staged' | 'live';
export const OXIDE_STAGES: readonly OxideStage[] = ['evaluating', 'spike', 'staged', 'live'];

export interface OxideRecord {
  enabled: boolean;
  stage: OxideStage;
  firstOperation: { tx: string; block: number } | null;
}

/** The `oxide` entry of deployments/aztec-mainnet.json, read strictly: anything unexpected reads as evaluating. */
export function oxideRecord(reg: unknown = registry): OxideRecord {
  const o = (reg as { oxide?: Partial<OxideRecord> } | null)?.oxide;
  const stage = OXIDE_STAGES.includes(o?.stage as OxideStage) ? (o!.stage as OxideStage) : 'evaluating';
  const op = o?.firstOperation;
  const firstOperation = op && typeof op.tx === 'string' && /^0x[0-9a-f]{64}$/i.test(op.tx) && Number.isInteger(op.block) && op.block > 0
    ? { tx: op.tx, block: op.block }
    : null;
  return { enabled: o?.enabled === true, stage, firstOperation };
}

/**
 * The stage that may be described in public. "live" needs enabled and a recorded first operation;
 * without them a live stage is described as staged, never as live.
 */
export function publicOxideStage(rec: OxideRecord = oxideRecord()): OxideStage {
  if (rec.stage === 'live' && !(rec.enabled && rec.firstOperation)) return 'staged';
  return rec.stage;
}

export const OXIDE_STAGE_TEXT: Record<OxideStage, string> = {
  evaluating: 'Ledger Chat does not use Oxide yet: no funds go through it. The code for the private wallet is written, tested with a live enclave and switched off. This page will say when that changes.',
  spike: 'Oxide is in the private wallet as a pilot, open only to test accounts of our own team, with a few dollars. It is switched off for everyone else: no one else’s funds go through Oxide. On 7 December 2026 the first real money went the whole way: a deposit from Ethereum, a private payment of 0.2 DAI between two of those accounts, and a withdrawal back to Ethereum.',
  staged: 'Oxide is being switched on in the private wallet in stages, first for testers. Not every payment goes through it yet.',
  live: 'In the private wallet, the assets that Oxide supports go through it: the proof and the enclave must both agree before funds leave the bridge.',
};

/** True only when Ledger Chat may say that funds go through Oxide. */
export function oxideIsLive(rec: OxideRecord = oxideRecord()): boolean {
  return publicOxideStage(rec) === 'live';
}
