/**
 * lib/chat/share-target.ts: text shared into Ledger Chat from another app (9 Dec 2026).
 *
 * The installed app is a share target (manifest `share_target`, POST to /share-target). The service
 * worker (public/sw.js) reads the title, text and link of the share, keeps them on this device in the
 * Cache Storage entry below and opens /chat?shared=1. The shared words never reach our server: the
 * POST is answered by the worker, and app/share-target/route.ts, which only runs without a worker,
 * redirects without reading the body.
 *
 * Nothing is sent by itself. The chat shows what was shared; the person opens a chat and chooses
 * "Add to this message" (it goes into the box, where they can still edit or delete it) or Discard.
 */

/** Must match SHARE_CACHE and SHARE_KEY in public/sw.js. */
export const SHARE_CACHE = 'hl-share';
export const SHARE_KEY = '/__share/pending';
/** The longest shared text taken into a message, in characters (drafts sync up to 4,000). */
export const SHARE_MAX_CHARS = 4000;
/** A share older than this is dropped rather than shown: the person has moved on. */
export const SHARE_TTL_MS = 30 * 60_000;

export interface SharedPayload {
  title?: unknown;
  text?: unknown;
  url?: unknown;
  at?: unknown;
}

const str = (v: unknown): string => (typeof v === 'string' ? v.replace(/\r\n?/g, '\n').trim() : '');

/** Cuts to `max` characters without splitting a character made of two UTF-16 units. */
export function capChars(s: string, max = SHARE_MAX_CHARS): string {
  const chars = Array.from(s);
  return chars.length <= max ? s : chars.slice(0, max).join('').trimEnd();
}

/**
 * One message from a share. The text first; the link after it unless the text already holds it; the
 * title only when there is no text (apps often send a page title next to its link). Null when empty.
 */
export function composeShared(p: SharedPayload | null | undefined): string | null {
  if (!p || typeof p !== 'object') return null;
  const title = str(p.title);
  const text = str(p.text);
  const url = str(p.url);
  const lines: string[] = [];
  if (text) lines.push(text);
  else if (title) lines.push(title);
  if (url && !text.includes(url)) lines.push(url);
  const out = lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  return out ? capChars(out) : null;
}

/** True when the share was kept recently by this device's worker (a clock in the future is refused too). */
export function isFreshShare(p: SharedPayload | null | undefined, now: number = Date.now()): boolean {
  const at = p && typeof p === 'object' ? p.at : undefined;
  return typeof at === 'number' && Number.isFinite(at) && at <= now + 60_000 && now - at <= SHARE_TTL_MS;
}

/** What the message box holds after adding a share: the share alone, or the draft, a new line, the share. */
export function mergeIntoDraft(current: string, shared: string): string {
  const base = (current ?? '').replace(/\s+$/, '');
  return base ? `${base}\n${shared}` : shared;
}

type CacheStore = Pick<CacheStorage, 'open'>;
const cachesOf = (impl?: CacheStore): CacheStore | null =>
  impl ?? (typeof globalThis !== 'undefined' && 'caches' in globalThis ? (globalThis.caches as CacheStore) : null);

/** Removes the kept share, if any. */
export async function clearPendingShare(impl?: CacheStore): Promise<void> {
  const c = cachesOf(impl);
  if (!c) return;
  try {
    await (await c.open(SHARE_CACHE)).delete(SHARE_KEY);
  } catch {
    /* nothing kept */
  }
  emit(null);
}

/**
 * The shared text waiting on this device, without removing it (a reload keeps it). A share that is
 * stale, unreadable or empty is removed and gives null.
 */
export async function peekPendingShare(impl?: CacheStore, now: number = Date.now()): Promise<string | null> {
  const c = cachesOf(impl);
  if (!c) return null;
  try {
    const cache = await c.open(SHARE_CACHE);
    const res = await cache.match(SHARE_KEY);
    if (!res) return null;
    let payload: SharedPayload | null = null;
    try {
      payload = (await res.json()) as SharedPayload;
    } catch {
      payload = null;
    }
    const text = isFreshShare(payload, now) ? composeShared(payload) : null;
    if (!text) await cache.delete(SHARE_KEY).catch(() => false);
    return text;
  } catch {
    return null;
  }
}

/* Both banners (chat list and message box) show the same share and disappear together. */
type Listener = (text: string | null) => void;
const listeners = new Set<Listener>();
function emit(text: string | null) {
  for (const l of listeners) l(text);
}
export function onPendingShare(l: Listener): () => void {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}
