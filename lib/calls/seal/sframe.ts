/**
 * lib/calls/seal/sframe.ts: SFrame (RFC 9605), the format in which each piece of voice and picture is
 * sealed between the two devices of a call. 26 Dec 2026.
 *
 * Suite 0x0005, AES_256_GCM_SHA512_128, checked against the official vectors
 * (test/unit/calls/seal/sframe.test.ts). WebCrypto does the encryption; this file does the header,
 * the key schedule and the nonce.
 *
 *   sealed = header || AES-256-GCM(key, nonce = salt XOR counter, aad = header || metadata, frame)
 *
 * A key id (KID) belongs to one stream of one sender: each microphone, camera or screen that is attached
 * to a connection takes the next number (lib/calls/seal/session.ts), and its counter starts at 0. The key
 * is derived from the KID, so no key ever meets the same counter twice, not even after a change of network.
 */
export const SUITE = 0x0005;
export const TAG_BYTES = 16;
/** A KID this large never comes from this app: 1,024 streams in one call. */
export const MAX_KID = 1023;
/** The counter stops far below the limit of AES-GCM (2^32 pieces for one key). */
export const MAX_COUNTER = 2 ** 32 - 1;

const enc = new TextEncoder();
const KEY_LABEL = enc.encode('SFrame 1.0 Secret key ');
const SALT_LABEL = enc.encode('SFrame 1.0 Secret salt ');

function be(value: number): Uint8Array {
  const out: number[] = [];
  for (let v = value; v > 0; v = Math.floor(v / 256)) out.unshift(v % 256);
  return Uint8Array.from(out.length ? out : [0]);
}
function be8(value: number): Uint8Array {
  const out = new Uint8Array(8);
  new DataView(out.buffer).setBigUint64(0, BigInt(value));
  return out;
}

/** RFC 9605 section 4.3: one byte, then the KID and the counter when they do not fit in three bits. */
export function encodeHeader(kid: number, ctr: number): Uint8Array {
  const k = kid < 8 ? null : be(kid); const c = ctr < 8 ? null : be(ctr);
  const config = (k ? 0x80 | ((k.length - 1) << 4) : kid << 4) | (c ? 0x08 | (c.length - 1) : ctr);
  const out = new Uint8Array(1 + (k?.length ?? 0) + (c?.length ?? 0));
  out[0] = config;
  if (k) out.set(k, 1);
  if (c) out.set(c, 1 + (k?.length ?? 0));
  return out;
}

/** The header at the start of `data`, or null when it is cut short, not in its shortest form, or beyond what we use. */
export function decodeHeader(data: Uint8Array): { kid: number; ctr: number; length: number } | null {
  if (!data.length) return null;
  const b = data[0]; let at = 1;
  const read = (long: boolean, low: number): number | null => {
    if (!long) return low;
    const n = low + 1;
    if (at + n > data.length) return null;
    let v = 0;
    for (let i = 0; i < n; i++) { v = v * 256 + data[at + i]; if (v > Number.MAX_SAFE_INTEGER) return null; }
    if (v < 8 || (n > 1 && data[at] === 0)) return null;
    at += n;
    return v;
  };
  const kid = read((b & 0x80) !== 0, (b >> 4) & 7); if (kid === null) return null;
  const ctr = read((b & 0x08) !== 0, b & 7); if (ctr === null) return null;
  return { kid, ctr, length: at };
}

async function hkdfSha512(ikm: Uint8Array, info: Uint8Array, bytes: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey('raw', ikm as BufferSource, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-512', salt: new Uint8Array(0), info: info as BufferSource }, key, bytes * 8));
}
const join = (...p: Uint8Array[]) => { const out = new Uint8Array(p.reduce((n, x) => n + x.length, 0)); let at = 0; for (const x of p) { out.set(x, at); at += x.length; } return out; };

export interface StreamKey { kid: number; key: CryptoKey; salt: Uint8Array }

/** RFC 9605 section 4.4.2: the key and salt of one KID. */
export async function streamKey(baseKey: Uint8Array, kid: number, usages: KeyUsage[]): Promise<StreamKey> {
  const tail = join(be8(kid), Uint8Array.of(SUITE >> 8, SUITE & 255));
  const [raw, salt] = await Promise.all([hkdfSha512(baseKey, join(KEY_LABEL, tail), 32), hkdfSha512(baseKey, join(SALT_LABEL, tail), 12)]);
  const key = await crypto.subtle.importKey('raw', raw as BufferSource, 'AES-GCM', false, usages);
  raw.fill(0);
  return { kid, key, salt };
}

function nonce(salt: Uint8Array, ctr: number): Uint8Array {
  const n = Uint8Array.from(salt); const c = be8(ctr);
  for (let i = 0; i < 8; i++) n[4 + i] ^= c[i];
  return n;
}

export async function sealFrame(k: StreamKey, ctr: number, metadata: Uint8Array, frame: Uint8Array): Promise<Uint8Array> {
  if (!Number.isInteger(ctr) || ctr < 0 || ctr > MAX_COUNTER) throw new Error('SEAL_COUNTER');
  const header = encodeHeader(k.kid, ctr);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce(k.salt, ctr) as BufferSource, additionalData: join(header, metadata) as BufferSource, tagLength: TAG_BYTES * 8 }, k.key, frame as BufferSource));
  return join(header, ct);
}

/** The frame, or null when it is not one sealed with these keys. `keyOf` gives the key of a KID. */
export async function openFrame(keyOf: (kid: number) => Promise<StreamKey> | StreamKey, metadata: Uint8Array, sealed: Uint8Array): Promise<Uint8Array | null> {
  const h = decodeHeader(sealed);
  if (!h || h.kid > MAX_KID || h.ctr > MAX_COUNTER || sealed.length < h.length + TAG_BYTES) return null;
  const k = await keyOf(h.kid);
  try {
    return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: nonce(k.salt, h.ctr) as BufferSource, additionalData: join(sealed.subarray(0, h.length), metadata) as BufferSource, tagLength: TAG_BYTES * 8 }, k.key, sealed.subarray(h.length) as BufferSource));
  } catch { return null; }
}
