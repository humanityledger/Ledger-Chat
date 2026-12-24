/**
 * lib/crypto/server-keys.ts: how an app knows that a post-quantum key is of our server (§Q4). NOT CONNECTED: there is no
 * root yet, because it is made by the operator, off line (scripts/security/server-root.mjs), and the list of roots is empty.
 *
 *   root          SLH-DSA-SHA2-256s (FIPS 205). Only hashes: it stands even if the lattices of ML-DSA fall. It signs nothing
 *                 but certificates and never touches a connected machine. The app carries its public half.
 *   certificate   this ML-DSA-87 key, for this one use, between these two days.
 *   statement     signed by that key, with the use as FIPS 204 context.
 *
 * Two families of mathematics have to fail before somebody can speak for the server.
 */
const enc = (s: string) => new TextEncoder().encode(s);
const unb64u = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
export const SERVER_CERT_SCHEME = 'hl/server-cert/v1';
const SIZE = { root: 64, rootSignature: 29_792, key: 2592, signature: 4627 };
const DAY = /^\d{4}-\d{2}-\d{2}$/;
/** A certificate lasts at most this long: a stolen key stops being good by itself. */
export const MAX_DAYS = 100;

export type ServerKeyUse = 'same-person';
export interface ServerCertificate { v: 1; use: ServerKeyUse; from: string; to: string; key: string; sig: string }
export interface ServerRoots { version: 1; roots: { key: string; added: string }[] }

const slh = async () => (await import('@noble/post-quantum/slh-dsa.js')).slh_dsa_sha2_256s;
const mldsa = async () => (await import('@noble/post-quantum/ml-dsa.js')).ml_dsa87;

/** What the root signs. Every field is in it and none can hold the separator. */
export function certificateText(c: Pick<ServerCertificate, 'use' | 'from' | 'to' | 'key'>): string {
  if (!/^[a-z-]{1,40}$/.test(c.use) || !DAY.test(c.from) || !DAY.test(c.to) || !/^[A-Za-z0-9_-]+$/.test(c.key)) throw new Error('BAD_CERTIFICATE');
  return [SERVER_CERT_SCHEME, 'ml-dsa-87', c.use, c.from, c.to, c.key].join('|');
}

/** The key a pinned root appointed for `use` today, or null. Never throws. */
export async function certifiedKey(c: unknown, use: ServerKeyUse, roots: ServerRoots, now: Date): Promise<Uint8Array | null> {
  try {
    const x = c as ServerCertificate;
    if (x?.v !== 1 || x.use !== use) return null;
    const text = enc(certificateText(x)), day = now.toISOString().slice(0, 10);
    const days = (Date.parse(x.to) - Date.parse(x.from)) / 86_400_000;
    if (!(days >= 0 && days <= MAX_DAYS) || day < x.from || day > x.to) return null;
    const key = unb64u(x.key), sig = unb64u(x.sig);
    if (key.length !== SIZE.key || sig.length !== SIZE.rootSignature) return null;
    for (const r of roots.roots) {
      const root = unb64u(r.key);
      if (root.length === SIZE.root && (await slh()).verify(sig, text, root, { context: enc(SERVER_CERT_SCHEME) })) return key;
    }
    return null;
  } catch {
    return null;
  }
}

/** Did our server say this, for this use? */
export async function serverSaid(text: string, signature: Uint8Array, c: unknown, use: ServerKeyUse, roots: ServerRoots, now: Date): Promise<boolean> {
  const key = await certifiedKey(c, use, roots, now);
  if (!key || signature.length !== SIZE.signature) return false;
  try { return (await mldsa()).verify(signature, enc(text), key, { context: enc(`hl/server/${use}/v1`) }); } catch { return false; }
}

export async function serverSays(text: string, secretKey: Uint8Array, use: ServerKeyUse): Promise<Uint8Array> {
  return (await mldsa()).sign(enc(text), secretKey, { context: enc(`hl/server/${use}/v1`) });
}
