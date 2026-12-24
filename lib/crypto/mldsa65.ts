/**
 * lib/crypto/mldsa65.ts: ML-DSA-65 (FIPS 204), a signature no known quantum algorithm breaks. One implementation, noble,
 * for the browser and for the server (Node 22 has none of its own; Node 24 does, decision D10).
 *
 * Version 0.7.1 on purpose, of 27 August 2026: 0.8 rewrote this algorithm in December with generated floating-point
 * arithmetic, two weeks before this was written. noble has no external audit of this package, so it never stands
 * alone here: it is asked for next to secp256k1 (lib/g8/signInKey.ts), and its answers are compared with OpenSSL's
 * every week (scripts/security/pq-reverify.mjs).
 */
export const MLDSA65 = { seed: 32, publicKey: 1952, signature: 3309 } as const;

const lib = async () => (await import('@noble/post-quantum/ml-dsa.js')).ml_dsa65;
const enc = (s: string) => new TextEncoder().encode(s);

export async function mldsaKeyPair(seed: Uint8Array): Promise<{ publicKey: Uint8Array; secretKey: Uint8Array }> {
  if (!(seed instanceof Uint8Array) || seed.length !== MLDSA65.seed) throw new Error('ML-DSA: the seed has 32 bytes.');
  return (await lib()).keygen(seed);
}

/** context: what this signature is for (FIPS 204 §5.2). One made for a purpose does not verify for another. */
export async function mldsaSign(secretKey: Uint8Array, message: string, context: string): Promise<Uint8Array> {
  return (await lib()).sign(enc(message), secretKey, { context: enc(context) });
}

export async function mldsaVerify(publicKey: Uint8Array, message: string, signature: Uint8Array, context: string): Promise<boolean> {
  if (publicKey.length !== MLDSA65.publicKey || signature.length !== MLDSA65.signature) return false;
  try {
    return (await lib()).verify(signature, enc(message), publicKey, { context: enc(context) });
  } catch {
    return false;
  }
}
