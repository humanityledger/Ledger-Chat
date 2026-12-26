/**
 * lib/calls/seal/agreement.ts: how the two devices of a call agree on its keys and prove who they are.
 * 26 Dec 2026. Pure: no React, no WebRTC, no XMTP.
 *
 *   caller -> callee, inside the call's offer (a chat message: end-to-end encrypted and signed):
 *       Fa   fingerprint of the caller's certificate
 *       s    32 random bytes, which only the people of that chat can read
 *       pub  a key pair made for this call: P-256 and X-Wing (ML-KEM-768 + X25519), lib/crypto/hybrid-seal.ts
 *   callee -> caller, on the connection itself:
 *       enc  the answer to `pub`;  box = the callee's 32 random bytes m, sealed with the key of that agreement
 *       mac  proof made with every secret above, over Fa, Fb (the callee's certificate), pub, enc and box
 *   caller -> callee, on the connection: mac, the caller's proof
 *
 *   keys = HKDF-SHA-512( s || m, salt = SHA-256 of everything above )
 *
 * What it gives:
 *   - Who. The proof needs `s`, so it comes from a device of the person called. Each side puts in the
 *     certificate it really sees: a server in the middle has to show another, and the proofs do not match.
 *   - Later. To open a recording someone needs `s` (the encryption of the chat) and also `m`, behind P-256,
 *     X25519 and ML-KEM-768 at once. The secrets of `pub` and `m` live in memory and go with the call.
 *   - Not covered: signatures are classical, so someone who had a quantum computer *during* the call could
 *     forge who is calling. Nothing recorded today is exposed by that. It has had no external review.
 */
import { HYBRID_ENC_BYTES, HYBRID_PUB_BYTES, hybridReceive, hybridSend, newHybridKeyPair, openSealed, sealBytes, type HybridKeyPair } from '@/lib/crypto/hybrid-seal';
import { sameBytes } from './identity';

const CALL_SEAL_SCHEME = 'hl/call-seal/v1';
const SCHEME = CALL_SEAL_SCHEME;
const VERSION = 1;
/** This app can seal sound and picture (lib/calls/seal/frames.ts). */
export const FLAG_MEDIA = 1;

const enc = (s: string) => new TextEncoder().encode(s);
const join = (...p: Uint8Array[]) => { const out = new Uint8Array(p.reduce((n, x) => n + x.length, 0)); let at = 0; for (const x of p) { out.set(x, at); at += x.length; } return out; };
const sha256 = async (u: Uint8Array) => new Uint8Array(await crypto.subtle.digest('SHA-256', u as BufferSource));
const hex = (u: Uint8Array) => Array.from(u, (x) => x.toString(16).padStart(2, '0')).join('');
const random = (n: number) => crypto.getRandomValues(new Uint8Array(n));

