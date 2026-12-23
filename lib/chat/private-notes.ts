/**
 * lib/chat/private-notes.ts — "Private Notes": a chat with yourself that never leaves this device.
 *
 * Reserved id PRIVATE_NOTES_PEER_ID ('__private_notes__'). It is not a peer: nothing about it is
 * ever sent to XMTP or to /api as a peer (no inbox lookup, no profile fetch, no typing or read
 * receipts). Callers use isPrivateNotesPeer() as a guard before any network path. The one network
 * use is the device sync of a large attachment: its bytes are encrypted on this device first and
 * stored as ciphertext at /api/chat/attachments; the key travels only inside the person's own
 * encrypted sync channel (serializeNoteForSyncWithMedia).
 *
 * Storage: IndexedDB database hl_private_notes_v1_<wallet>, one per account, so notes never mix
 * between wallets on a shared browser. Each note (text and attachment bytes) is encrypted with
 * AES-GCM under a non-extractable key created on this device and kept in the same database.
 */

import {
  decryptAttachment,
  encryptAttachment,
  type AttachmentMessage,
} from '@/lib/chat/remote-attachment';
import { recordDataUsage } from '@/lib/chat/data-usage';

export const PRIVATE_NOTES_PEER_ID = '__private_notes__';
export const PRIVATE_NOTES_NAME = 'Private Notes';
export const PRIVATE_NOTES_UPDATED_EVENT = 'ledger:private-notes-updated';

export function isPrivateNotesPeer(peer: unknown): boolean {
  return typeof peer === 'string' && peer.trim().toLowerCase() === PRIVATE_NOTES_PEER_ID;
}

export type NoteKind = 'text' | 'check' | 'image' | 'audio' | 'file';

export interface Note {
  id: string;
  kind: NoteKind;
  text: string;
  createdAt: number;
  updatedAt: number;
  pinned?: boolean;
  starred?: boolean;
  /** Checklist items only. */
  done?: boolean;
  /** Attachments: decrypted bytes, kept as a Blob in memory only. */
  blob?: Blob;
  mime?: string;
  name?: string;
  size?: number;
}

/** What is stored: id and time in the clear (for ordering), everything else encrypted. */
export interface StoredNote {
  id: string;
  createdAt: number;
  iv: Uint8Array;
  data: ArrayBuffer;
  blobIv?: Uint8Array;
  blobData?: ArrayBuffer;
}

export interface NotesBackend {
  getAll(): Promise<StoredNote[]>;
  put(rec: StoredNote): Promise<void>;
  delete(id: string): Promise<void>;
  clear(): Promise<void>;
  getKey(): Promise<CryptoKey | undefined>;
  setKey(k: CryptoKey): Promise<void>;
}

export function notesDbName(wallet: string): string {
  return `hl_private_notes_v1_${String(wallet || 'anon').toLowerCase()}`;
}

export function memoryNotesBackend(): NotesBackend {
  const recs = new Map<string, StoredNote>();
  let key: CryptoKey | undefined;
  return {
    async getAll() { return [...recs.values()]; },
    async put(r) { recs.set(r.id, r); },
    async delete(id) { recs.delete(id); },
    async clear() { recs.clear(); },
    async getKey() { return key; },
    async setKey(k) { key = k; },
  };
}

export function indexedDbNotesBackend(wallet: string): NotesBackend {
  let dbp: Promise<IDBDatabase> | null = null;
  const db = () =>
    (dbp ??= new Promise<IDBDatabase>((resolve, reject) => {
      const r = indexedDB.open(notesDbName(wallet), 1);
      r.onupgradeneeded = () => {
        const d = r.result;
        if (!d.objectStoreNames.contains('notes')) d.createObjectStore('notes', { keyPath: 'id' });
        if (!d.objectStoreNames.contains('keys')) d.createObjectStore('keys');
      };
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    }));
  const run = async <T>(store: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest): Promise<T> => {
    const d = await db();
    return new Promise<T>((resolve, reject) => {
      const req = fn(d.transaction(store, mode).objectStore(store));
      req.onsuccess = () => resolve(req.result as T);
      req.onerror = () => reject(req.error);
    });
  };
  return {
    getAll: () => run<StoredNote[]>('notes', 'readonly', (s) => s.getAll()),
    put: async (r) => { await run('notes', 'readwrite', (s) => s.put(r)); },
    delete: async (id) => { await run('notes', 'readwrite', (s) => s.delete(id)); },
    clear: async () => { await run('notes', 'readwrite', (s) => s.clear()); },
    getKey: () => run<CryptoKey | undefined>('keys', 'readonly', (s) => s.get('k')),
    setKey: async (k) => { await run('keys', 'readwrite', (s) => s.put(k, 'k')); },
  };
}

