/**
 * Add a device to a passkey account (29 Nov 2026).
 *
 * A passkey account's root is the PRF output of the passkey that created it (lib/g8/passkeyAccount.ts).
 * A passkey made with Windows Hello, or kept in a password manager this phone does not use, does not
 * exist on this iPhone, so Face ID here cannot give that root: the sign-in stopped at "The passkey
 * request was closed". This module moves the root from a device that has it to a new passkey on this
 * one, and the server never sees it:
 *
 *   new device  creates its own passkey (Face ID) and a one-time key (P-256 and X-Wing,
 *               lib/crypto/hybrid-seal.ts); sends only the public part.
 *   old device  shows the pairing code (50 bits of a slow hash of that public key); the person checks it
 *               is the code on the new device, confirms with the old passkey, and the root is sealed to
 *               the public key (both agreements → HKDF-SHA-256 → AES-256-GCM).
 *   new device  opens the root and wraps it under its own passkey's PRF (HKDF → AES-256-GCM). The wrapped
 *               record stays on the device and, as ciphertext, on the server (/api/auth/device-key/record),
 *               so it survives Safari clearing site data.
 *
 * The pairing code stops a relay that swaps the public key. Until 24 Dec 2026 it was one SHA-256, so a
 * relay with rented GPUs could have looked for another key with the same 50 bits inside the fifteen
 * minutes a request lives. Each guess now costs 200,000 HMACs. The additional data binds each
 * ciphertext to its request, account and credential, so a record moved elsewhere does not open.
 *
 * v2 (24 Dec 2026): the root travelled under ECDH on P-256 alone, and a recording of it would open on
 * the day P-256 falls. v1 is not accepted any more: a request lives fifteen minutes, so there is nothing
 * to migrate, and a fallback would be the way to force the weaker one.
 */

import {
  HYBRID_ENC_RE, HYBRID_PUB_RE, hybridReceive, hybridSend, newHybridKeyPair, openSealed, sealBytes, type HybridKeyPair,
} from '@/lib/crypto/hybrid-seal';

export const DEVICE_ADD_SCHEME = 'hl/g8/device-add/v2';
export const DEVICE_WRAP_SCHEME = 'hl/g8/device-wrap/v1';
const enc = (s: string) => new TextEncoder().encode(s);
const ab = (u: Uint8Array): ArrayBuffer => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength) as ArrayBuffer;

export function b64u(u: Uint8Array | ArrayBuffer): string {
  const b = u instanceof Uint8Array ? u : new Uint8Array(u);
  let s = '';
  for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function fromB64u(s: string): Uint8Array {
  if (!/^[A-Za-z0-9_-]*$/.test(s)) throw new Error('BAD_ENCODING');
  const t = s.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(t + '==='.slice((t.length + 3) % 4));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** The one-time public key of the new device, base64url (lib/crypto/hybrid-seal.ts). */
export const DEVICE_PUB_RE = HYBRID_PUB_RE;

export type DeviceKeyPair = HybridKeyPair;

/** The new device's one-time key. It lives in memory only. */
export const newDeviceKeyPair = (): Promise<DeviceKeyPair> => newHybridKeyPair();

const CROCKFORD = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

const CODE_ROUNDS = 200_000;

/** The code both screens show: 10 characters (50 bits) of PBKDF2 over the new device's whole public key. */
export async function pairingCode(pub: Uint8Array): Promise<string> {
  const key = await crypto.subtle.importKey('raw', ab(pub), 'PBKDF2', false, ['deriveBits']);
  const h = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: ab(enc(DEVICE_ADD_SCHEME + '/code')), iterations: CODE_ROUNDS }, key, 56));
  let bits = 0n;
  for (let i = 0; i < 7; i++) bits = (bits << 8n) | BigInt(h[i]);
  bits >>= 6n; // 56 → 50 bits
  let out = '';
  for (let i = 9; i >= 0; i--) out += CROCKFORD[Number((bits >> BigInt(i * 5)) & 31n)];
  return out.slice(0, 5) + '-' + out.slice(5);
}

