/**
 * lib/auth/deviceKeyRelay.ts (server only): the short-lived relay for adding a device to a passkey
 * account (lib/g8/deviceKey.ts). It carries public keys and ciphertext only, for fifteen minutes.
 *
 * 29 Nov 2026: five minutes was too short. The phone waited while the computer was closed, signed out or
 * in a hidden tab (whose timers the browser slows down), and the request expired before anyone saw it.
 *
 *   new device  POST /api/auth/device-key/request  { pub, label }   fresh ZKPassport proof of a returning person
 *   old device  GET  /api/auth/device-key/pending                   signed in as that account
 *   old device  POST /api/auth/device-key/approve  { id, v: 2, enc, iv, ct } | { id, deny: true }
 *   new device  GET  /api/auth/device-key/poll     (HttpOnly cookie) → the sealed root, once
 *   new device  POST /api/auth/device-key/record   { credentialId, iv, ct }  signed in: backup of the wrapped root
 *   any device  GET  /api/auth/device-key/record?cred=…               the wrapped root (opens only with that passkey)
 *
 * Link a phone from the computer (QR), 29 Nov 2026:
 *   computer    POST /api/auth/device-key/invite                    → { id, secret }, shown as /connect#link=id.secret
 *   phone       POST /api/auth/device-key/request  { invite, pub, label }   instead of the ZKPassport proof
 *   computer    GET  /api/auth/device-key/invite?id=…               open | claimed | expired, to bring up the confirmation
 */
import { createHash, randomBytes } from 'node:crypto';
import { readKey, sameHash, setFor, setOnce, takeOnce } from '@/lib/security/qrLogin';
import { publishUserEvent } from '@/lib/events/publish';

export const DEVKEY_TTL_SEC = 900;
export const DEVKEY_COOKIE = 'hl_devkey';
export const DEVKEY_ID_RE = /^dk1-[0-9a-f]{32}$/;
/** The new device's one-time key and the old device's half of the agreement: one exact size each. */
export { HYBRID_PUB_RE as DEVKEY_PUB_RE, HYBRID_ENC_RE as DEVKEY_ENC_RE } from '@/lib/crypto/hybrid-seal';
export const B64U_RE = /^[A-Za-z0-9_-]{8,400}$/;
export const CRED_RE = /^[A-Za-z0-9_-]{16,512}$/;
/** The optional second message (identity card): at most 2 KB of plaintext. */
export const XCT_RE = /^[A-Za-z0-9_-]{8,2800}$/;
export const INVITE_TTL_SEC = 120;
export const INVITE_ID_RE = /^dki-[0-9a-f]{32}$/;
export const INVITE_RE = /^dki-[0-9a-f]{32}\.[A-Za-z0-9_-]{43}$/;
export const LABELS = ['iPhone', 'iPad', 'Android phone', 'Mac', 'Windows computer', 'Linux computer', 'New device'] as const;

export interface DevKeyRequest { id: string; wallet: string; pub: string; label: string; at: number; via?: 'zkpassport' | 'invite' }
export interface DevKeyAnswer { denied?: true; v?: 2; enc?: string; iv?: string; ct?: string; xiv?: string; xct?: string }

const reqKey = (id: string) => `devkey:req:${id}`;
const pendingKey = (wallet: string) => `devkey:pending:${wallet.toLowerCase()}`;
const answerKey = (id: string) => `devkey:ans:${id}`;

function parse<T>(raw: string | null): T | null {
  if (!raw) return null;
  try { return JSON.parse(raw) as T; } catch { return null; }
}

/** Opens a request. Only the newest request of an account is shown on its other devices. */
export async function openRequest(r: DevKeyRequest): Promise<void> {
  await setFor(reqKey(r.id), JSON.stringify(r), DEVKEY_TTL_SEC);
  await setFor(pendingKey(r.wallet), r.id, DEVKEY_TTL_SEC);
  // Phase 3: the account's open tabs ask /pending at once instead of on their next poll.
  await publishUserEvent(r.wallet, 'devkey');
}

