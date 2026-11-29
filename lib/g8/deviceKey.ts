/**
 * Add a device to a passkey account (29 Nov 2026).
 *
 * A passkey account's root is the PRF output of the passkey that created it (lib/g8/passkeyAccount.ts).
 * A passkey made with Windows Hello, or kept in a password manager this phone does not use, does not
 * exist on this iPhone, so Face ID here cannot give that root: the sign-in stopped at "The passkey
 * request was closed". This module moves the root from a device that has it to a new passkey on this
 * one, and the server never sees it:
 *
 *   new device  creates its own passkey (Face ID) and an ephemeral P-256 key; sends only the public key.
 *   old device  shows the pairing code (SHA-256 of that public key, 50 bits); the person checks it is the
 *               code on the new device, confirms with the old passkey, and the root is sealed to the
 *               public key (ECDH → HKDF-SHA-256 → AES-256-GCM).
 *   new device  opens the root and wraps it under its own passkey's PRF (HKDF → AES-256-GCM). The wrapped
 *               record stays on the device and, as ciphertext, on the server (/api/auth/device-key/record),
 *               so it survives Safari clearing site data.
 *
 * The pairing code stops a relay that swaps the public key: finding another key with the same 50-bit
 * code inside the fifteen minutes a request lives is not feasible. The additional data binds each
 * ciphertext to its request, account and credential, so a record moved elsewhere does not open.
 *
 * Pure WebCrypto, no imports: the same code runs in the browser and in the unit tests.
 */

export const DEVICE_ADD_SCHEME = 'hl/g8/device-add/v1';
export const DEVICE_WRAP_SCHEME = 'hl/g8/device-wrap/v1';
const P256 = { name: 'ECDH', namedCurve: 'P-256' } as const;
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

/** An uncompressed P-256 public key, base64url: 65 bytes → 87 characters. */
export const DEVICE_PUB_RE = /^[A-Za-z0-9_-]{87}$/;

export interface DeviceKeyPair { privateKey: CryptoKey; pub: Uint8Array }

/** The new device's ephemeral key. The private half cannot be exported and lives in memory only. */
export async function newDeviceKeyPair(): Promise<DeviceKeyPair> {
  const kp = (await crypto.subtle.generateKey(P256, false, ['deriveBits'])) as CryptoKeyPair;
  return { privateKey: kp.privateKey, pub: new Uint8Array(await crypto.subtle.exportKey('raw', kp.publicKey)) };
}

const CROCKFORD = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

/** The code both screens show: 10 characters (50 bits) of SHA-256 over the new device's public key. */
export async function pairingCode(pub: Uint8Array): Promise<string> {
  const tag = enc(DEVICE_ADD_SCHEME + '/code|');
  const msg = new Uint8Array(tag.length + pub.length);
  msg.set(tag);
  msg.set(pub, tag.length);
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', ab(msg)));
  let bits = 0n;
  for (let i = 0; i < 7; i++) bits = (bits << 8n) | BigInt(h[i]);
  bits >>= 6n; // 56 → 50 bits
  let out = '';
  for (let i = 9; i >= 0; i--) out += CROCKFORD[Number((bits >> BigInt(i * 5)) & 31n)];
  return out.slice(0, 5) + '-' + out.slice(5);
}

async function channelKey(priv: CryptoKey, peerPub: Uint8Array, devicePub: Uint8Array, ephPub: Uint8Array): Promise<CryptoKey> {
  const peer = await crypto.subtle.importKey('raw', ab(peerPub), P256, false, []);
  const shared = await crypto.subtle.deriveBits({ name: 'ECDH', public: peer }, priv, 256);
  const ikm = await crypto.subtle.importKey('raw', shared, 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: ab(enc(DEVICE_ADD_SCHEME)), info: ab(enc(`${DEVICE_ADD_SCHEME}|${b64u(devicePub)}|${b64u(ephPub)}`)) },
    ikm, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'],
  );
}

export interface RequestContext { id: string; wallet: string }
/** xiv / xct: an optional second message on the same channel (the identity card, as JSON). */
export interface SealedRoot { ephPub: string; iv: string; ct: string; xiv?: string; xct?: string }
const addAad = (c: RequestContext) => enc(`${DEVICE_ADD_SCHEME}|${c.id}|${c.wallet.toLowerCase()}`);
const extraAad = (c: RequestContext) => enc(`${DEVICE_ADD_SCHEME}|${c.id}|${c.wallet.toLowerCase()}|extra`);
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
  if (devicePub.length !== 65 || devicePub[0] !== 4) throw new Error('BAD_DEVICE_KEY');
  const eph = (await crypto.subtle.generateKey(P256, false, ['deriveBits'])) as CryptoKeyPair;
  const ephPub = new Uint8Array(await crypto.subtle.exportKey('raw', eph.publicKey));
  const key = await channelKey(eph.privateKey, devicePub, devicePub, ephPub);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: ab(iv), additionalData: ab(addAad(ctx)) }, key, ab(root)));
  const out: SealedRoot = { ephPub: b64u(ephPub), iv: b64u(iv), ct: b64u(ct) };
  if (extra && extra.length > 0 && extra.length <= MAX_EXTRA) {
    const xiv = crypto.getRandomValues(new Uint8Array(12));
    const xct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: ab(xiv), additionalData: ab(extraAad(ctx)) }, key, ab(extra)));
    out.xiv = b64u(xiv);
    out.xct = b64u(xct);
  }
  return out;
}

/** New device: the second message, if the old device sent one; null when absent or not genuine. */
export async function openExtra(kp: DeviceKeyPair, sealed: SealedRoot, ctx: RequestContext): Promise<Uint8Array | null> {
  if (!sealed.xiv || !sealed.xct) return null;
  try {
    const ephPub = fromB64u(sealed.ephPub);
    const key = await channelKey(kp.privateKey, ephPub, kp.pub, ephPub);
    return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: ab(fromB64u(sealed.xiv)), additionalData: ab(extraAad(ctx)) }, key, ab(fromB64u(sealed.xct))));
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
  const ephPub = fromB64u(sealed.ephPub);
  const key = await channelKey(kp.privateKey, ephPub, kp.pub, ephPub);
  const root = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: ab(fromB64u(sealed.iv)), additionalData: ab(addAad(ctx)) }, key, ab(fromB64u(sealed.ct))));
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
