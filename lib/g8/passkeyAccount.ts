/**
 * G8 passkey account (spec §7, Level 1): sign in to Ledger Chat with no
 * browser wallet. One discoverable passkey with the WebAuthn PRF extension
 * yields, on any device where that passkey syncs, the same:
 *   - EVM key  → signs SIWE (EIP-4361) and the XMTP identity, as an EOA
 *                (the server's existing viem verifyMessage accepts it; nothing changes there);
 *   - Aztec secret → root for the Aztec account, so the chat identity and the
 *                Aztec address come from one secret the user never sees;
 *   - s_human candidate → the secret G8 will commit to when a Level 2 issuer
 *                attests uniqueness (Level 2). Until then it proves nothing.
 *
 * Nothing secret is stored: keys are re-derived after each biometric check
 * and dropped. Honest limit: a passkey proves a device and a person present,
 * not a unique human. Uniqueness is Level 2: ZKPassport, mandatory since 28 November 2026
 * (operator decision; it replaced the document-free anchors of spec §4.1). See docs/PERSONHOOD.md.
 * NEXT_PUBLIC_PASSKEY_ACCOUNTS (default on since 29 Nov 2026). The wallet path stays for older accounts.
 */
import { privateKeyToAccount, type PrivateKeyAccount } from 'viem/accounts';
import { FR_MODULUS } from '@/lib/g8/constants';
import type { WebAuthnApi } from '@/lib/aztec/wallet/passkey';
import { b64u, fromB64u, isDeviceRecord, localDeviceRecord, saveLocalDeviceRecord, unwrapRoot, type DeviceRecord } from '@/lib/g8/deviceKey';
import { keyResource, SIGNIN_HEADER, signInKeyFromRoot, signInProof } from '@/lib/g8/signInKey';
import { forgetPasskeyCredentials, passkeyCredentialsFor, rememberPasskeyCredential } from '@/lib/g8/passkeySession';
import { signInTime } from '@/lib/auth/signInTime';

export const PASSKEY_ACCOUNT_SCHEME = 'hl/g8/passkey-account/v1';
const SECP256K1_N = 0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141n;
const enc = (t: string) => new TextEncoder().encode(t);
const buf = (u: Uint8Array) => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength) as ArrayBuffer;
const toBig = (u: Uint8Array) => u.reduce((a, b) => (a << 8n) | BigInt(b), 0n);
const hex = (n: bigint) => ('0x' + n.toString(16).padStart(64, '0')) as `0x${string}`;

// Literal process.env access so Next.js inlines it in the client bundle.
export function passkeyAccountsEnabled(v: string | undefined = process.env.NEXT_PUBLIC_PASSKEY_ACCOUNTS): boolean {
  // On by default since 29 Nov 2026: a passkey plus ZKPassport is the way in (docs/PERSONHOOD.md).
  // NEXT_PUBLIC_PASSKEY_ACCOUNTS=0 / false / off turns it off.
  const x = String(v ?? '').trim().toLowerCase();
  return !(x === '0' || x === 'false' || x === 'off');
}

/**
 * The PRF input: fixed per scheme, so the same passkey gives the same account everywhere.
 * Computed once: Safari on iOS only opens Face ID from a tap, so the call to WebAuthn must follow the
 * tap with as little waiting in between as possible (29 Nov 2026).
 */
let saltOnce: Promise<Uint8Array> | null = null;
export async function prfSalt(): Promise<Uint8Array> {
  saltOnce ??= crypto.subtle.digest('SHA-256', buf(enc(PASSKEY_ACCOUNT_SCHEME))).then((b) => new Uint8Array(b));
  return new Uint8Array(await saltOnce);
}

async function hkdf(prf: Uint8Array, info: string, bytes: number): Promise<Uint8Array> {
  if (prf.length < 32) throw new Error('NO_PRF');
  const ikm = await crypto.subtle.importKey('raw', buf(prf), 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: buf(enc(PASSKEY_ACCOUNT_SCHEME)), info: buf(enc(info)) }, ikm, bytes * 8));
}

export interface AccountKeys { evmKey: `0x${string}`; aztecSecret: `0x${string}`; sHuman: bigint }

