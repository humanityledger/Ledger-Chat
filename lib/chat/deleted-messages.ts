/**
 * lib/chat/deleted-messages.ts
 *
 * Persistent deletion and revocation helpers for Ledger Chat.
 * Guarantees that messages deleted for the local user ("Delete for me")
 * or revoked by their original author ("Delete for everyone") never resurrect
 * upon conversation reloads, page refreshes, or XMTP network re-fetches.
 */

export const MAX_DELETED_IDS = 2000;
/**
 * D14 (18 Dec 2026): what leaves the list of full ids is kept as a 64-bit digest instead of being
 * dropped, so the 2,001st deletion no longer brings the first deleted message back. 20,000 digests
 * are 340 KB at most per list.
 */
export const MAX_SPILLED_IDS = 20_000;

function getStorage(): Storage | undefined {
  if (typeof window !== 'undefined' && window.localStorage) {
    return window.localStorage;
  }
  return undefined;
}

export function scopeFor(peer?: string | null): string {
  return (peer || 'global').toLowerCase().trim();
}

export function getDeletedKey(peer?: string | null): string {
  return `hl_deleted_msg_${scopeFor(peer)}`;
}

export function getRevokedKey(): string {
  return 'hl_revoked_msg_global';
}

/** Where ids that left a list are kept, as digests. */
export function spillKeyFor(key: string): string {
  return `${key}__spill`;
}

/** Two FNV-1a passes with different seeds: a 64-bit digest as 16 hex characters. */
export function idDigest64(id: string): string {
  let a = 0x811c9dc5;
  let b = 0x01000193 ^ 0x9e3779b9;
  for (let i = 0; i < id.length; i++) {
    const c = id.charCodeAt(i);
    a ^= c; a = Math.imul(a, 0x01000193);
    b ^= c; b = Math.imul(b, 0x01000193) ^ (b >>> 13);
  }
  return (a >>> 0).toString(16).padStart(8, '0') + (b >>> 0).toString(16).padStart(8, '0');
}

/**
 * D33: a list is parsed again only when its stored text changed. isHidden runs once per message
 * on every render; it used to parse three lists of up to 2,000 ids each time.
 */
/** The part of Storage these lists use (DeviceState's store has the same shape). */
export type HiddenStore = Pick<Storage, 'getItem' | 'setItem'>;

const parsed = new WeakMap<HiddenStore, Map<string, { raw: string; ids: Set<string> }>>();
let parseCount = 0;
/** For tests: how many times a stored list was parsed. */
export function deletedListParseCount(): number { return parseCount; }

function readSet(storage: HiddenStore, key: string): Set<string> {
  let raw: string | null = null;
  try { raw = storage.getItem(key); } catch { return new Set(); }
  if (!raw) return new Set();
  let byKey = parsed.get(storage);
  if (!byKey) { byKey = new Map(); parsed.set(storage, byKey); }
  const hit = byKey.get(key);
  if (hit && hit.raw === raw) return hit.ids;
  const ids = new Set<string>();
  parseCount++;
  try {
    const arr: unknown = JSON.parse(raw);
    if (Array.isArray(arr)) for (const id of arr) if (typeof id === 'string') ids.add(id);
  } catch { /* unreadable list: nothing hidden by it */ }
  byKey.set(key, { raw, ids });
  return ids;
}

/** Appends `id` to the list at `key`; what falls off the end is kept as a digest. */
export function appendHiddenId(storage: HiddenStore, key: string, id: string, max = MAX_DELETED_IDS): void {
  const current = readSet(storage, key);
  if (current.has(id)) return;
  const list = [...current, id];
  const out = list.length > max ? list.splice(0, list.length - max) : [];
  if (out.length) {
    const sk = spillKeyFor(key);
    const spill = [...readSet(storage, sk)];
    const have = new Set(spill);
    for (const o of out) { const d = idDigest64(o); if (!have.has(d)) { spill.push(d); have.add(d); } }
    storage.setItem(sk, JSON.stringify(spill.slice(-MAX_SPILLED_IDS)));
  }
  storage.setItem(key, JSON.stringify(list));
}

function scopes(peer?: string | null): string[] {
  const keys = [getDeletedKey(peer)];
  if (scopeFor(peer) !== 'global') keys.push(getDeletedKey(null));
  keys.push(getRevokedKey());
  return keys;
}

/**
 * Returns set of IDs hidden/deleted for this peer or globally (full ids only; isHidden also
 * checks the digests of ids that left the lists).
 */
export function hiddenIds(peer?: string | null, storage: Storage | undefined = getStorage()): Set<string> {
  const set = new Set<string>();
  if (!storage) return set;
  for (const k of scopes(peer)) for (const id of readSet(storage, k)) set.add(id);
  return set;
}

export function isHidden(peer: string | null | undefined, id: unknown, storage: Storage | undefined = getStorage()): boolean {
  if (typeof id !== 'string' || !id || !storage) return false;
  const keys = scopes(peer);
  for (const k of keys) if (readSet(storage, k).has(id)) return true;
  let digest: string | null = null;
  for (const k of keys) {
    const spill = readSet(storage, spillKeyFor(k));
    if (!spill.size) continue;
    digest ??= idDigest64(id);
    if (spill.has(digest)) return true;
  }
  return false;
}

/**
 * Hides a message for this person. Returns true only when the id is stored,
 * so a delete that could not be recorded is not shown as done (it would come
 * back on the next reload or sync).
 */
export function markDeletedForMe(
  peer: string | null | undefined,
  messageId: string,
  storage: Storage | undefined = getStorage()
): boolean {
  if (!storage || !messageId) return false;
  try {
    appendHiddenId(storage, getDeletedKey(peer), messageId);
    return isHidden(peer, messageId, storage);
  } catch {
    return false;
  }
}

/** Deleted by the person on this device, only for themselves: not a deletion for everyone. */
export function deletedForMe(id: string, storage: Storage | undefined = getStorage()): boolean {
  if (!storage || !id) return false;
  const key = getDeletedKey(null);
  return readSet(storage, key).has(id) || readSet(storage, spillKeyFor(key)).has(idDigest64(id));
}

export function markRevoked(
  messageId: string,
  storage: Storage | undefined = getStorage()
): void {
  if (!storage || !messageId) return;
  try { appendHiddenId(storage, getRevokedKey(), messageId); } catch { /* quota: not recorded */ }
}

export type RevokeVerdict = 'honour' | 'reject' | 'unknown';

export interface RevocableTarget {
  senderInboxId?: string;
  senderAddress?: string;
}

export function verifyRevoke(
  target: RevocableTarget | undefined,
  revokerId: string | undefined
): RevokeVerdict {
  if (!target) return 'unknown';
  if (!revokerId) return 'reject';

  const targetId = (target.senderInboxId || target.senderAddress || '').toLowerCase();
  const revoker = revokerId.toLowerCase();

  if (!targetId) return 'reject';
  return targetId === revoker ? 'honour' : 'reject';
}

export function shouldHonourRevoke(
  target: RevocableTarget | undefined,
  revokerId: string | undefined
): boolean {
  return verifyRevoke(target, revokerId) === 'honour';
}

export const DELETED_PREVIEW_SENTINEL = '__HL_DELETED_PREVIEW__';

export function isDeletedPreview(content: unknown): boolean {
  return typeof content === 'string' && content.includes(DELETED_PREVIEW_SENTINEL);
}

export function markDeletedPreview(): string {
  return DELETED_PREVIEW_SENTINEL;
}
