/**
 * lib/assistant/store.ts: what this device keeps, and nothing else does.
 *
 * IndexedDB "ledger-agent-v1". The Anthropic key, the conversations, the files and the choices are encrypted with
 * AES-256-GCM under a key created here that the browser never hands out, and each record is tied to its name, so
 * one cannot be put in the place of another. What was spent each month is a plain number: two tabs must be able to add
 * to it at once. This protects a copy of the disk, not against code running inside this site, nor against someone
 * holding the unlocked phone. Nothing is synced to other devices.
 */
import { CAPS_USD, DEFAULT_CAP_MICRO } from './budget';
import { DEFAULT_MODEL, modelOf } from './models';
import type { Chat, Prefs } from './types';

export const DB_NAME = 'ledger-agent-v1';
/** Raise it when what the person agreed to changes: they are asked again. */
export const CONSENT = 1;
export const DEFAULT_PREFS: Prefs = { consent: 0, model: DEFAULT_MODEL, cap: DEFAULT_CAP_MICRO, search: false, about: '' };

type Sealed = { id: string; iv: Uint8Array; data: ArrayBuffer };
const enc = new TextEncoder();
let opening: Promise<IDBDatabase> | null = null;

function db(): Promise<IDBDatabase> {
  return (opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const r = indexedDB.open(DB_NAME, 1);
    r.onupgradeneeded = () => {
      r.result.createObjectStore('keys');
      r.result.createObjectStore('sealed', { keyPath: 'id' });
      r.result.createObjectStore('spend');
    };
    r.onsuccess = () => {
      const d = r.result;
      const drop = () => { opening = null; };
      d.onversionchange = () => { d.close(); drop(); }; // another tab is erasing everything
      d.onclose = drop;
      resolve(d);
    };
    r.onerror = () => { opening = null; reject(r.error); };
  }));
}

/** One transaction: `fn` starts it and `set` gives its result, which counts only once it is on disk. */
async function tx<T>(store: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore, set: (v: T) => void) => void): Promise<T | undefined> {
  const d = await db();
  return new Promise((resolve, reject) => {
    let out: T | undefined;
    const t = d.transaction(store, mode);
    t.oncomplete = () => resolve(out);
    t.onerror = t.onabort = () => reject(t.error);
    fn(t.objectStore(store), (v) => { out = v; });
  });
}

async function deviceKey(): Promise<CryptoKey> {
  const have = await tx<CryptoKey>('keys', 'readonly', (s, set) => { const r = s.get('k'); r.onsuccess = () => set(r.result); });
  if (have) return have;
  const made = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  // Two tabs opening for the first time: the first one to arrive wins, and both use its key.
  return (await tx<CryptoKey>('keys', 'readwrite', (s, set) => {
    const r = s.get('k');
    r.onsuccess = () => { if (r.result) set(r.result); else { s.put(made, 'k'); set(made); } };
  }))!;
}

async function seal(id: string, bytes: BufferSource): Promise<void> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(id) }, await deviceKey(), bytes);
  await tx('sealed', 'readwrite', (s) => { s.put({ id, iv, data } satisfies Sealed); });
}

async function unseal(rec: Sealed | undefined): Promise<ArrayBuffer | null> {
  if (!rec) return null;
  try {
    return await crypto.subtle.decrypt({ name: 'AES-GCM', iv: rec.iv as BufferSource, additionalData: enc.encode(rec.id) }, await deviceKey(), rec.data);
  } catch { return null; } // written under a key this browser no longer has
}

const read = async (id: string): Promise<ArrayBuffer | null> => unseal(await tx<Sealed>('sealed', 'readonly', (s, set) => { const r = s.get(id); r.onsuccess = () => set(r.result); }));
const json = <T,>(b: ArrayBuffer | null): T | null => { try { return b ? (JSON.parse(new TextDecoder().decode(b)) as T) : null; } catch { return null; } };
const sealJson = (id: string, v: unknown) => seal(id, enc.encode(JSON.stringify(v)) as BufferSource);
const drop = (...ids: string[]) => tx('sealed', 'readwrite', (s) => { for (const id of ids) s.delete(id); });

