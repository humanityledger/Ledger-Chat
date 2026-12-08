/**
 * lib/g8/backupPasskey.ts: a second passkey for the same account, tied to another domain
 * (lib/auth/site-domains.ts). The account does not change: its root, the output of the first passkey, is
 * wrapped under the new passkey exactly as for a passkey added on another device (lib/g8/deviceKey.ts),
 * and only the ciphertext is kept, on the server. Signing in on the other domain asks for that passkey,
 * finds the record and opens the same root: same address, same chat identity, same private balance.
 *
 * Nothing is saved until the new passkey has been asked once and its record has opened the account again.
 */
import { unwrapRoot, wrapRoot, type DeviceRecord } from './deviceKey';

type AddressOf = (root: Uint8Array) => Promise<string>;

/**
 * Whether this browser says it can use a passkey of another domain that names this site (WebAuthn related
 * origins). Only an explicit yes counts: a browser that cannot would create nothing, or fail half way.
 */
export async function relatedOriginsSupported(
  pkc: unknown = typeof PublicKeyCredential === 'undefined' ? undefined : PublicKeyCredential,
): Promise<boolean> {
  try {
    const caps = await (pkc as { getClientCapabilities?: () => Promise<Record<string, boolean>> } | undefined)?.getClientCapabilities?.();
    return caps?.relatedOrigins === true;
  } catch {
    return false;
  }
}

/** Wraps the root under the backup passkey and proves the result opens this account. Throws BACKUP_MISMATCH otherwise. */
export async function makeBackupRecord(i: {
  root: Uint8Array;
  prf: Uint8Array;
  credentialId: string;
  address: string;
  addressOf: AddressOf;
}): Promise<DeviceRecord> {
  const want = i.address.toLowerCase();
  if ((await i.addressOf(i.root)).toLowerCase() !== want) throw new Error('BACKUP_MISMATCH');
  const rec = await wrapRoot(i.prf, i.root, i.credentialId, want);
  const again = await unwrapRoot(i.prf, rec);
  try {
    if ((await i.addressOf(again)).toLowerCase() !== want) throw new Error('BACKUP_MISMATCH');
  } finally {
    again.fill(0);
  }
  return rec;
}

/** Keeps the ciphertext on the server, then reads it back: "saved" means it can be fetched on another domain. */
export async function saveBackupRecord(rec: DeviceRecord, f: typeof fetch = fetch): Promise<'saved' | 'too-many' | 'failed'> {
  try {
    const r = await f('/api/auth/device-key/record', {
      method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ credentialId: rec.credentialId, iv: rec.iv, ct: rec.ct }),
    });
    if (!r.ok) return (await r.json().catch(() => null))?.code === 'TOO_MANY' ? 'too-many' : 'failed';
    const back = await f(`/api/auth/device-key/record?cred=${encodeURIComponent(rec.credentialId)}`, { cache: 'no-store', credentials: 'include' });
    const got = back.ok ? (await back.json().catch(() => null))?.record : null;
    return got?.ct === rec.ct && got?.iv === rec.iv && got?.wallet === rec.wallet ? 'saved' : 'failed';
  } catch {
    return 'failed';
  }
}
