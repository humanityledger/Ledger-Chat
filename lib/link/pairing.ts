/**
 * lib/link/pairing.ts: the QR handshake that links a computer to the phone (24 Dec 2026, v2).
 *
 * The phone sends the computer a claim and the channel key that protects every signing request from
 * then on, among them the signature that opens the private wallet. Until v2 that message was sealed
 * with ECDH on P-256 alone. Now the key comes from P-256 and X-Wing together (lib/crypto/hybrid-seal.ts).
 *
 *   computer  makes a one-time key pair, gives the public key to the server (/api/auth/qr-init) and shows
 *             a QR with the session id, the PIN and the SHA-256 of that public key. The key itself is
 *             1.3 KB, too much for a code a phone reads at once.
 *   phone     asks the server for the public key and refuses it unless its hash is the one in the QR,
 *             so the server cannot swap it: what counts is what the camera saw.
 *   phone     seals { claim, deviceId, channelKey, wallet } for that key. The session and the PIN are bound in.
 *
 * Codes in the old format are refused on both sides. A code lives five minutes, so nothing has to be
 * migrated, and accepting both would let the server ask for the weaker one.
 */
import { HYBRID_ENC_RE, HYBRID_PUB_RE, hybridReceive, hybridSend, newHybridKeyPair, openSealed, sealBytes, type HybridKeyPair } from '@/lib/crypto/hybrid-seal';
import { b64u, fromB64u } from '@/lib/g8/deviceKey';

export const LINK_SCHEME = 'hl/link-computer/v2';
/** SHA-256 of the computer's public key, base64url. This is `p` in the QR. */
export const LINK_COMMIT_RE = /^[A-Za-z0-9_-]{43}$/;
export { HYBRID_PUB_RE as LINK_PUB_RE, HYBRID_ENC_RE as LINK_ENC_RE };

export type LinkKeyPair = HybridKeyPair;
export const newLinkKeyPair = (): Promise<LinkKeyPair> => newHybridKeyPair();

const utf8 = (s: string) => new TextEncoder().encode(s);

export async function linkCommitment(pub: string): Promise<string> {
  return b64u(await crypto.subtle.digest('SHA-256', utf8(`${LINK_SCHEME}|${pub}`)));
}

export interface LinkContext { uuid: string; pin?: string | null }
const bind = (c: LinkContext) => `${LINK_SCHEME}|${c.uuid}|${c.pin || ''}`;

export interface LinkAnswer { v: 2; enc: string; iv: string; encryptedPayload: string }

/** Phone: `pub` came from the server and `commit` from the QR. Throws KEY_MISMATCH when they disagree. */
export async function sealForComputer(pub: string, commit: string, ctx: LinkContext, payload: unknown): Promise<LinkAnswer> {
  if (!HYBRID_PUB_RE.test(pub) || !LINK_COMMIT_RE.test(commit) || (await linkCommitment(pub)) !== commit) throw new Error('KEY_MISMATCH');
  const ch = await hybridSend(LINK_SCHEME, fromB64u(pub), bind(ctx));
  const box = await sealBytes(ch.key, bind(ctx), utf8(JSON.stringify(payload)));
  return { v: 2, enc: b64u(ch.enc), iv: b64u(box.iv), encryptedPayload: b64u(box.ct) };
}

/** Computer: opens the phone's answer. Anything but v2, or for another code or PIN, throws. */
export async function openFromPhone<T>(kp: LinkKeyPair, ctx: LinkContext, a: Partial<LinkAnswer>): Promise<T> {
  if (a?.v !== 2 || typeof a.enc !== 'string' || !HYBRID_ENC_RE.test(a.enc) || typeof a.iv !== 'string' || typeof a.encryptedPayload !== 'string') throw new Error('BAD_ANSWER');
  const key = await hybridReceive(LINK_SCHEME, kp, fromB64u(a.enc), bind(ctx));
  return JSON.parse(new TextDecoder().decode(await openSealed(key, bind(ctx), fromB64u(a.iv), fromB64u(a.encryptedPayload)))) as T;
}
