/**
 * lib/chat/pq-store.ts: where the post-quantum layer keeps its state on this device
 * (lib/crypto/pq-envelope/session.ts → PqStore).
 *
 * IndexedDB `hl-pq-v2` (v1 held a format that never left the tests, and is deleted). Every row is JSON encrypted with AES-256-GCM under a non-extractable key
 * generated in, and kept by, this browser profile (the same boundary as lib/chat/record-keys.ts):
 * a copy of the profile's files cannot use it; an unlocked profile on this device can. Rows are
 * namespaced by the signed-in inbox, so two accounts in one browser never share state.
 * wipePqStore() deletes everything (lib/settings/localWipe.ts, account deletion).
 *
 * A failure is not an absence: if the key or the row cannot be read, load() says so, and nothing is sent.
 * Taking it for "never turned on" would send in clear and write over the good state.
 */
import { emptyState, StaleStateError, type PqState, type PqStore } from '@/lib/crypto/pq-envelope/session';

const DB_NAME = 'hl-pq-v2';
const OLD_DB_NAMES = ['hl-pq-v1'];
const STATE = 'state';
const PLAIN = 'plain';
const META = 'meta';

interface Row {
  id: string;
  iv: Uint8Array;
  ct: Uint8Array;
  /** Of a state, in the clear, so that it can be compared inside the transaction that writes. */
  rev?: number;
}

function idb(): IDBFactory | null {
  try {
    return typeof indexedDB !== 'undefined' ? indexedDB : null;
  } catch {
    return null;
  }
}

let dbPromise: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  const factory = idb();
  if (!factory) return Promise.reject(new Error('No IndexedDB'));
  for (const old of OLD_DB_NAMES) try { factory.deleteDatabase(old); } catch { /* it was never there */ }
  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    const req = factory.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      for (const s of [STATE, PLAIN]) if (!db.objectStoreNames.contains(s)) db.createObjectStore(s, { keyPath: 'id' });
      if (!db.objectStoreNames.contains(META)) db.createObjectStore(META);
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      // The browser can close it by itself (storage cleared, the phone short of space): opened again when it is needed.
      db.onclose = () => { dbPromise = null; };
      resolve(db);
    };
    req.onerror = () => {
      dbPromise = null;
      reject(req.error || new Error('IndexedDB open failed'));
    };
  });
  return dbPromise;
}

/** A connection that was closed says so only when it is used: one more try with a new one. */
async function connected<T>(work: (db: IDBDatabase) => Promise<T>): Promise<T> {
  try { return await work(await open()); } catch (e) {
    if ((e as Error)?.name !== 'InvalidStateError') throw e;
    dbPromise = null;
    return work(await open());
  }
}

function request<T>(store: string, mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  return connected(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(store, mode);
        const req = run(tx.objectStore(store));
        let result: T;
        req.onsuccess = () => {
          result = req.result as T;
        };
        tx.oncomplete = () => resolve(result);
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error || new Error('IndexedDB transaction aborted'));
      }),
  );
}

let keyPromise: Promise<CryptoKey> | null = null;

function deviceKey(): Promise<CryptoKey> {
  if (keyPromise) return keyPromise;
  keyPromise = (async () => {
    const existing = await request<CryptoKey | undefined>(META, 'readonly', (s) => s.get('wrap'));
    if (existing) return existing;
    const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    // add, not put: if another tab created one meanwhile, this fails and the stored one is used.
    try {
      await request(META, 'readwrite', (s) => s.add(key, 'wrap'));
      return key;
    } catch {
      const again = await request<CryptoKey | undefined>(META, 'readonly', (s) => s.get('wrap'));
      if (!again) throw new Error('pq-store: no device key');
      return again;
    }
  })();
  keyPromise.catch(() => {
    keyPromise = null;
  });
  return keyPromise;
}

const enc = new TextEncoder();
const dec = new TextDecoder();

