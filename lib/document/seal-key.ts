/**
 * lib/document/seal-key.ts (server only): the key that opens the readings, from DOCUMENT_SEAL_KEY.
 *
 *   v1.<last day, YYYY-MM-DD>.<64 bytes, base64url: the P-256 private key, then the X-Wing seed>
 *
 * Made with scripts/document/new-seal-key.ts, which prints the public half for deployments/document-seal-keys.json.
 * Replace it every three months: whoever obtains it could open readings recorded while it was in use.
 */
import { createECDH, createHash } from 'node:crypto';
import { getXWing } from '@/lib/crypto/pq-envelope/runtime';
import type { HybridKeyPair } from '@/lib/crypto/hybrid-seal';

export interface SealKey { id: string; pub: Uint8Array; expires: string; pair: HybridKeyPair }

export async function readSealKey(value: string | undefined, now: Date): Promise<SealKey | null> {
  const m = /^v1\.(\d{4}-\d{2}-\d{2})\.([A-Za-z0-9_-]{86})$/.exec(String(value ?? '').trim());
  if (!m || !(Date.parse(m[1]) > now.getTime())) return null;
  const secret = Buffer.from(m[2], 'base64url');
  try {
    const ec = createECDH('prime256v1');
    ec.setPrivateKey(secret.subarray(0, 32)); // throws for a number that is not a key of the curve
    const point = ec.getPublicKey();
    const jwk = { kty: 'EC', crv: 'P-256', d: secret.subarray(0, 32).toString('base64url'), x: point.subarray(1, 33).toString('base64url'), y: point.subarray(33).toString('base64url') };
    const p256 = await crypto.subtle.importKey('jwk', jwk, { name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']);
    const seed = new Uint8Array(secret.subarray(32));
    const pub = new Uint8Array(Buffer.concat([point, getXWing().keygen(seed).publicKey]));
    return { id: createHash('sha256').update(pub).digest('hex'), pub, expires: m[1], pair: { p256, seed, pub } };
  } catch {
    return null;
  } finally {
    secret.fill(0);
  }
}

let cached: { value: string; key: Promise<SealKey | null> } | null = null;
export async function documentSealKey(now = new Date()): Promise<SealKey | null> {
  const value = process.env.DOCUMENT_SEAL_KEY ?? '';
  if (cached?.value !== value) cached = { value, key: readSealKey(value, now) };
  const k = await cached.key;
  return k && Date.parse(k.expires) > now.getTime() ? k : null;
}