export interface RequestContext { id: string; wallet: string }
/** enc: the sender's half of the agreement. xiv / xct: an optional second message on the same channel (the identity card, as JSON). */
export interface SealedRoot { v: 2; enc: string; iv: string; ct: string; xiv?: string; xct?: string }
const addAad = (c: RequestContext) => `${DEVICE_ADD_SCHEME}|${c.id}|${c.wallet.toLowerCase()}`;
const extraAad = (c: RequestContext) => `${addAad(c)}|extra`;
const MAX_EXTRA = 2048;

function checkRoot(root: Uint8Array) {
  if (!(root instanceof Uint8Array) || root.length < 32 || root.length > 64) throw new Error('BAD_ROOT');
}

/**
 * Old device: seals the account root to the new device's public key. extra (at most 2 KB) travels on
 * the same channel under its own nonce and additional data: the identity card, so the new device
 * shows the same card (it is kept encrypted on each device only, never on the server).
 */
export async function sealRoot(root: Uint8Array, devicePub: Uint8Array, ctx: RequestContext, extra?: Uint8Array): Promise<SealedRoot> {
  checkRoot(root);
  const ch = await hybridSend(DEVICE_ADD_SCHEME, devicePub, addAad(ctx));
  const box = await sealBytes(ch.key, addAad(ctx), root);
  const out: SealedRoot = { v: 2, enc: b64u(ch.enc), iv: b64u(box.iv), ct: b64u(box.ct) };
  if (extra && extra.length > 0 && extra.length <= MAX_EXTRA) {
    const x = await sealBytes(ch.key, extraAad(ctx), extra);
    out.xiv = b64u(x.iv);
    out.xct = b64u(x.ct);
  }
  return out;
}

/** The channel of one answer. Only v2: an answer in any other format is refused, never retried in an older one. */
async function answerKey(kp: DeviceKeyPair, sealed: SealedRoot, ctx: RequestContext): Promise<CryptoKey> {
  if (sealed?.v !== 2 || typeof sealed.enc !== 'string' || !HYBRID_ENC_RE.test(sealed.enc)) throw new Error('BAD_ANSWER');
  return hybridReceive(DEVICE_ADD_SCHEME, kp, fromB64u(sealed.enc), addAad(ctx));
}

/** New device: the second message, if the old device sent one; null when absent or not genuine. */
export async function openExtra(kp: DeviceKeyPair, sealed: SealedRoot, ctx: RequestContext): Promise<Uint8Array | null> {
  if (!sealed.xiv || !sealed.xct) return null;
  try {
    return await openSealed(await answerKey(kp, sealed, ctx), extraAad(ctx), fromB64u(sealed.xiv), fromB64u(sealed.xct));
  } catch { return null; }
}

/* ── Link a phone from the computer (QR) ──
 * The computer shows https://<site>/connect#link=<id>.<secret>. The fragment never reaches the server
 * in a page load; the phone sends it once to /api/auth/device-key/request, which opens a request for
 * the computer's account. The computer still shows the pairing code and asks for its passkey before
 * the root leaves it, so a photographed code alone opens nothing. */
export const INVITE_RE = /^dki-[0-9a-f]{32}\.[A-Za-z0-9_-]{43}$/;

