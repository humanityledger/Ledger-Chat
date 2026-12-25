/**
 * lib/document/reading.ts: what the phone read from the chip, on its way to our server.
 *
 * Cloudflare ends the TLS of ledgerchat.org, so without this it would see names and document numbers. The reading is
 * sealed to a key of our server (lib/crypto/hybrid-seal.ts: X-Wing and P-256 together), for one request and one
 * account, and padded, because its length alone would say which country the document is from.
 *
 * The key must be known to the app beforehand (deployments/document-seal-keys.json): one that arrives with the
 * request could be anybody's. That holds in an installed app. A web page comes through Cloudflare itself, so there
 * the list protects nothing, and reading a chip is not offered.
 */
import { HYBRID_ENC_BYTES, HYBRID_PUB_BYTES, hybridReceive, hybridSend, openSealed, sealBytes, type HybridKeyPair } from '@/lib/crypto/hybrid-seal';
import type { DocumentReading } from './verify';

export const READING_SCHEME = 'hl/document/reading/v1';
const PADS = [16_384, 32_768, 65_536, 131_072];

/** One entry of the list the app carries. */
export interface SealKeyEntry { id: string; pub: string; expires: string }
export interface SealedReading { v: 1; nonce: string; key: string; enc: string; iv: string; ct: string }

const b64 = (b: Uint8Array) => Buffer.from(b).toString('base64url');
const unb64 = (s: unknown, max: number): Uint8Array => {
  if (typeof s !== 'string' || s.length > Math.ceil((max * 4) / 3) || !/^[A-Za-z0-9_-]*$/.test(s)) throw new Error('BAD_READING');
  const b = Buffer.from(s, 'base64url');
  if (b.toString('base64url') !== s) throw new Error('BAD_READING'); // one spelling for one value
  return new Uint8Array(b);
};
const contextOf = (nonce: string, wallet: string, key: string) => `${nonce}|${wallet.toLowerCase()}|${key}`;

export async function sealKeyId(pub: Uint8Array): Promise<string> {
  return Buffer.from(await crypto.subtle.digest('SHA-256', pub.slice().buffer as ArrayBuffer)).toString('hex');
}

/** In the app. `offered` is the id the server asked for; its key comes from the app's own list or not at all. */
export async function sealReading(r: DocumentReading, to: { offered: string; known: readonly SealKeyEntry[]; nonce: string; wallet: string; now: Date }): Promise<SealedReading> {
  const k = to.known.find((x) => x.id === to.offered);
  if (!k || !(Date.parse(k.expires) > to.now.getTime())) throw new Error('UNKNOWN_SERVER_KEY');
  const pub = unb64(k.pub, HYBRID_PUB_BYTES);
  if ((await sealKeyId(pub)) !== k.id) throw new Error('UNKNOWN_SERVER_KEY');
  const part = (b: Uint8Array | null) => (b ? b64(b) : null);
  const text = JSON.stringify({ sod: b64(r.sod), dg1: b64(r.dg1), dg14: part(r.dg14), dg15: part(r.dg15), chipSignature: part(r.chipSignature) });
  const size = PADS.find((n) => n >= text.length);
  if (!size) throw new Error('TOO_LARGE');
  const context = contextOf(to.nonce, to.wallet, k.id);
  const { key, enc } = await hybridSend(READING_SCHEME, pub, context);
  const { iv, ct } = await sealBytes(key, context, new TextEncoder().encode(text.padEnd(size, ' ')));
  return { v: 1, nonce: to.nonce, key: k.id, enc: b64(enc), iv: b64(iv), ct: b64(ct) };
}

/** On the server. Throws one word and never what it read. */
export async function openReading(s: SealedReading, kp: HybridKeyPair, id: string, wallet: string): Promise<DocumentReading> {
  try {
    if (s.v !== 1 || s.key !== id) throw new Error();
    const context = contextOf(s.nonce, wallet, id);
    const key = await hybridReceive(READING_SCHEME, kp, unb64(s.enc, HYBRID_ENC_BYTES), context);
    const plain = await openSealed(key, context, unb64(s.iv, 12), unb64(s.ct, PADS[PADS.length - 1] + 16));
    if (!PADS.includes(plain.length)) throw new Error();
    const o = JSON.parse(new TextDecoder().decode(plain)) as Record<keyof DocumentReading, unknown>;
    plain.fill(0);
    const part = (v: unknown) => (v === null ? null : unb64(v, PADS[PADS.length - 1]));
    return { sod: unb64(o.sod, PADS[3]), dg1: unb64(o.dg1, PADS[3]), dg14: part(o.dg14), dg15: part(o.dg15), chipSignature: part(o.chipSignature) };
  } catch {
    throw new Error('BAD_READING');
  }
}