export function toB64u(u: Uint8Array): string {
  let s = '';
  for (let i = 0; i < u.length; i += 4096) s += String.fromCharCode(...u.subarray(i, i + 4096));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
/** Exactly `bytes` bytes written in their one form, or null. */
export function fromB64u(s: unknown, bytes: number): Uint8Array | null {
  if (typeof s !== 'string' || s.length !== Math.ceil((bytes * 8) / 6) || !/^[A-Za-z0-9_-]*$/.test(s)) return null;
  const raw = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
  const out = Uint8Array.from(raw, (c) => c.charCodeAt(0));
  return out.length === bytes && toB64u(out) === s ? out : null;
}

export { newCallId } from '../call-ids';

// ── What travels in the chat ─────────────────────────────────────────────────
export interface OfferSeal { flags: number; fingerprint: Uint8Array; secret: Uint8Array; pub: Uint8Array }
const OFFER_BYTES = 2 + 32 + 32 + HYBRID_PUB_BYTES;
const ANSWER_BYTES = 2 + 32;
/** Lengths of the last field of a v2 offer and of a v2 answer (lib/calls/signals.ts). */
export const OFFER_SEAL_CHARS = Math.ceil((OFFER_BYTES * 8) / 6);
export const ANSWER_SEAL_CHARS = Math.ceil((ANSWER_BYTES * 8) / 6);

export const encodeOfferSeal = (o: OfferSeal) => toB64u(join(Uint8Array.of(VERSION, o.flags), o.fingerprint, o.secret, o.pub));
/** Null for anything else, a later version included: the call then goes on as one without it. */
export function decodeOfferSeal(text: unknown): OfferSeal | null {
  const b = fromB64u(text, OFFER_BYTES);
  if (!b || b[0] !== VERSION) return null;
  return { flags: b[1], fingerprint: b.slice(2, 34), secret: b.slice(34, 66), pub: b.slice(66) };
}
export const encodeAnswerSeal = (a: { flags: number; fingerprint: Uint8Array }) => toB64u(join(Uint8Array.of(VERSION, a.flags), a.fingerprint));
export function decodeAnswerSeal(text: unknown): { flags: number; fingerprint: Uint8Array } | null {
  const b = fromB64u(text, ANSWER_BYTES);
  return b && b[0] === VERSION ? { flags: b[1], fingerprint: b.slice(2) } : null;
}

// ── What travels on the connection ───────────────────────────────────────────
export type SealMessage = { t: 'seal'; call: string; flags: number; enc: Uint8Array; box: Uint8Array; mac: Uint8Array } | { t: 'seal-ok'; call: string; mac: Uint8Array } | { t: 'seal-off'; call: string };
const BOX_BYTES = 12 + 32 + 16;
const MAX_TEXT = 4096;

export function writeSealMessage(m: SealMessage): string {
  if (m.t === 'seal-off') return JSON.stringify({ hl: 1, t: 'seal-off', call: m.call });
  return JSON.stringify(m.t === 'seal'
    ? { hl: 1, t: 'seal', call: m.call, f: m.flags, enc: toB64u(m.enc), box: toB64u(m.box), mac: toB64u(m.mac) }
    : { hl: 1, t: 'seal-ok', call: m.call, mac: toB64u(m.mac) });
}
/** `false`: not one of these messages. `null`: it says it is, and it is broken. */
export function readSealMessage(text: unknown): SealMessage | null | false {
  if (typeof text !== 'string' || text.length > MAX_TEXT) return false;
  let m: any;
  try { m = JSON.parse(text); } catch { return false; }
  if (!m || typeof m !== 'object' || (m.t !== 'seal' && m.t !== 'seal-ok' && m.t !== 'seal-off')) return false;
  if (m.t === 'seal-off') return m.hl === 1 && typeof m.call === 'string' ? { t: 'seal-off', call: m.call } : null;
  const mac = fromB64u(m.mac, 32);
  if (m.hl !== 1 || typeof m.call !== 'string' || !mac) return null;
  if (m.t === 'seal-ok') return { t: 'seal-ok', call: m.call, mac };
  const e = fromB64u(m.enc, HYBRID_ENC_BYTES); const box = fromB64u(m.box, BOX_BYTES);
  return e && box && Number.isInteger(m.f) && m.f >= 0 && m.f < 256 ? { t: 'seal', call: m.call, flags: m.f, enc: e, box, mac } : null;
}

// ── The keys ─────────────────────────────────────────────────────────────────
export interface CallKeys {
  /** Base keys of SFrame, one for each direction. */
  fromCaller: Uint8Array;
  fromCallee: Uint8Array;
  proofOfCallee: Uint8Array;
  proofOfCaller: Uint8Array;
}

async function context(callId: string, offer: OfferSeal, flagsB: number, fb: Uint8Array): Promise<string> {
  const id = enc(callId);
  return hex(await sha256(join(enc(SCHEME), new Uint8Array(1), Uint8Array.of(id.length), id, Uint8Array.of(offer.flags, flagsB), offer.fingerprint, fb, await sha256(offer.pub))));
}

async function schedule(ctx: string, secret: Uint8Array, m: Uint8Array, e: Uint8Array, box: Uint8Array): Promise<CallKeys> {
  const all = await sha256(join(enc(SCHEME), new Uint8Array(1), enc(ctx), e, box));
  const ikm = join(secret, m);
  const root = await crypto.subtle.importKey('raw', ikm as BufferSource, 'HKDF', false, ['deriveBits']);
  ikm.fill(0);
  const out = async (label: string, bytes: number) => new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-512', salt: all as BufferSource, info: enc(`${SCHEME} ${label}`) }, root, bytes * 8));
  const proof = async (who: string) => {
    const k = await crypto.subtle.importKey('raw', (await out(`proof of the ${who}`, 32)) as BufferSource, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    return new Uint8Array(await crypto.subtle.sign('HMAC', k, all as BufferSource));
  };
  const [fromCaller, fromCallee, proofOfCallee, proofOfCaller] = await Promise.all([out('media from the caller', 64), out('media from the callee', 64), proof('callee'), proof('caller')]);
  return { fromCaller, fromCallee, proofOfCallee, proofOfCaller };
}

/** The caller, before the offer leaves. */
export async function callerStart(fingerprint: Uint8Array, flags: number): Promise<{ offer: OfferSeal; pair: HybridKeyPair }> {
  const pair = await newHybridKeyPair();
  return { offer: { flags, fingerprint, secret: random(32), pub: pair.pub }, pair };
}

/** The callee, with the offer from the chat and its own certificate. */
export async function calleeAgree(callId: string, offer: OfferSeal, fb: Uint8Array, flags: number): Promise<{ message: SealMessage; keys: CallKeys }> {
  const ctx = await context(callId, offer, flags, fb);
  const { key, enc: e } = await hybridSend(SCHEME, offer.pub, ctx);
  const m = random(32);
  const { iv, ct } = await sealBytes(key, `${SCHEME} box`, m);
  const box = join(iv, ct);
  const keys = await schedule(ctx, offer.secret, m, e, box);
  m.fill(0);
  return { message: { t: 'seal', call: callId, flags, enc: e, box, mac: keys.proofOfCallee }, keys };
}

/** The caller, with the callee's message and the certificate it sees at the other end. Null: the proof is wrong. */
export async function callerAgree(callId: string, offer: OfferSeal, pair: HybridKeyPair, seen: Uint8Array, msg: Extract<SealMessage, { t: 'seal' }>): Promise<CallKeys | null> {
  try {
    const ctx = await context(callId, offer, msg.flags, seen);
    const key = await hybridReceive(SCHEME, pair, msg.enc, ctx);
    const m = await openSealed(key, `${SCHEME} box`, msg.box.slice(0, 12), msg.box.slice(12));
    const keys = await schedule(ctx, offer.secret, m, msg.enc, msg.box);
    m.fill(0);
    return sameBytes(keys.proofOfCallee, msg.mac) ? keys : null;
  } catch { return null; }
}