/** The invite in a scanned code or in this page's address, if any. Only links to this site count. */
export function inviteFrom(text: string, origin: string = typeof location !== 'undefined' ? location.origin : ''): string | null {
  const raw = String(text || '').trim();
  let hash = '';
  if (raw.startsWith('#')) hash = raw;
  else {
    try {
      const u = new URL(raw);
      const o = new URL(origin || u.origin);
      const same = u.host === o.host || (u.hostname.replace(/^www\./, '') === o.hostname.replace(/^www\./, '') && u.protocol === o.protocol);
      if (!same || u.pathname.replace(/\/+$/, '') !== '/connect') return null;
      hash = u.hash;
    } catch { return null; }
  }
  const v = new URLSearchParams(hash.replace(/^#/, '')).get('link') || '';
  return INVITE_RE.test(v) ? v : null;
}

/** New device: opens what the old device sealed. Fails on any other key, request or account. */
export async function openRoot(kp: DeviceKeyPair, sealed: SealedRoot, ctx: RequestContext): Promise<Uint8Array> {
  const root = await openSealed(await answerKey(kp, sealed, ctx), addAad(ctx), fromB64u(sealed.iv), fromB64u(sealed.ct));
  checkRoot(root);
  return root;
}

/** The root wrapped under one passkey's PRF. Holds no secret; the server cannot open it. */
export interface DeviceRecord { v: 1; credentialId: string; wallet: string; iv: string; ct: string }

async function wrapKey(prf: Uint8Array): Promise<CryptoKey> {
  if (prf.length < 32) throw new Error('NO_PRF');
  const ikm = await crypto.subtle.importKey('raw', ab(prf), 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: ab(enc(DEVICE_WRAP_SCHEME)), info: ab(enc(DEVICE_WRAP_SCHEME + '|aes')) },
    ikm, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'],
  );
}
const wrapAad = (credentialId: string, wallet: string) => enc(`${DEVICE_WRAP_SCHEME}|${credentialId}|${wallet.toLowerCase()}`);

export async function wrapRoot(prf: Uint8Array, root: Uint8Array, credentialId: string, wallet: string): Promise<DeviceRecord> {
  checkRoot(root);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: ab(iv), additionalData: ab(wrapAad(credentialId, wallet)) }, await wrapKey(prf), ab(root)));
  return { v: 1, credentialId, wallet: wallet.toLowerCase(), iv: b64u(iv), ct: b64u(ct) };
}

export async function unwrapRoot(prf: Uint8Array, rec: DeviceRecord): Promise<Uint8Array> {
  const root = new Uint8Array(await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: ab(fromB64u(rec.iv)), additionalData: ab(wrapAad(rec.credentialId, rec.wallet)) },
    await wrapKey(prf), ab(fromB64u(rec.ct)),
  ));
  checkRoot(root);
  return root;
}

export function isDeviceRecord(x: unknown): x is DeviceRecord {
  const r = x as DeviceRecord;
  return !!r && r.v === 1 && typeof r.credentialId === 'string' && /^0x[0-9a-f]{40}$/.test(String(r.wallet))
    && typeof r.iv === 'string' && typeof r.ct === 'string';
}

/* ── records kept on this device (localStorage), by credential id ── */
const LOCAL_KEY = 'hl.g8.device-records.v1';
type Store = Pick<Storage, 'getItem' | 'setItem'>;
const defaultStore = (): Store | undefined => (typeof window !== 'undefined' ? window.localStorage : undefined);

export function localDeviceRecord(credentialId: string, s: Store | undefined = defaultStore()): DeviceRecord | null {
  try {
    const all = JSON.parse(s?.getItem(LOCAL_KEY) || '{}');
    const r = all?.[credentialId];
    return isDeviceRecord(r) && r.credentialId === credentialId ? r : null;
  } catch { return null; }
}

export function saveLocalDeviceRecord(rec: DeviceRecord, s: Store | undefined = defaultStore()): void {
  try {
    const all = JSON.parse(s?.getItem(LOCAL_KEY) || '{}') || {};
    all[rec.credentialId] = rec;
    s?.setItem(LOCAL_KEY, JSON.stringify(all));
  } catch { /* storage unavailable: the server copy still opens it */ }
}

/** A short name for this device, shown on the other one ("iPhone", "Windows computer"). */
export function deviceLabel(ua: string = typeof navigator !== 'undefined' ? navigator.userAgent : ''): string {
  if (/iPhone/.test(ua)) return 'iPhone';
  if (/iPad/.test(ua) || (/Macintosh/.test(ua) && typeof navigator !== 'undefined' && (navigator as any).maxTouchPoints > 1)) return 'iPad';
  if (/Android/.test(ua)) return 'Android phone';
  if (/Macintosh|Mac OS X/.test(ua)) return 'Mac';
  if (/Windows/.test(ua)) return 'Windows computer';
  if (/Linux/.test(ua)) return 'Linux computer';
  return 'New device';
}