function newId(): string {
  const a = new Uint8Array(10);
  crypto.getRandomValues(a);
  return `n_${Date.now().toString(36)}_${Array.from(a, (b) => b.toString(16).padStart(2, '0')).join('')}`;
}

type Meta = Omit<Note, 'blob' | 'id' | 'createdAt'>;

export class PrivateNotesStore {
  private keyP: Promise<CryptoKey> | null = null;
  constructor(private backend: NotesBackend) {}

  private key(): Promise<CryptoKey> {
    return (this.keyP ??= (async () => {
      const have = await this.backend.getKey();
      if (have) return have;
      const k = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
      await this.backend.setKey(k);
      return k;
    })());
  }

  private async seal(note: Note): Promise<StoredNote> {
    const key = await this.key();
    const meta: Meta = {
      kind: note.kind, text: note.text, updatedAt: note.updatedAt,
      pinned: note.pinned, starred: note.starred, done: note.done, mime: note.mime, name: note.name, size: note.size,
    };
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(meta)));
    const rec: StoredNote = { id: note.id, createdAt: note.createdAt, iv, data };
    if (note.blob) {
      const blobIv = crypto.getRandomValues(new Uint8Array(12));
      rec.blobIv = blobIv;
      rec.blobData = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: blobIv }, key, await note.blob.arrayBuffer());
    }
    return rec;
  }

  private async open(rec: StoredNote): Promise<Note | null> {
    try {
      const key = await this.key();
      const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: rec.iv as BufferSource }, key, rec.data);
      const meta = JSON.parse(new TextDecoder().decode(plain)) as Meta;
      const note: Note = { ...meta, id: rec.id, createdAt: rec.createdAt };
      if (rec.blobData && rec.blobIv) {
        const bytes = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: rec.blobIv as BufferSource }, key, rec.blobData);
        note.blob = new Blob([bytes], { type: meta.mime || 'application/octet-stream' });
      }
      return note;
    } catch {
      return null; // a record from another key (another browser profile restore) is skipped
    }
  }

  async list(): Promise<Note[]> {
    const recs = await this.backend.getAll();
    const notes = (await Promise.all(recs.map((r) => this.open(r)))).filter((n): n is Note => !!n);
    return sortNotes(notes);
  }

  async add(input: { kind?: NoteKind; text?: string; blob?: Blob; name?: string; at?: number }): Promise<Note> {
    const now = input.at ?? Date.now();
    const note: Note = {
      id: newId(),
      kind: input.kind ?? (input.blob ? blobKind(input.blob) : 'text'),
      text: (input.text ?? '').slice(0, 20_000),
      createdAt: now,
      updatedAt: now,
      ...(input.kind === 'check' ? { done: false } : {}),
      ...(input.blob ? { blob: input.blob, mime: input.blob.type, name: input.name, size: input.blob.size } : {}),
    };
    await this.backend.put(await this.seal(note));
    return note;
  }

  async update(note: Note, patch: Partial<Pick<Note, 'text' | 'pinned' | 'starred' | 'done'>>): Promise<Note> {
    const next: Note = { ...note, ...patch, updatedAt: Date.now() };
    await this.backend.put(await this.seal(next));
    return next;
  }

  remove(id: string): Promise<void> { return this.backend.delete(id); }
  clear(): Promise<void> { return this.backend.clear(); }

  /** Upsert a note (put replaces if the id already exists). Used by cross-device sync. */
  async upsert(note: Note): Promise<void> {
    await this.backend.put(await this.seal(note));
  }
}

export function blobKind(b: Blob): NoteKind {
  if (b.type.startsWith('image/')) return 'image';
  if (b.type.startsWith('audio/')) return 'audio';
  return 'file';
}

/** Pinned notes first, then oldest to newest (a chat reads top to bottom). */
export function sortNotes(notes: readonly Note[]): Note[] {
  return [...notes].sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned) || a.createdAt - b.createdAt);
}

export function searchNotes(notes: readonly Note[], q: string): Note[] {
  const needle = q.trim().toLowerCase();
  if (!needle) return [...notes];
  return notes.filter((n) => n.text.toLowerCase().includes(needle) || (n.name ?? '').toLowerCase().includes(needle));
}

const URL_RE = /\bhttps?:\/\/[^\s<>"'`]+[^\s<>"'`.,;:!?)\]]/gi;
/** Split text into plain and link parts for rendering. */
export function linkify(text: string): { text: string; href?: string }[] {
  const out: { text: string; href?: string }[] = [];
  let last = 0;
  for (const m of text.matchAll(URL_RE)) {
    const i = m.index ?? 0;
    if (i > last) out.push({ text: text.slice(last, i) });
    out.push({ text: m[0], href: m[0] });
    last = i + m[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last) });
  return out;
}