export async function deriveAccountKeys(prf: Uint8Array): Promise<AccountKeys> {
  let evm = 0n;
  for (let i = 0; i < 8 && (evm === 0n || evm >= SECP256K1_N); i++) evm = toBig(await hkdf(prf, `hl/g8/evm/v1/${i}`, 32));
  if (evm === 0n || evm >= SECP256K1_N) throw new Error('NO_KEY');
  const aztec = toBig(await hkdf(prf, 'hl/g8/aztec/v1', 64)) % FR_MODULUS;
  const human = toBig(await hkdf(prf, 'hl/g8/human/v1', 64)) % FR_MODULUS;
  return { evmKey: hex(evm), aztecSecret: hex(aztec), sHuman: human };
}

export async function accountFromPrf(prf: Uint8Array): Promise<PrivateKeyAccount> {
  return privateKeyToAccount((await deriveAccountKeys(prf)).evmKey);
}

function prfOf(cred: Credential | null): Uint8Array | undefined {
  const first = (cred as any)?.getClientExtensionResults?.()?.prf?.results?.first;
  return first ? new Uint8Array(first instanceof ArrayBuffer ? first : first.buffer ?? first) : undefined;
}

/** Creates the passkey (discoverable, user verification) and returns its PRF output. */
export async function createPasskeyAccount(api: WebAuthnApi, rpId: string, label: string): Promise<Uint8Array> {
  const salt = await prfSalt();
  const cred = await api.create({ publicKey: {
    rp: { id: rpId, name: 'Ledger Chat' },
    user: { id: buf(crypto.getRandomValues(new Uint8Array(16))), name: label, displayName: label },
    challenge: buf(crypto.getRandomValues(new Uint8Array(32))),
    pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
    authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
    timeout: 120_000,
    extensions: { prf: { eval: { first: buf(salt) } } } as any,
  } });
  const now = prfOf(cred);
  if (now) return now;
  const raw = (cred as any)?.rawId as ArrayBuffer | undefined;
  if (!raw) throw new Error('CANCELLED');
  return unlockPasskeyAccount(api, rpId, [raw]);
}

/**
 * Creates the passkey and returns its id and, when the authenticator gives it at creation, its PRF
 * output. Safari on iOS gives none at creation and refuses a second Face ID request that no tap
 * started, so the caller asks for one more tap and then calls unlockPasskeyPrf(api, rpId, [rawId]).
 */
export async function createPasskeyCredential(api: WebAuthnApi, rpId: string, label: string): Promise<{ rawId: ArrayBuffer; credentialId: string; prf: Uint8Array | null }> {
  const salt = await prfSalt();
  const cred = await api.create({ publicKey: {
    rp: { id: rpId, name: 'Ledger Chat' },
    user: { id: buf(crypto.getRandomValues(new Uint8Array(16))), name: label, displayName: label },
    challenge: buf(crypto.getRandomValues(new Uint8Array(32))),
    pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
    authenticatorSelection: { residentKey: 'required', requireResidentKey: true, userVerification: 'required' },
    timeout: 120_000,
    extensions: { prf: { eval: { first: buf(salt) } } } as any,
  } });
  const rawId = (cred as any)?.rawId as ArrayBuffer | undefined;
  if (!rawId) throw new Error('CANCELLED');
  return { rawId, credentialId: b64u(rawId), prf: prfOf(cred) ?? null };
}

/** Asks for a passkey of this site and returns its own PRF output and its id, nothing unwrapped. */
export async function unlockPasskeyPrf(api: WebAuthnApi, rpId: string, only?: ArrayBuffer[]): Promise<{ prf: Uint8Array; credentialId: string }> {
  const salt = await prfSalt();
  const cred = await api.get({ publicKey: {
    rpId, challenge: buf(crypto.getRandomValues(new Uint8Array(32))), userVerification: 'required', timeout: 120_000,
    ...(only ? { allowCredentials: only.map(id => ({ type: 'public-key' as const, id })) } : {}),
    extensions: { prf: { eval: { first: buf(salt) } } } as any,
  } });
  const prf = prfOf(cred);
  if (!prf) throw new Error('NO_PRF');
  const rawId = (cred as any)?.rawId as ArrayBuffer | undefined;
  return { prf, credentialId: rawId ? b64u(rawId) : '' };
}

/**
 * The record of a passkey added on this device for an account created elsewhere (lib/g8/deviceKey.ts):
 * on this device, else the server's ciphertext copy. Only a 404 means "none"; when the server cannot
 * be reached the sign-in stops, so a wiped device never opens a new, empty account by mistake.
 */
