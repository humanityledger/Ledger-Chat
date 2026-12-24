/**
 * lib/personhood/identity-local.ts (browser only): the person's own identity card, on their device.
 *
 * After /verify succeeds, the values the ZKPassport proof disclosed (name, birth date, nationality)
 * are kept here so Ledger Chat can show the person their verified identity in the welcome and in
 * Settings. They are encrypted with AES-GCM under a non-extractable key that never leaves this
 * browser's IndexedDB (same construction as lib/chat/private-notes.ts) and are never sent anywhere.
 * Another device shows only "verified on <date>" from the server, without these details.
 */
export type LocalIdentity = {
  wallet: string;
  firstname: string;
  lastname: string;
  birthdate: string | null;
  nationality: string | null;
  verifiedAt: string;
  method: IdentityMethod;
};

/** How the document was checked. 'chip': by us, without comparing a face (lib/personhood/chip.ts, off). */
export type IdentityMethod = 'zkpassport' | 'chip';
/** Every card kept until 24 Dec 2026 came from ZKPassport; so does one that says nothing we know. */
export const identityMethod = (v: unknown): IdentityMethod => (v === 'chip' ? 'chip' : 'zkpassport');

const STORE = 'kv';
const dbName = (wallet: string) => `hl_identity_v1_${wallet.toLowerCase()}`;
const WELCOMED = (wallet: string) => `hl_identity_welcomed_v1:${wallet.toLowerCase()}`;

function openDb(wallet: string): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(dbName(wallet), 1);
    req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE); };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function idb<T>(db: IDBDatabase, mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const req = run(tx.objectStore(STORE));
    req.onsuccess = () => resolve(req.result as T);
    req.onerror = () => reject(req.error);
  });
}

async function keyFor(db: IDBDatabase): Promise<CryptoKey> {
  const existing = await idb<CryptoKey | undefined>(db, 'readonly', (s) => s.get('key'));
  if (existing) return existing;
  const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  await idb(db, 'readwrite', (s) => s.put(key, 'key'));
  return key;
}

const usable = () => typeof window !== 'undefined' && typeof indexedDB !== 'undefined' && !!globalThis.crypto?.subtle;

export async function saveLocalIdentity(id: LocalIdentity): Promise<void> {
  if (!usable() || !/^0x[0-9a-f]{40}$/i.test(id.wallet)) return;
  const db = await openDb(id.wallet);
  try {
    const key = await keyFor(db);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const data = new TextEncoder().encode(JSON.stringify(id));
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, data));
    await idb(db, 'readwrite', (s) => s.put({ iv, ct }, 'identity'));
  } finally {
    db.close();
  }
}

export async function loadLocalIdentity(wallet: string): Promise<LocalIdentity | null> {
  if (!usable() || !/^0x[0-9a-f]{40}$/i.test(wallet)) return null;
  try {
    const db = await openDb(wallet);
    try {
      const row = await idb<{ iv: Uint8Array; ct: Uint8Array } | undefined>(db, 'readonly', (s) => s.get('identity'));
      if (!row) return null;
      const key = await keyFor(db);
      const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: row.iv }, key, row.ct);
      const id = JSON.parse(new TextDecoder().decode(plain)) as LocalIdentity;
      return id?.wallet?.toLowerCase() === wallet.toLowerCase() ? id : null;
    } finally {
      db.close();
    }
  } catch {
    return null;
  }
}

export async function clearLocalIdentity(wallet: string): Promise<void> {
  if (!usable()) return;
  await new Promise<void>((resolve) => {
    const req = indexedDB.deleteDatabase(dbName(wallet));
    req.onsuccess = req.onerror = req.onblocked = () => resolve();
  });
}

export function wasWelcomed(wallet: string): boolean {
  try { return localStorage.getItem(WELCOMED(wallet)) === '1'; } catch { return true; }
}

export function markWelcomed(wallet: string): void {
  try { localStorage.setItem(WELCOMED(wallet), '1'); } catch { /* storage unavailable */ }
}

/** "GARCÍA LÓPEZ" stays as written; ZKPassport may return names in upper case, shown in title case. */
export function displayName(id: Pick<LocalIdentity, 'firstname' | 'lastname'>): string {
  const tc = (x: string) => x.toLowerCase().replace(/(^|[\s'-])(\p{L})/gu, (_m, a: string, b: string) => a + b.toUpperCase());
  return `${tc(id.firstname || '')} ${tc(id.lastname || '')}`.trim();
}

/**
 * Sign-in with ZKPassport: between the proof and the account (Face ID) the card's values wait here,
 * in this page's memory only (never storage), and are saved encrypted once the account is open.
 */
let pending: Omit<LocalIdentity, 'wallet'> | null = null;
export function setPendingIdentity(id: Omit<LocalIdentity, 'wallet'> | null): void { pending = id; }
export function takePendingIdentity(): Omit<LocalIdentity, 'wallet'> | null { const p = pending; pending = null; return p; }

/**
 * The short name of the person waiting to open an account ("Ana G.", the same one the gold tick shows
 * to everyone), for the name of the passkey made now: on a phone two people share, the phone's passkey
 * list then tells their passkeys apart instead of showing "Ledger Chat" twice (6 Dec 2026).
 */
export function pendingShortName(): string | null {
  if (!pending) return null;
  const clean = (v: string) => String(v || '').replace(/[<]+/g, ' ').replace(/\s+/g, ' ').trim();
  let given = clean(pending.firstname).split(' ')[0] || '';
  let surname = clean(pending.lastname);
  if (!given && surname) { const parts = surname.split(' '); given = parts[0]; surname = parts.slice(1).join(' '); }
  if (!given || given.length > 40) return null;
  const tc = (x: string) => x.toLowerCase().replace(/(^|[-'’])(\p{L})/gu, (_m, a: string, b: string) => a + b.toUpperCase());
  const initial = surname ? Array.from(surname)[0].toUpperCase() + '.' : '';
  return `${tc(given)}${initial ? ' ' + initial : ''}`;
}
