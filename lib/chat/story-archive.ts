/**
 * Design 154 (23 Dec 2026): archived stories. Ficha docs/plan/fichas/154-historias-archivadas.md.
 *
 * With the `story_archive` setting on, each of your devices that opens the Stories tab keeps a copy
 * of your own active stories (the text, or the photo or video already decrypted, the same bytes the
 * viewer shows). The copy is taken while the story is active, because after 24 hours our server no
 * longer has the media. The archive shows only stories that have expired; active ones stay in
 * "My status".
 *
 * Where it lives: IndexedDB `ledger-story-archive-<address>`, store `stories`, key `id`. Nothing is
 * sent anywhere and the archive is not synced between devices. Like the chat history kept on this
 * device, the copy is not encrypted in the browser's storage. "Delete all data" removes it
 * (lib/settings/localWipe.ts).
 */

export type ArchivedKind = 'text' | 'image' | 'video';

export interface ArchivedStory {
  id: string;
  kind: ArchivedKind;
  /** Text stories only. */
  text?: string;
  /** Photo and video stories only: the decrypted bytes. */
  blob?: Blob;
  mime?: string;
  createdAt: number;
  expiresAt: number;
  savedAt: number;
}

/** The fields of a story as the Stories tab has them (GET /api/chat/stories). */
export interface StoryLike {
  id: string;
  authorAddress: string;
  contentUrl: string;
  mediaType: string;
  createdAt: string | number;
  expiresAt: string | number;
}

export const STORY_ARCHIVE_DB_PREFIX = 'ledger-story-archive-';
const STORE = 'stories';

export function storyArchiveDbName(account: string): string {
  return `${STORY_ARCHIVE_DB_PREFIX}${String(account || '').toLowerCase()}`;
}

const toMs = (v: string | number): number => {
  const n = typeof v === 'number' ? v : new Date(v).getTime();
  return Number.isFinite(n) ? n : NaN;
};

const kindOf = (mediaType: string): ArchivedKind | null =>
  mediaType === 'text' ? 'text' : mediaType === 'image' ? 'image' : mediaType === 'video' ? 'video' : null;

/**
 * The stories this device should copy now: yours, still active, of a known kind, not already in
 * the archive. Text stories need some text; dates must parse. Order is kept.
 */
export function storiesToArchive<S extends StoryLike>(stories: readonly S[], me: string, archivedIds: ReadonlySet<string>, now: number): S[] {
  const mine = String(me || '').toLowerCase();
  if (!mine) return [];
  const seen = new Set<string>();
  return stories.filter((s) => {
    if (!s || typeof s.id !== 'string' || !s.id || seen.has(s.id) || archivedIds.has(s.id)) return false;
    if (String(s.authorAddress || '').toLowerCase() !== mine) return false;
    const kind = kindOf(s.mediaType);
    if (!kind) return false;
    if (kind === 'text' && !String(s.contentUrl || '').trim()) return false;
    const created = toMs(s.createdAt);
    const expires = toMs(s.expiresAt);
    if (!Number.isFinite(created) || !Number.isFinite(expires) || expires <= now) return false;
    seen.add(s.id);
    return true;
  });
}

/** The archive entry for a text story, or the frame of a media one (the caller adds blob and mime). */
export function archiveEntryFor(s: StoryLike, now: number): ArchivedStory | null {
  const kind = kindOf(s.mediaType);
  if (!kind || !s.id) return null;
  const createdAt = toMs(s.createdAt);
  const expiresAt = toMs(s.expiresAt);
  if (!Number.isFinite(createdAt) || !Number.isFinite(expiresAt)) return null;
  const base: ArchivedStory = { id: s.id, kind, createdAt, expiresAt, savedAt: now };
  if (kind === 'text') {
    const text = String(s.contentUrl || '');
    return text.trim() ? { ...base, text } : null;
  }
  return base;
}

/** What the archive sheet shows: only expired stories, newest first. */
export function expiredArchive(entries: readonly ArchivedStory[], now: number): ArchivedStory[] {
  return entries.filter((e) => e.expiresAt <= now).sort((a, b) => b.createdAt - a.createdAt || (a.id < b.id ? -1 : 1));
}

/** "13 dic", "13 Dez.", "13 дек.", "12月13日": the day each story was posted, in the app's language. */
export function archiveDayLabel(ms: number, locale: string, now: number): string {
  const d = new Date(ms);
  const sameYear = d.getFullYear() === new Date(now).getFullYear();
  try {
    return new Intl.DateTimeFormat(locale, sameYear ? { day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short', year: 'numeric' }).format(d);
  } catch {
    return d.toISOString().slice(0, 10);
  }
}

// ── Storage ─────────────────────────────────────────────────────────────────

function defaultFactory(): IDBFactory | null {
  try { return typeof indexedDB !== 'undefined' ? indexedDB : null; } catch { return null; }
}

function openDb(account: string, factory: IDBFactory): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = factory.open(storyArchiveDbName(account), 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'id' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Could not open the story archive'));
    req.onblocked = () => reject(new Error('The story archive is blocked'));
  });
}

function run<T>(account: string, factory: IDBFactory | null, mode: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  if (!factory || !account) return Promise.reject(new Error('No IndexedDB'));
  return openDb(account, factory).then((db) => new Promise<T | undefined>((resolve, reject) => {
    let result: T | undefined;
    const tx = db.transaction(STORE, mode);
    const req = fn(tx.objectStore(STORE));
    if (req) req.onsuccess = () => { result = req.result; };
    tx.oncomplete = () => { db.close(); resolve(result); };
    tx.onerror = () => { db.close(); reject(tx.error || new Error('Story archive error')); };
    tx.onabort = () => { db.close(); reject(tx.error || new Error('Story archive aborted')); };
  }));
}

export interface StoryArchiveStore {
  list(): Promise<ArchivedStory[]>;
  /** Same id twice keeps one entry (the newer copy). */
  put(entry: ArchivedStory): Promise<void>;
  remove(id: string): Promise<void>;
  clear(): Promise<void>;
}

const isEntry = (v: unknown): v is ArchivedStory => {
  const e = v as ArchivedStory;
  return !!e && typeof e.id === 'string' && (e.kind === 'text' || e.kind === 'image' || e.kind === 'video')
    && Number.isFinite(e.createdAt) && Number.isFinite(e.expiresAt);
};

export function storyArchive(account: string, factory: IDBFactory | null = defaultFactory()): StoryArchiveStore {
  const a = String(account || '').toLowerCase();
  return {
    list: async () => ((await run<unknown[]>(a, factory, 'readonly', (s) => s.getAll())) || []).filter(isEntry),
    put: async (entry) => { await run(a, factory, 'readwrite', (s) => s.put(entry)); },
    remove: async (id) => { await run(a, factory, 'readwrite', (s) => s.delete(id)); },
    clear: async () => { await run(a, factory, 'readwrite', (s) => s.clear()); },
  };
}

/** "Delete all data": removes this account's archive from this device. Never throws. */
export function deleteStoryArchive(account: string, factory: IDBFactory | null = defaultFactory()): Promise<void> {
  return new Promise((resolve) => {
    if (!factory || !account) return resolve();
    try {
      const req = factory.deleteDatabase(storyArchiveDbName(account));
      req.onsuccess = req.onerror = req.onblocked = () => resolve();
    } catch {
      resolve();
    }
  });
}