export type ExportFormat = 'md' | 'txt' | 'json';

// ── Cross-device sync helpers ────────────────────────────────────────────────

const accountStores = new Map<string, PrivateNotesStore>();

/** Single shared encrypted store instance per wallet address (used by both UI and background SyncRuntime). */
export function getNotesStore(wallet: string): PrivateNotesStore {
  const k = String(wallet || 'anon').toLowerCase();
  let s = accountStores.get(k);
  if (!s) {
    const ok = typeof indexedDB !== 'undefined' && typeof crypto !== 'undefined' && !!crypto.subtle;
    s = new PrivateNotesStore(ok ? indexedDbNotesBackend(k) : memoryNotesBackend());
    accountStores.set(k, s);
  }
  return s;
}

export function notifyPrivateNotesUpdated(wallet: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(new CustomEvent(PRIVATE_NOTES_UPDATED_EVENT, { detail: { wallet: wallet.toLowerCase() } }));
  } catch { /* ignore */ }
}

const INLINE_BLOB_LIMIT = 42_000;
const ATT_URL_RE = /^\/api\/chat\/attachments\/[0-9a-f]{32}$/;

function bytesToBase64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

interface SyncedAttachmentRef {
  url: string;
  contentDigest: string;
  secret: string;
  salt: string;
  nonce: string;
  contentLength: number;
  mimeType: string;
  filename: string;
}

/**
 * Serialize a note synchronously for the LWW sync transport (metadata & text).
 */
export function serializeNoteForSync(note: Note): string {
  return JSON.stringify({
    id: note.id,
    kind: note.kind,
    text: note.text,
    pinned: note.pinned,
    starred: note.starred,
    done: note.done,
    updatedAt: note.updatedAt,
    createdAt: note.createdAt,
    mime: note.mime,
    name: note.name,
    size: note.size,
  });
}

/**
 * Serialize a note including any attached photo, voice note, or file for E2EE XMTP sync.
 * Small blobs (≤42 KB) travel inline inside the XMTP frame; larger blobs are encrypted
 * client-side via AES-256-GCM before upload to /api/chat/attachments with keys kept inside XMTP.
 */
export async function serializeNoteForSyncWithMedia(note: Note): Promise<string> {
  const base: Record<string, unknown> = {
    id: note.id,
    kind: note.kind,
    text: note.text,
    pinned: note.pinned,
    starred: note.starred,
    done: note.done,
    updatedAt: note.updatedAt,
    createdAt: note.createdAt,
    mime: note.mime,
    name: note.name,
    size: note.size,
  };
  if (note.blob && note.blob.size > 0) {
    try {
      const bytes = new Uint8Array(await note.blob.arrayBuffer());
      if (bytes.byteLength <= INLINE_BLOB_LIMIT) {
        base.b64 = bytesToBase64(bytes);
      } else if (typeof fetch === 'function') {
        const enc = await encryptAttachment(bytes);
        const res = await fetch('/api/chat/attachments', {
          method: 'POST',
          headers: { 'Content-Type': 'application/octet-stream' },
          credentials: 'include',
          body: new Uint8Array(enc.ciphertext),
        });
        if (res.ok) {
          const data = await res.json();
          if (typeof data?.url === 'string' && ATT_URL_RE.test(data.url)) {
            base.att = {
              url: data.url,
              contentDigest: enc.contentDigest,
              secret: enc.secret,
              salt: enc.salt,
              nonce: enc.nonce,
              contentLength: bytes.byteLength,
              mimeType: note.mime || note.blob.type || 'application/octet-stream',
              filename: note.name || 'attachment',
            } satisfies SyncedAttachmentRef;
          }
        }
      }
    } catch {
      // Metadata & text still sync even if attachment upload fails/offline.
    }
  }
  return JSON.stringify(base);
}

/**
 * Apply a remote note op into the local encrypted store for `wallet`.
 * Uses LWW: only overwrites if remote updatedAt > local updatedAt.
 */