export async function readRequest(id: string): Promise<DevKeyRequest | null> {
  if (!DEVKEY_ID_RE.test(id)) return null;
  return parse<DevKeyRequest>(await readKey(reqKey(id)));
}

/** The open, unanswered request of an account, if any. */
export async function pendingFor(wallet: string): Promise<DevKeyRequest | null> {
  const id = await readKey(pendingKey(wallet));
  if (!id) return null;
  const r = await readRequest(id);
  if (!r || r.wallet !== wallet.toLowerCase()) return null;
  if (await readKey(answerKey(id))) return null;
  return r;
}

/** Answers a request once. False when it was already answered. */
export async function answer(r: DevKeyRequest, a: DevKeyAnswer): Promise<boolean> {
  const ok = await setOnce(answerKey(r.id), JSON.stringify(a), DEVKEY_TTL_SEC);
  if (ok && (await readKey(pendingKey(r.wallet))) === r.id) await takeOnce(pendingKey(r.wallet));
  return ok;
}

/** The answer for the new device, handed over once. */
export async function takeAnswer(id: string): Promise<DevKeyAnswer | null> {
  if (!DEVKEY_ID_RE.test(id)) return null;
  const a = parse<DevKeyAnswer>(await takeOnce(answerKey(id)));
  if (a) await takeOnce(reqKey(id));
  return a;
}

/* ── Invites: link a phone from the computer ── */
const inviteKey = (id: string) => `devkey:inv:${id}`;
const inviteUsedKey = (id: string) => `devkey:inv-used:${id}`;
const sha = (x: string) => createHash('sha256').update(x).digest('hex');

/** A single-use invite for this account, two minutes. Only the hash of its secret is kept. */
export async function openInvite(wallet: string): Promise<{ id: string; secret: string }> {
  const id = 'dki-' + randomBytes(16).toString('hex');
  const secret = randomBytes(32).toString('base64url');
  await setFor(inviteKey(id), JSON.stringify({ wallet: wallet.toLowerCase(), h: sha(secret), at: Date.now() }), INVITE_TTL_SEC);
  return { id, secret };
}

/** Uses an invite once. The wallet it was made for, or null (unknown, expired, used or wrong secret). */
export async function claimInvite(invite: string): Promise<{ id: string; wallet: string } | null> {
  if (!INVITE_RE.test(invite)) return null;
  const [id, secret] = invite.split('.');
  const raw = await takeOnce(inviteKey(id));
  const v = parse<{ wallet: string; h: string; at: number }>(raw);
  if (!v) return null;
  if (!sameHash(v.h, sha(secret))) {
    // Wrong secret: put it back for what is left of its two minutes, so a guess cannot burn it.
    const left = Math.ceil((v.at + INVITE_TTL_SEC * 1000 - Date.now()) / 1000);
    if (left > 0) await setFor(inviteKey(id), raw as string, left);
    return null;
  }
  return { id, wallet: v.wallet };
}

export async function markInviteUsed(id: string, requestId: string, label: string): Promise<void> {
  await setFor(inviteUsedKey(id), JSON.stringify({ requestId, label }), DEVKEY_TTL_SEC);
}

/** For the computer that made it: still open, scanned by a phone, or gone. */
export async function inviteStatus(id: string, wallet: string): Promise<{ status: 'open' | 'claimed' | 'expired'; label?: string }> {
  if (!INVITE_ID_RE.test(id)) return { status: 'expired' };
  const used = parse<{ requestId: string; label: string }>(await readKey(inviteUsedKey(id)));
  if (used) {
    const r = await readRequest(used.requestId);
    if (r && r.wallet === wallet.toLowerCase()) return { status: 'claimed', label: used.label };
    return { status: 'expired' };
  }
  const v = parse<{ wallet: string }>(await readKey(inviteKey(id)));
  return v && v.wallet === wallet.toLowerCase() ? { status: 'open' } : { status: 'expired' };
}
