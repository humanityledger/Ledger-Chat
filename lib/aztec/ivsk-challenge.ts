/**
 * lib/aztec/ivsk-challenge.ts: proof of possession of the incoming viewing key (G7 v3 draft,
 * 4 Dec 2026; docs/aztec/G7_V3_IVSK_POSSESSION.md).
 *
 * G7 v2 proves the peer holds the signing key of an address, and that the address commits to the
 * announced public keys. It does not prove the peer holds the secret behind the incoming viewing
 * public key (ivpk_m), so a peer could announce an address built from someone else's keys: money
 * sent there can be read by nobody honest. This challenge closes that gap, interactively, inside
 * the end-to-end encrypted conversation:
 *
 *   verifier: e random in [1, n-1], E = e*G; sends { E, nonce, context, expiresAt }
 *   prover:   checks E is a point of Grumpkin and not the identity, then S = ivsk*E and answers
 *             r = SHA-256(DOMAIN | context | E | nonce | S)
 *   verifier: S' = e*ivpk, accepts iff r == SHA-256(DOMAIN | context | E | nonce | S') before expiry
 *
 * Only someone who can compute ivsk*E (CDH on Grumpkin) can answer. The answer is a hash under this
 * file's own domain, never S itself, so a challenge cannot be used as an oracle to obtain the
 * shared secret of a real note (Aztec derives note keys from S under different domains). Grumpkin
 * has prime order (cofactor 1), so "on the curve and not the identity" is the whole point check.
 *
 * Limits, said plainly: BigInt arithmetic is not constant-time (local timing only; the scalar never
 * leaves the device); it is off unless NEXT_PUBLIC_G7_IVSK_POP says otherwise, and it has not been
 * reviewed outside the team. lib/payments/viewing-talk.ts carries it in the chat and
 * lib/aztec/peer-binding.ts (verifiedPeerBinding) holds payments back without it when it is 'on'.
 */
import { GRUMPKIN_GENERATOR, GRUMPKIN_P, isOnGrumpkin } from './grumpkin';

export const IVSK_POP_SCHEME = 'hl/ivsk-pop/v1';
/** Grumpkin group order = BN254 base field modulus. */
export const GRUMPKIN_N = BigInt('21888242871839275222246405745257275088696311157297823662689037894645226208583');
/** The longest life a challenge may have when it arrives. */
export const IVSK_POP_TTL_MS = 10 * 60 * 1000;
/** The life it is given: half, so two clocks up to five minutes apart still understand each other. */
export const IVSK_POP_LIFE_MS = IVSK_POP_TTL_MS / 2;

export type Pt = { x: bigint; y: bigint } | null; // null = identity

const P = GRUMPKIN_P;
const m = (a: bigint) => ((a % P) + P) % P;
function inv(a: bigint): bigint {
  let [r0, r1, s0, s1] = [m(a), P, 1n, 0n];
  if (r0 === 0n) throw new Error('no inverse');
  while (r1 !== 0n) { const q = r0 / r1; [r0, r1] = [r1, r0 - q * r1]; [s0, s1] = [s1, s0 - q * s1]; }
  return m(s0);
}

export function add(a: Pt, b: Pt): Pt {
  if (!a) return b;
  if (!b) return a;
  if (a.x === b.x) {
    if (m(a.y + b.y) === 0n) return null;
    const l = m(3n * a.x * a.x * inv(2n * a.y));
    const x = m(l * l - 2n * a.x);
    return { x, y: m(l * (a.x - x) - a.y) };
  }
  const l = m((b.y - a.y) * inv(b.x - a.x));
  const x = m(l * l - a.x - b.x);
  return { x, y: m(l * (a.x - x) - a.y) };
}

/** k*Q by double-and-add over all 254 bits (fixed iteration count). */
export function mul(k: bigint, q: Pt): Pt {
  let r: Pt = null;
  let d: Pt = q;
  let s = ((k % GRUMPKIN_N) + GRUMPKIN_N) % GRUMPKIN_N;
  for (let i = 0; i < 254; i++) {
    const t = add(r, d);
    r = s & 1n ? t : r;
    d = add(d, d);
    s >>= 1n;
  }
  return r;
}

export const G: Pt = { x: GRUMPKIN_GENERATOR.x, y: GRUMPKIN_GENERATOR.y };

