/**
 * lib/g8/signInKey.ts: a second signature to enter an account (docs/ADR/009, §Q3), off by default.
 *
 * An account of Ledger Chat is a secp256k1 key. Whoever computes that key from one of its signatures enters as its owner.
 * Here the account also signs with ML-DSA-65, whose key comes from the same secret of the passkey under a label of its own:
 *
 *   seed = HKDF-SHA-256( account root, salt = "hl/g8/signin-key/v1", info = "hl/g8/mldsa65/v1" )
 *
 * Every device of the account has the same root, so it has the same key, and there is nothing new to back up. Knowing the
 * secp256k1 key does not help to know this one: both are leaves of the root and neither leads back to it.
 *
 * Both sign the same EIP-4361 text: domain, nonce, address and time, and one line that names the version and the ML-DSA
 * key. So neither signature can be taken to another message, another account, another site or another version.
 */
import { MLDSA65, mldsaKeyPair, mldsaSign, mldsaVerify } from '@/lib/crypto/mldsa65';

export const SIGNIN_SCHEME = 'hl/g8/signin/v1';
export const SIGNIN_KEY_INFO = 'hl/g8/mldsa65/v1';
const SALT = 'hl/g8/signin-key/v1';
/** The server offers it with this header on the nonce; without it the app signs as always. */
export const SIGNIN_HEADER = 'x-hl-signin';
const RESOURCE = 'urn:hl:signin:v1:ml-dsa-65:';

export interface SignInKey { publicKey: Uint8Array; secretKey: Uint8Array }
/** What travels next to the classical signature: 1,952 and 3,309 bytes, base64url. */
export interface SignInProof { v: 1; key: string; sig: string }

const enc = (s: string) => new TextEncoder().encode(s);
const ab = (u: Uint8Array) => u.slice().buffer as ArrayBuffer;
const b64u = (b: Uint8Array) => { let s = ''; for (const x of b) s += String.fromCharCode(x); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
function unb64u(s: unknown, bytes: number): Uint8Array | null {
  if (typeof s !== 'string' || s.length !== Math.ceil((bytes * 4) / 3) || !/^[A-Za-z0-9_-]+$/.test(s)) return null;
  const b = Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  return b.length === bytes && b64u(b) === s ? b : null; // one spelling for one value
}

export async function signInKeyFromRoot(root: Uint8Array): Promise<SignInKey> {
  if (root.length < 32) throw new Error('NO_PRF');
  const ikm = await crypto.subtle.importKey('raw', ab(root), 'HKDF', false, ['deriveBits']);
  const seed = new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: ab(enc(SALT)), info: ab(enc(SIGNIN_KEY_INFO)) }, ikm, 256));
  try { return await mldsaKeyPair(seed); } finally { seed.fill(0); }
}

/** The line of the message that names the version and the key. */
export async function keyResource(publicKey: Uint8Array): Promise<string> {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', ab(publicKey)));
  return RESOURCE + Array.from(h, (x) => x.toString(16).padStart(2, '0')).join('');
}

export async function signInProof(key: SignInKey, message: string): Promise<SignInProof> {
  return { v: 1, key: b64u(key.publicKey), sig: b64u(await mldsaSign(key.secretKey, message, SIGNIN_SCHEME)) };
}

/**
 * The public key that signed this message, or null. `message` is the exact text the classical signature covers, already
 * checked (nonce, domain, dates); `resources` are the ones read from it: the key's line has to be there, once.
 */
export async function provenKey(proof: unknown, message: string, resources: readonly string[] | undefined): Promise<string | null> {
  const p = proof as Partial<SignInProof> | null;
  if (!p || typeof p !== 'object' || p.v !== 1) return null;
  const publicKey = unb64u(p.key, MLDSA65.publicKey), signature = unb64u(p.sig, MLDSA65.signature);
  if (!publicKey || !signature) return null;
  const ours = (resources ?? []).filter((r) => r.startsWith('urn:hl:signin:'));
  if (ours.length !== 1 || ours[0] !== (await keyResource(publicKey))) return null;
  return (await mldsaVerify(publicKey, message, signature, SIGNIN_SCHEME)) ? (p.key as string) : null;
}