export async function saveKey(key: string): Promise<void> { await sealJson('key', { key }); }
export async function loadKey(): Promise<string | null> { return json<{ key: string }>(await read('key'))?.key ?? null; }
export async function forgetKey(): Promise<void> { await drop('key'); }

/** Whatever was stored, the result is always usable: a limit nobody offered falls back to the default one. */
export function cleanPrefs(v: Partial<Prefs> | null): Prefs {
  const p = { ...DEFAULT_PREFS, ...(v ?? {}) };
  return {
    consent: p.consent === CONSENT ? CONSENT : 0,
    model: modelOf(p.model).id,
    cap: CAPS_USD.some((c) => c * 1e6 === p.cap) ? p.cap : DEFAULT_CAP_MICRO,
    search: p.search === true,
    about: typeof p.about === 'string' ? p.about.slice(0, 1_000) : '',
  };
}
export async function loadPrefs(): Promise<Prefs> { return cleanPrefs(json<Partial<Prefs>>(await read('prefs'))); }
export async function savePrefs(p: Prefs): Promise<void> { await sealJson('prefs', cleanPrefs(p)); }

export async function saveChat(c: Chat): Promise<void> { await sealJson(`chat:${c.id}`, c); }
export async function listChats(): Promise<Chat[]> {
  const recs = (await tx<Sealed[]>('sealed', 'readonly', (s, set) => { const r = s.getAll(IDBKeyRange.bound('chat:', 'chat:\uffff')); r.onsuccess = () => set(r.result); })) ?? [];
  const chats = await Promise.all(recs.map(async (r) => json<Chat>(await unseal(r))));
  return chats.filter((c): c is Chat => !!c && Array.isArray(c.turns)).sort((a, b) => b.at - a.at);
}
const filesOf = (c: Chat): string[] => c.turns.flatMap((t) => (t.role === 'user' ? (t.files ?? []).map((f) => `file:${f.id}`) : []));
export async function deleteChat(c: Chat): Promise<void> { await drop(`chat:${c.id}`, ...filesOf(c)); }
export async function deleteAllChats(): Promise<void> {
  await tx('sealed', 'readwrite', (s) => { s.delete(IDBKeyRange.bound('chat:', 'chat:\uffff')); s.delete(IDBKeyRange.bound('file:', 'file:\uffff')); });
}

export async function saveFile(id: string, bytes: Uint8Array): Promise<void> { await seal(`file:${id}`, bytes as BufferSource); }
export async function loadFile(id: string): Promise<Uint8Array | null> { const b = await read(`file:${id}`); return b ? new Uint8Array(b) : null; }

export async function spentIn(month: string): Promise<number> {
  return (await tx<number>('spend', 'readonly', (s, set) => { const r = s.get(month); r.onsuccess = () => set(Number(r.result) || 0); })) ?? 0;
}
/** Read and written in one transaction, so two tabs never lose a cost. Returns the new total. */
export async function addSpend(month: string, micro: number): Promise<number> {
  const more = Number.isFinite(micro) && micro > 0 ? Math.ceil(micro) : 0;
  return (await tx<number>('spend', 'readwrite', (s, set) => {
    const r = s.get(month);
    r.onsuccess = () => { const total = (Number(r.result) || 0) + more; s.put(total, month); set(total); };
  })) ?? more;
}

/** Everything: the key, the conversations, the files, the choices and the counters. */
export async function eraseAll(): Promise<void> {
  const open = opening; opening = null;
  if (open) { try { (await open).close(); } catch { opening = null; } }
  await new Promise<void>((resolve, reject) => {
    const r = indexedDB.deleteDatabase(DB_NAME);
    r.onsuccess = () => resolve();
    r.onerror = () => reject(r.error);
  });
}

export const newId = (): string => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');