const hex32 = (v: bigint) => '0x' + v.toString(16).padStart(64, '0');
const toBig = (h: string) => { if (!/^0x[0-9a-fA-F]{1,64}$/.test(h)) throw new Error('bad field element'); return BigInt(h); };

export interface IvskChallenge {
  scheme: typeof IVSK_POP_SCHEME;
  /** The Aztec address, signer inbox, recipient inbox and network tag of the G7 proof it extends. */
  context: string;
  ephemeral: { x: string; y: string };
  nonce: string;
  expiresAt: number;
}

export function popContext(address: string, signerInboxId: string, recipientInboxId: string, network: string): string {
  return `${address.toLowerCase()} | ${signerInboxId} | dm:${recipientInboxId} | net:${network}`;
}

async function answerHash(ch: IvskChallenge, s: NonNullable<Pt>): Promise<string> {
  const text = [IVSK_POP_SCHEME, ch.context, ch.ephemeral.x.toLowerCase(), ch.ephemeral.y.toLowerCase(), ch.nonce.toLowerCase(), hex32(s.x), hex32(s.y)].join(' | ');
  const d = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return '0x' + Array.from(new Uint8Array(d), (b) => b.toString(16).padStart(2, '0')).join('');
}

function randomScalar(): bigint {
  for (;;) {
    const b = globalThis.crypto.getRandomValues(new Uint8Array(32));
    const v = BigInt('0x' + Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')) % GRUMPKIN_N;
    if (v !== 0n) return v;
  }
}

/** Verifier, step 1. Keep `secret` on this device; send `challenge`. */
export function makeChallenge(context: string, now = Date.now()): { challenge: IvskChallenge; secret: bigint } {
  const e = randomScalar();
  const E = mul(e, G)!;
  const nonce = globalThis.crypto.getRandomValues(new Uint8Array(32));
  return {
    secret: e,
    challenge: {
      scheme: IVSK_POP_SCHEME,
      context,
      ephemeral: { x: hex32(E.x), y: hex32(E.y) },
      nonce: '0x' + Array.from(nonce, (x) => x.toString(16).padStart(2, '0')).join(''),
      expiresAt: now + IVSK_POP_LIFE_MS,
    },
  };
}

/** Prover. Refuses an expired challenge, a context it did not expect, and any point not on Grumpkin. */
export async function answerChallenge(ch: IvskChallenge, ivsk: bigint, expectedContext: string, now = Date.now()): Promise<string> {
  if (ch.scheme !== IVSK_POP_SCHEME) throw new Error('Unknown challenge scheme.');
  if (ch.context !== expectedContext) throw new Error('The challenge is for another address, person or network.');
  if (!(ch.expiresAt > now) || ch.expiresAt - now > IVSK_POP_TTL_MS) throw new Error('The challenge has expired.');
  if (!/^0x[0-9a-fA-F]{64}$/.test(ch.nonce)) throw new Error('Bad challenge nonce.');
  const E = { x: toBig(ch.ephemeral.x), y: toBig(ch.ephemeral.y) };
  if (!isOnGrumpkin(E.x, E.y)) throw new Error('The challenge point is not on the curve.');
  const S = mul(ivsk, E);
  if (!S) throw new Error('Degenerate challenge.');
  return answerHash(ch, S);
}

/** Verifier, step 2. */
export async function checkAnswer(ch: IvskChallenge, secret: bigint, ivpk: { x: bigint; y: bigint }, answer: string, now = Date.now()): Promise<boolean> {
  if (!(ch.expiresAt > now)) return false;
  if (!isOnGrumpkin(ivpk.x, ivpk.y)) return false;
  if (!/^0x[0-9a-f]{64}$/.test(answer)) return false;
  const S = mul(secret, ivpk);
  if (!S) return false;
  const want = await answerHash(ch, S);
  let diff = 0;
  for (let i = 0; i < want.length; i++) diff |= want.charCodeAt(i) ^ answer.charCodeAt(i);
  return diff === 0;
}

/** 'ask': devices challenge each other and nothing waits for it. 'on': value waits for it too. Anything else: off. */
export const IVSK_POP_REQUIRED = () => process.env.NEXT_PUBLIC_G7_IVSK_POP === 'on';
export const IVSK_POP_ENABLED = () => IVSK_POP_REQUIRED() || process.env.NEXT_PUBLIC_G7_IVSK_POP === 'ask';