async function deviceRecordFor(credentialId: string): Promise<DeviceRecord | null> {
  if (!credentialId || typeof window === 'undefined') return null;
  const local = localDeviceRecord(credentialId);
  if (local) return local;
  let res: Response;
  try {
    res = await fetch(`/api/auth/device-key/record?cred=${encodeURIComponent(credentialId)}`, { cache: 'no-store', credentials: 'include' });
  } catch {
    throw new Error('DEVICE_RECORD_UNAVAILABLE');
  }
  if (res.status === 404) return null;
  if (!res.ok) throw new Error('DEVICE_RECORD_UNAVAILABLE');
  const rec = (await res.json().catch(() => null))?.record;
  if (!isDeviceRecord(rec) || rec.credentialId !== credentialId) return null;
  saveLocalDeviceRecord(rec);
  return rec;
}

/**
 * Asks for any passkey of this site (discoverable) and returns the account root: its PRF output, or,
 * for a passkey added on this device to an account created on another one, the root it wraps.
 */
export async function unlockPasskeyAccount(api: WebAuthnApi, rpId: string, only?: ArrayBuffer[]): Promise<Uint8Array> {
  return (await unlockPasskeyAccountWithId(api, rpId, only)).root;
}

/** unlockPasskeyAccount, with the id of the passkey that answered (to remember which passkey opens which account). */
export async function unlockPasskeyAccountWithId(api: WebAuthnApi, rpId: string, only?: ArrayBuffer[]): Promise<{ root: Uint8Array; credentialId: string }> {
  const { prf, credentialId } = await unlockPasskeyPrf(api, rpId, only);
  const rec = await deviceRecordFor(credentialId);
  if (!rec) return { root: prf, credentialId };
  let root: Uint8Array;
  try { root = await unwrapRoot(prf, rec); } catch { throw new Error('DEVICE_RECORD'); }
  if ((await accountFromPrf(root)).address.toLowerCase() !== rec.wallet) throw new Error('DEVICE_RECORD');
  return { root, credentialId };
}

/** The remembered passkeys of this account on this device, as WebAuthn allowCredentials ids, or undefined. */
export function knownPasskeysFor(address: string | null | undefined): ArrayBuffer[] | undefined {
  const ids = passkeyCredentialsFor(address);
  if (!ids.length) return undefined;
  try { return ids.map((id) => buf(fromB64u(id))); } catch { return undefined; }
}

/**
 * The root of this account, from its own passkey (6 Dec 2026). With the passkey that opened the account
 * remembered on this device, only that one is asked for: on a phone shared by two people the other
 * person's passkey is never offered. Without one, any passkey of the site is offered (as before) and the
 * one that opens this account is remembered. A remembered passkey that no longer answers (deleted from
 * the keychain) is forgotten, so the next tap offers the full list instead of failing again.
 */
export async function unlockPasskeyFor(api: WebAuthnApi, rpId: string, address: string): Promise<Uint8Array> {
  const want = address.toLowerCase();
  const only = knownPasskeysFor(want);
  let got: { root: Uint8Array; credentialId: string };
  try {
    got = await unlockPasskeyAccountWithId(api, rpId, only);
  } catch (e) {
    if (only) forgetPasskeyCredentials(want);
    throw e;
  }
  if ((await accountFromPrf(got.root)).address.toLowerCase() !== want) {
    got.root.fill(0);
    throw new Error('That passkey belongs to a different Ledger Chat account.');
  }
  rememberPasskeyCredential(want, got.credentialId);
  return got.root;
}