async function seal(id: string, value: unknown): Promise<Row> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(
    await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(id) }, await deviceKey(), enc.encode(JSON.stringify(value))),
  );
  return { id, iv, ct };
}

async function unseal<T>(row: Row | undefined): Promise<T | null> {
  if (!row) return null;
  const key = await deviceKey(); // out of the try: not having it now is not the same as a row that is not ours
  try {
    const plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: row.iv as unknown as BufferSource, additionalData: enc.encode(row.id) },
      key,
      row.ct as unknown as BufferSource,
    );
    return JSON.parse(dec.decode(plain)) as T;
  } catch {
    // A row that does not authenticate (altered, or from another profile's key) is treated as absent.
    return null;
  }
}

/** A PqStore for one signed-in inbox. */
export function createPqStore(namespace: string): PqStore {
  if (!namespace) throw new Error('pq-store: namespace required');
  const sid = (c: string) => `${namespace}|${c}`;
  const pid = (c: string, m: string) => `${namespace}|${c}|${m}`;
  return {
    async load(conversation) {
      const row = await request<Row | undefined>(STATE, 'readonly', (s) => s.get(sid(conversation)));
      if (!row) return null;
      const state = await unseal<PqState>(row);
      if (state?.v === 2) return state;
      // The row was altered. It says that the layer was on here: it starts over, and stays on.
      return { ...emptyState(), rev: row.rev ?? 0, enabled: true, started: true };
    },
    async save(conversation, state) {
      const id = sid(conversation);
      const row: Row = { ...(await seal(id, state)), rev: state.rev };
      await connected((db) => new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STATE, 'readwrite');
        const rows = tx.objectStore(STATE);
        const before = rows.get(id);
        let stale = false;
        before.onsuccess = () => {
          stale = ((before.result as Row | undefined)?.rev ?? 0) !== state.rev - 1;
          if (!stale) rows.put(row);
        };
        tx.oncomplete = () => (stale ? reject(new StaleStateError()) : resolve());
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error || new Error('IndexedDB transaction aborted'));
      }));
    },
    async getPlain(conversation, messageId) {
      return unseal<string>(await request<Row | undefined>(PLAIN, 'readonly', (s) => s.get(pid(conversation, messageId))));
    },
    async putPlain(conversation, messageId, text) {
      const row = await seal(pid(conversation, messageId), text);
      await request(PLAIN, 'readwrite', (s) => s.put(row));
    },
    async dropPlain(conversation, messageId) {
      await request(PLAIN, 'readwrite', (s) => s.delete(pid(conversation, messageId)));
    },
  };
}

/**
 * The text of these messages, gone from this device: a deleted message must not stay readable here. An empty
 * text takes its place, which the layer takes for "deleted" (its key was used up, so it could not be read again).
 */
export async function forgetPqTexts(messageIds: string[]): Promise<void> {
  if (!messageIds.length || !idb()) return;
  const gone = new Set(messageIds);
  const keys = await request<IDBValidKey[]>(PLAIN, 'readonly', (s) => s.getAllKeys());
  for (const key of keys) {
    const id = String(key);
    if (!gone.has(id.slice(id.lastIndexOf('|') + 1))) continue;
    const row = await seal(id, '');
    await request(PLAIN, 'readwrite', (s) => s.put(row));
  }
}

/** Deletes every post-quantum key, session and cached message on this device. */
export function wipePqStore(): Promise<void> {
  const factory = idb();
  if (!factory) return Promise.resolve();
  const closing = dbPromise;
  dbPromise = null;
  keyPromise = null;
  return (closing ? closing.then((db) => db.close()).catch(() => undefined) : Promise.resolve()).then(
    () =>
      new Promise<void>((resolve) => {
        const req = factory.deleteDatabase(DB_NAME);
        req.onsuccess = () => resolve();
        req.onerror = () => resolve();
        req.onblocked = () => resolve();
      }),
  );
}
