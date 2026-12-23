/**
 * lib/link/new-device-notice.ts — "New device on your account" (design 037).
 *
 * The phone (or any device that holds the account) lists the computers linked to it with
 * GET /api/auth/link?devices=1 (lib/auth/linkedDevices.ts), the same answer as Settings › Linked
 * devices. This module remembers, on this device only, which of those computers it has already
 * shown, and returns the ones it has not: a computer linked from another device of yours while
 * this one was away.
 *
 * Rules (ficha docs/plan/fichas/037-dispositivo-nuevo.md):
 * - Only a device that holds the account looks (the answer says `primary`); a linked computer never does.
 * - The first look on this device remembers what is there and shows nothing (nothing to compare with).
 * - A computer this device linked itself (its id is in hl.link.devices.v1, lib/link/channel.ts) is never
 *   shown: the link screen already said "Computer linked.".
 * - A computer linked before this device first looked, or more than 7 days ago (DEVICE_TTL_SEC: it is
 *   signed out by then), is remembered without a notice.
 * - Nothing is forgotten because the list came back short or empty (the server's store can fail):
 *   a list that loses its computers and gets them back raises nothing.
 * - Kept in localStorage under SEEN_LINKED_KEY, per signed-in address. Nothing is sent anywhere.
 */

export const SEEN_LINKED_KEY = 'hl.link.seen-devices.v1';
/** A linked computer is signed out after this (DEVICE_TTL_SEC in lib/auth/linkedDevices.ts). */
export const NOTICE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
/** How often an open app asks again (on opening and when it comes back to the front). */
export const NOTICE_CHECK_MS = 5 * 60 * 1000;
/** Ids remembered per account; far more than the 5 linked computers an account can have. */
export const SEEN_IDS_MAX = 50;
/** Accounts remembered per browser; the least recently used are forgotten first. */
export const SEEN_OWNERS_MAX = 20;

export interface LinkedComputer {
  id: string;
  /** "Chrome on macOS", written by the server from the computer's own User-Agent. */
  label: string;
  /** When the server linked it (ms). */
  createdAt: number;
}

export interface LinkedList {
  primary: boolean;
  devices: LinkedComputer[];
}

interface Entry {
  ids: string[];
  /** When this device first looked (ms): computers linked before it raise nothing. */
  since: number;
  /** Last look (ms), to forget the least recently used account first. */
  at: number;
}

type Store = Pick<Storage, 'getItem' | 'setItem'>;
const browserStore = (): Store | undefined => {
  try {
    return typeof window === 'undefined' ? undefined : window.localStorage;
  } catch {
    return undefined;
  }
};

const OWNER_RE = /^0x[0-9a-f]{40}$/;
const ID_RE = /^dev_[0-9a-f]{24}$/;
const ownerKey = (owner: string | null | undefined) => {
  const o = String(owner || '').trim().toLowerCase();
  return OWNER_RE.test(o) ? o : null;
};

/** Reads the answer of GET /api/auth/link?devices=1. Anything else is null. */
export function parseLinkedList(raw: unknown): LinkedList | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as { primary?: unknown; devices?: unknown };
  if (typeof r.primary !== 'boolean' || !Array.isArray(r.devices)) return null;
  const devices: LinkedComputer[] = [];
  for (const d of r.devices) {
    if (!d || typeof d !== 'object') continue;
    const x = d as { id?: unknown; label?: unknown; createdAt?: unknown; current?: unknown };
    if (typeof x.id !== 'string' || !ID_RE.test(x.id) || x.current === true) continue;
    if (typeof x.createdAt !== 'number' || !Number.isFinite(x.createdAt) || x.createdAt <= 0) continue;
    devices.push({ id: x.id, label: typeof x.label === 'string' && x.label.trim() ? x.label.trim().slice(0, 80) : 'Computer', createdAt: x.createdAt });
  }
  return { primary: r.primary, devices };
}

/** null when the store cannot be read: then nothing is shown and nothing is written. */
function load(store: Store): Record<string, Entry> | null {
  try {
    const v = store.getItem(SEEN_LINKED_KEY);
    if (!v) return {};
    const j = JSON.parse(v);
    return j && typeof j === 'object' && !Array.isArray(j) ? (j as Record<string, Entry>) : {};
  } catch {
    return null;
  }
}

function save(store: Store, all: Record<string, Entry>): boolean {
  const owners = Object.keys(all);
  if (owners.length > SEEN_OWNERS_MAX) {
    owners.sort((a, b) => (all[a]?.at ?? 0) - (all[b]?.at ?? 0));
    for (const k of owners.slice(0, owners.length - SEEN_OWNERS_MAX)) delete all[k];
  }
  try {
    store.setItem(SEEN_LINKED_KEY, JSON.stringify(all));
    return true;
  } catch {
    return false;
  }
}

const cleanEntry = (e: unknown, now: number): Entry | null => {
  if (!e || typeof e !== 'object') return null;
  const x = e as Partial<Entry>;
  if (!Array.isArray(x.ids) || typeof x.since !== 'number' || !Number.isFinite(x.since)) return null;
  return { ids: x.ids.filter((i): i is string => typeof i === 'string'), since: x.since, at: typeof x.at === 'number' ? x.at : now };
};

const remember = (ids: string[], more: string[]) => {
  const out = ids.filter((i) => !more.includes(i));
  out.push(...more);
  return out.slice(-SEEN_IDS_MAX);
};

/**
 * The linked computers this device has not shown yet, newest first. Remembers, without a notice, the
 * ones that need none (first look, linked from here, linked before the first look, older than 7 days).
 * `linkedHere`: the ids this device linked itself (Object.keys(getPeers()) in lib/link/channel.ts).
 */
export function unseenLinkedComputers(
  owner: string | null | undefined,
  list: LinkedList | null,
  linkedHere: readonly string[],
  now = Date.now(),
  store: Store | undefined = browserStore(),
): LinkedComputer[] {
  const o = ownerKey(owner);
  if (!o || !list || !list.primary || !store) return [];
  const all = load(store);
  if (!all) return [];
  const entry = cleanEntry(all[o], now);
  if (!entry) {
    all[o] = { ids: list.devices.map((d) => d.id).slice(-SEEN_IDS_MAX), since: now, at: now };
    save(store, all);
    return [];
  }
  const here = new Set(linkedHere);
  const quiet: string[] = [];
  const fresh: LinkedComputer[] = [];
  for (const d of list.devices) {
    if (entry.ids.includes(d.id)) continue;
    if (here.has(d.id) || d.createdAt < entry.since || now - d.createdAt > NOTICE_MAX_AGE_MS) quiet.push(d.id);
    else fresh.push(d);
  }
  all[o] = { ids: remember(entry.ids, quiet), since: entry.since, at: now };
  // A notice that could not be remembered as shown would come back on every opening: show none.
  if (!save(store, all)) return [];
  return fresh.sort((a, b) => b.createdAt - a.createdAt);
}

/** "It was me", or unlinked: this computer is not shown again on this device. */
export function markLinkedComputerSeen(
  owner: string | null | undefined,
  id: string,
  now = Date.now(),
  store: Store | undefined = browserStore(),
): void {
  const o = ownerKey(owner);
  if (!o || !store || !ID_RE.test(id)) return;
  const all = load(store);
  if (!all) return;
  const entry = cleanEntry(all[o], now) ?? { ids: [], since: now, at: now };
  all[o] = { ids: remember(entry.ids, [id]), since: entry.since, at: now };
  save(store, all);
}
