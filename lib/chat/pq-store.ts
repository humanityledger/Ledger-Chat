/**
 * lib/chat/pq-store.ts: where the post-quantum layer keeps its state on this device
 * (lib/crypto/pq-envelope/session.ts → PqStore).
 *
 * IndexedDB `hl-pq-v1`. Every row is JSON encrypted with AES-256-GCM under a non-extractable key
 * generated in, and kept by, this browser profile (the same boundary as lib/chat/record-keys.ts):
 * a copy of the profile's files cannot use it; an unlocked profile on this device can. Rows are
 * namespaced by the signed-in inbox, so two accounts in one browser never share state.
 * wipePqStore() deletes everything (lib/settings/localWipe.ts, account deletion).
 */
import type { PqState, PqStore } from '@/lib/crypto/pq-envelope/session';

const DB_NAME = 'hl-pq-v1';
const STATE = 'state';
const PLAIN = 'plain';
const META = 'meta';

interface Row {
  id: string;
  iv: Uint8Array;
  ct: Uint8Array;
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
      resolve(db);
    };
    req.onerror = () => {
      dbPromise = null;
      reject(req.error || new Error('IndexedDB open failed'));
    };
  });
  return dbPromise;
}

function request<T>(store: string, mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  return open().then(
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
  try {
    const plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: row.iv as unknown as BufferSource, additionalData: enc.encode(row.id) },
      await deviceKey(),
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
      return unseal<PqState>(await request<Row | undefined>(STATE, 'readonly', (s) => s.get(sid(conversation))));
    },
    async save(conversation, state) {
      const row = await seal(sid(conversation), state);
      await request(STATE, 'readwrite', (s) => s.put(row));
    },
    async getPlain(conversation, messageId) {
      return unseal<string>(await request<Row | undefined>(PLAIN, 'readonly', (s) => s.get(pid(conversation, messageId))));
    },
    async putPlain(conversation, messageId, text) {
      const row = await seal(pid(conversation, messageId), text);
      await request(PLAIN, 'readwrite', (s) => s.put(row));
    },
  };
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