export async function applyRemoteNote(wallet: string, payload: string): Promise<boolean> {
  try {
    const remote = JSON.parse(payload) as Note & { deleted?: boolean; b64?: string; att?: SyncedAttachmentRef };
    if (!remote?.id || typeof remote.updatedAt !== 'number' || typeof remote.createdAt !== 'number') return false;
    const store = getNotesStore(wallet);
    const all = await store.list();
    const existing = all.find((n) => n.id === remote.id);
    if (existing && existing.updatedAt >= remote.updatedAt) return false;
    if (remote.deleted) {
      if (!existing) return false;
      await store.remove(remote.id).catch(() => {});
      notifyPrivateNotesUpdated(wallet);
      return true;
    }
    let blob: Blob | undefined = existing?.blob;
    if (!blob && typeof remote.b64 === 'string' && remote.b64.length > 0) {
      try {
        blob = new Blob([new Uint8Array(base64ToBytes(remote.b64))], {
          type: remote.mime || 'application/octet-stream',
        });
      } catch { /* ignore */ }
    } else if (!blob && remote.att && ATT_URL_RE.test(remote.att.url) && typeof fetch === 'function') {
      try {
        const res = await fetch(remote.att.url, { credentials: 'include' });
        if (res.ok) {
          const cipher = new Uint8Array(await res.arrayBuffer());
          const plain = await decryptAttachment(cipher, remote.att as Pick<AttachmentMessage, 'contentDigest' | 'secret' | 'salt' | 'nonce'>);
          recordDataUsage('files', cipher.byteLength, { digest: remote.att.contentDigest }); // design 222
          blob = new Blob([new Uint8Array(plain)], {
            type: remote.att.mimeType || remote.mime || 'application/octet-stream',
          });
        }
      } catch { /* ignore */ }
    }
    const hydrated: Note = {
      id: remote.id,
      kind: remote.kind || 'text',
      text: typeof remote.text === 'string' ? remote.text : '',
      createdAt: remote.createdAt,
      updatedAt: remote.updatedAt,
      ...(remote.pinned !== undefined ? { pinned: !!remote.pinned } : {}),
      ...(remote.starred !== undefined ? { starred: !!remote.starred } : {}),
      ...(remote.done !== undefined ? { done: !!remote.done } : {}),
      ...(remote.mime ? { mime: remote.mime } : {}),
      ...(remote.name ? { name: remote.name } : {}),
      ...(typeof remote.size === 'number' ? { size: remote.size } : {}),
      ...(blob ? { blob } : {}),
    };
    await store.upsert(hydrated);
    notifyPrivateNotesUpdated(wallet);
    return true;
  } catch {
    return false;
  }
}

export async function applyRemoteNoteDelete(wallet: string, id: string, deletedAt = Date.now()): Promise<boolean> {
  try {
    const store = getNotesStore(wallet);
    const all = await store.list();
    const existing = all.find((n) => n.id === id);
    if (!existing || existing.updatedAt > deletedAt) return false;
    await store.remove(id);
    notifyPrivateNotesUpdated(wallet);
    return true;
  } catch {
    return false;
  }
}

/**
 * Apply a remote notes_clear op: remove all notes older than or equal to clearedAt.
 */
export async function applyRemoteNotesClear(wallet: string, clearedAt: number): Promise<boolean> {
  try {
    const store = getNotesStore(wallet);
    const all = await store.list();
    let changed = false;
    for (const n of all) {
      if (n.updatedAt <= clearedAt) {
        await store.remove(n.id).catch(() => {});
        changed = true;
      }
    }
    if (changed) notifyPrivateNotesUpdated(wallet);
    return changed;
  } catch {
    return false;
  }
}

export async function exportNotesForSync(wallet: string): Promise<Array<{ id: string; payload: string; updatedAt: number }>> {
  try {
    const all = await getNotesStore(wallet).list();
    const out: Array<{ id: string; payload: string; updatedAt: number }> = [];
    for (const n of all) {
      const payload = n.blob && n.blob.size > 0
        ? await serializeNoteForSyncWithMedia(n)
        : serializeNoteForSync(n);
      out.push({ id: n.id, payload, updatedAt: n.updatedAt });
    }
    return out;
  } catch {
    return [];
  }
}

export function formatExport(notes: readonly Note[], format: ExportFormat): string {
  const sorted = [...notes].sort((a, b) => a.createdAt - b.createdAt);
  const when = (t: number) => new Date(t).toISOString().replace('T', ' ').slice(0, 16);
  const label = (n: Note) =>
    n.kind === 'check' ? `${n.done ? '[x]' : '[ ]'} ${n.text}` : n.kind === 'text' ? n.text : `${n.text ? n.text + ' ' : ''}(${n.kind}: ${n.name || n.mime || 'attachment'})`;
  if (format === 'json') {
    return JSON.stringify(
      sorted.map(({ blob: _b, ...rest }) => rest),
      null,
      2,
    );
  }
  if (format === 'md') {
    return `# ${PRIVATE_NOTES_NAME}\n\n` + sorted.map((n) => `- ${n.pinned ? '📌 ' : ''}${n.starred ? '★ ' : ''}${label(n)}  \n  _${when(n.createdAt)}_`).join('\n') + '\n';
  }
  return sorted.map((n) => `[${when(n.createdAt)}] ${label(n)}`).join('\n') + '\n';
}
