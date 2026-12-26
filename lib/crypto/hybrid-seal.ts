/**
 * lib/crypto/hybrid-seal.ts: one key agreed between two devices, for the two moments when a secret of
 * an account leaves the device that has it (24 Dec 2026, docs/plan/PROMPT_DOCUMENTO_SIN_BN254 §Q1):
 *   - adding a device: the account root (lib/g8/deviceKey.ts);
 *   - linking a computer: the channel key its signing requests use (lib/link/pairing.ts).
 *
 * Both used ECDH on P-256 alone. Whoever recorded that traffic could open it on the day P-256 falls,
 * and what it holds does not expire. Here the key comes from two agreements at once:
 *   - X-Wing (ML-KEM-768 + X25519), lib/crypto/pq-envelope;
 *   - ECDH on P-256 with a non-extractable WebCrypto key, exactly as before.
 * All of P-256, X25519 and ML-KEM-768 must fail before the key does, so this is never weaker than
 * what it replaces, even if our own ML-KEM turned out to be wrong.
 *
 *   key = HKDF-SHA-256( ikm  = ss(X-Wing) || ss(P-256),
 *                       salt = scheme,
 *                       info = scheme || 0 || SHA-256(pub) || SHA-256(enc) || SHA-256(context) )
 *
 * The receiver's public key, the sender's answer and the caller's context are bound in, so an answer
 * opens for one key, one request and one purpose. Keys are used once and live in memory only.
 *
 * There is one format and no negotiation: nothing here accepts the old P-256-only messages.
 *
 * Third use, 26 Dec 2026: the two devices of a call (lib/calls/seal/agreement.ts), always together with a
 * secret sent in their encrypted chat.
 */
const P256 = { name: 'ECDH', namedCurve: 'P-256' } as const;
const P256_PUB = 65;
const KEM_PUB = 1216;
const KEM_CT = 1120;

/** Receiver's public key: P-256 point (uncompressed) || X-Wing public key. */
export const HYBRID_PUB_BYTES = P256_PUB + KEM_PUB;
/** Sender's answer: ephemeral P-256 point || X-Wing ciphertext. */
export const HYBRID_ENC_BYTES = P256_PUB + KEM_CT;
/** Both sizes are multiples of three: base64url has no padding and one exact length. */
export const HYBRID_PUB_RE = /^[A-Za-z0-9_-]{1708}$/;
export const HYBRID_ENC_RE = /^[A-Za-z0-9_-]{1580}$/;

export interface HybridKeyPair {
  /** Not extractable. */
  p256: CryptoKey;
  /** The 32-byte X-Wing seed. Never stored, never sent. */
  seed: Uint8Array;
  pub: Uint8Array;
}

const enc = (s: string) => new TextEncoder().encode(s);
const ab = (u: Uint8Array): ArrayBuffer => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength) as ArrayBuffer;
const sha256 = async (u: Uint8Array) => new Uint8Array(await crypto.subtle.digest('SHA-256', ab(u)));

function join(...parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

const xwing = async () => (await import('@/lib/crypto/pq-envelope/runtime')).getXWing();

export async function newHybridKeyPair(): Promise<HybridKeyPair> {
  const [kem, ec] = await Promise.all([xwing(), crypto.subtle.generateKey(P256, false, ['deriveBits']) as Promise<CryptoKeyPair>]);
  const k = kem.keygen();
  const p = new Uint8Array(await crypto.subtle.exportKey('raw', ec.publicKey));
  return { p256: ec.privateKey, seed: k.secretKey, pub: join(p, k.publicKey) };
}

/** A pair that already exists: the long-lived key of our server (lib/document/seal-key.ts). `point`: 65 bytes, uncompressed. */
export async function hybridPairFrom(p256: CryptoKey, point: Uint8Array, seed: Uint8Array): Promise<HybridKeyPair> {
  if (point.length !== P256_PUB || point[0] !== 4) throw new Error('BAD_DEVICE_KEY');
  const k = (await xwing()).keygen(seed);
  return { p256, seed: k.secretKey, pub: join(point, k.publicKey) };
}

async function ecdh(priv: CryptoKey, peer: Uint8Array): Promise<Uint8Array> {
  // importKey refuses a point that is not on the curve.
  const pub = await crypto.subtle.importKey('raw', ab(peer), P256, false, []);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: pub }, priv, 256));
}

async function combine(scheme: string, ssKem: Uint8Array, ssEc: Uint8Array, pub: Uint8Array, answer: Uint8Array, context: string): Promise<CryptoKey> {
  const secret = join(ssKem, ssEc);
  const info = join(enc(scheme), new Uint8Array(1), await sha256(pub), await sha256(answer), await sha256(enc(context)));
  const ikm = await crypto.subtle.importKey('raw', ab(secret), 'HKDF', false, ['deriveKey']);
  secret.fill(0);
  ssKem.fill(0);
  ssEc.fill(0);
  return crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: ab(enc(scheme)), info: ab(info) }, ikm, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

/** Sender: a fresh AES-256-GCM key for `pub`, and the answer that lets its owner derive the same one. */
export async function hybridSend(scheme: string, pub: Uint8Array, context: string): Promise<{ key: CryptoKey; enc: Uint8Array }> {
  if (!(pub instanceof Uint8Array) || pub.length !== HYBRID_PUB_BYTES || pub[0] !== 4) throw new Error('BAD_DEVICE_KEY');
  const eph = (await crypto.subtle.generateKey(P256, false, ['deriveBits'])) as CryptoKeyPair;
  const ephPub = new Uint8Array(await crypto.subtle.exportKey('raw', eph.publicKey));
  const ssEc = await ecdh(eph.privateKey, pub.subarray(0, P256_PUB));
  const { cipherText, sharedSecret } = (await xwing()).encapsulate(pub.slice(P256_PUB));
  const answer = join(ephPub, cipherText);
  return { key: await combine(scheme, sharedSecret, ssEc, pub, answer, context), enc: answer };
}

/** Receiver: the same key. Any change to the answer, the key pair, the scheme or the context gives another key. */
export async function hybridReceive(scheme: string, kp: HybridKeyPair, answer: Uint8Array, context: string): Promise<CryptoKey> {
  if (!(answer instanceof Uint8Array) || answer.length !== HYBRID_ENC_BYTES || answer[0] !== 4) throw new Error('BAD_ANSWER');
  const ssEc = await ecdh(kp.p256, answer.subarray(0, P256_PUB));
  const ssKem = (await xwing()).decapsulate(answer.slice(P256_PUB), kp.seed);
  return combine(scheme, ssKem, ssEc, kp.pub, answer, context);
}

export async function sealBytes(key: CryptoKey, aad: string, value: Uint8Array): Promise<{ iv: Uint8Array; ct: Uint8Array }> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  return { iv, ct: new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: ab(iv), additionalData: ab(enc(aad)) }, key, ab(value))) };
}

export async function openSealed(key: CryptoKey, aad: string, iv: Uint8Array, ct: Uint8Array): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: ab(iv), additionalData: ab(enc(aad)) }, key, ab(ct)));
}