/** The name the phone shows in its passkey list: "Ledger Chat · Ana G." tells two people's passkeys apart. */
export function passkeyLabelFor(name: string | null | undefined): string {
  const n = String(name ?? '').replace(/[\u0000-\u001f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 40);
  return n ? `Ledger Chat · ${n}` : 'Ledger Chat';
}

export interface SiweDeps {
  fetch: typeof fetch;
  domain: string;
  origin: string;
  /** Builds the EIP-4361 text; the page passes the siwe package (same as the wallet path). */
  buildMessage: (f: { domain: string; address: string; uri: string; nonce: string; issuedAt: string; resources?: string[] }) => string;
  now?: () => Date;
  /** Extra fields for /api/siwe/verify (e.g. humanGateRequired). */
  extraBody?: Record<string, unknown>;
  /** The account root, for the second signature when the server offers it (lib/g8/signInKey.ts). */
  root?: Uint8Array;
}

/** Signs in with a passkey-derived account through the unchanged /api/siwe/* routes. */
export async function siweWithAccount(account: PrivateKeyAccount, d: SiweDeps): Promise<{ ok: true; address: string } | { ok: false; status: number; error?: string; detail?: string }> {
  const nr = await d.fetch('/api/siwe/nonce', { cache: 'no-store', credentials: 'include' });
  if (!nr.ok) return { ok: false, status: nr.status };
  const nonce = (await nr.text()).trim();
  const base = { domain: d.domain, address: account.address, uri: d.origin, nonce, issuedAt: signInTime(nr.headers, d.now?.()) };
  // The second signature, only when the server offers it (PQ_SIGNIN, off). If its library does not load the account signs as
  // always, and the server decides: it is no reason to leave somebody outside while keys are only being remembered.
  let message = d.buildMessage(base), pq: unknown = null;
  if (d.root && nr.headers?.get(SIGNIN_HEADER) === '1') {
    try {
      const key = await signInKeyFromRoot(d.root);
      const named = d.buildMessage({ ...base, resources: [await keyResource(key.publicKey)] });
      pq = await signInProof(key, named);
      key.secretKey.fill(0);
      message = named;
    } catch { pq = null; }
  }
  const signature = await account.signMessage({ message });
  const vr = await d.fetch('/api/siwe/verify', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include', body: JSON.stringify({ message, signature, ...(pq ? { pq } : {}), ...(d.extraBody ?? {}) }) });
  if (!vr.ok) { const j = await vr.json().catch(() => null); return { ok: false, status: vr.status, error: j?.error, detail: j?.detail }; }
  return { ok: true, address: account.address.toLowerCase() };
}

/** XMTP browser-sdk EOA signer from the same account (no wallet popup). */
export function xmtpSignerFor(account: PrivateKeyAccount) {
  return {
    type: 'EOA' as const,
    getIdentifier: async () => ({ identifier: account.address, identifierKind: 'Ethereum' as const }),
    signMessage: async (message: string) => {
      const sig = await account.signMessage({ message });
      return Uint8Array.from((sig.slice(2).match(/../g) ?? []).map(b => parseInt(b, 16)));
    },
  };
}

/* ── session marker: which wallet signs with a passkey (no key, only the address) ── */
// In lib/g8/passkeySession.ts (no dependencies), re-exported here for existing callers.
export { markPasskeySession, hasPasskeySession, isPasskeySession, activePasskeyAccount, isFundingWallet, rememberPasskeyCredential, passkeyCredentialsFor, forgetPasskeyCredentials } from './passkeySession';

/** Signs one message for a passkey session: one biometric check, key derived, used, dropped. */
/**
 * EIP-712 signature with the passkey account's EVM key, after one biometric check. The private wallet
 * derives its keys from this signature exactly as it does from a browser wallet's
 * (lib/aztec/wallet/useAztecWallet.ts): viem signs deterministically (RFC 6979), so the same passkey
 * always opens the same private wallet. Accounts that sign in with a browser wallet never reach this.
 */
export async function signTypedDataWithPasskey(
  address: string,
  td: { domain: Record<string, unknown>; types: Record<string, unknown>; primaryType: string; message: Record<string, unknown> },
): Promise<string> {
  const { browserWebAuthn, passkeyRpId } = await import('@/lib/aztec/wallet/passkey');
  const api = browserWebAuthn();
  if (!api) throw new Error('This browser cannot use passkeys here.');
  const account = await accountFromPrf(await unlockPasskeyFor(api, passkeyRpId(window.location.hostname), address));
  return account.signTypedData({ domain: td.domain, types: td.types, primaryType: td.primaryType, message: td.message } as any);
}

export async function signWithPasskey(address: string, message: string | Uint8Array): Promise<string> {
  const { browserWebAuthn, passkeyRpId } = await import('@/lib/aztec/wallet/passkey');
  const api = browserWebAuthn();
  if (!api) throw new Error('This browser cannot use passkeys here.');
  const account = await accountFromPrf(await unlockPasskeyFor(api, passkeyRpId(window.location.hostname), address));
  return account.signMessage({ message: typeof message === 'string' ? message : { raw: message } });
}
