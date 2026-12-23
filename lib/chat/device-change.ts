/**
 * lib/chat/device-change.ts — "Sara added a device" in a one-to-one chat (design 083).
 *
 * XMTP encrypts a chat to every device (installation) on each person's inbox, and the safety
 * number (lib/chat/safety-glyphs.ts) is a digest of both inboxes and all their devices. When the
 * other person's devices change, the safety number changes too. This module keeps, on this device
 * only, the set of the other person's installation ids last seen for each chat, and records a
 * change when that set is different the next time the chat is opened. The chat then shows a line
 * at that moment with "Compare numbers".
 *
 * Rules (ficha docs/plan/fichas/083-cambio-de-dispositivo.md):
 * - Only the other person's devices are tracked: a device you add or remove never raises the line.
 * - The first time a chat is seen there is nothing to compare with, so nothing is shown.
 * - If the devices cannot be read (offline, no inbox yet), nothing is stored and nothing is shown.
 * - Kept in localStorage under PEER_DEVICES_KEY, per signed-in address; nothing is sent anywhere.
 */

export const PEER_DEVICES_KEY = 'hl.chat.peer-devices.v1';
/** Changes kept per chat (the newest ones); older ones drop off the timeline. */
export const DEVICE_CHANGES_MAX = 5;
/** Chats remembered per browser; the least recently seen are forgotten first. */
export const DEVICE_PEERS_MAX = 500;

export interface DeviceChange {
  /** When the change was noticed on this device (ms). */
  at: number;
  added: number;
  removed: number;
}

interface Entry {
  inbox: string;
  ids: string[];
  seen: number;
  changes: DeviceChange[];
}

type Store = Pick<Storage, 'getItem' | 'setItem'>;
const browserStore = (): Store | undefined => {
  try {
    return typeof window === 'undefined' ? undefined : window.localStorage;
  } catch {
    return undefined;
  }
};

const entryKey = (owner: string, peer: string) => `${owner.trim().toLowerCase()}|${peer.trim().toLowerCase()}`;

function load(store: Store | undefined): Record<string, Entry> {
  try {
    const j = JSON.parse(store?.getItem(PEER_DEVICES_KEY) ?? '{}');
    return j && typeof j === 'object' && !Array.isArray(j) ? (j as Record<string, Entry>) : {};
  } catch {
    return {};
  }
}

function save(store: Store | undefined, all: Record<string, Entry>): void {
  const keys = Object.keys(all);
  if (keys.length > DEVICE_PEERS_MAX) {
    keys.sort((a, b) => (all[a]?.seen ?? 0) - (all[b]?.seen ?? 0));
    for (const k of keys.slice(0, keys.length - DEVICE_PEERS_MAX)) delete all[k];
  }
  try {
    store?.setItem(PEER_DEVICES_KEY, JSON.stringify(all));
  } catch {
    // Storage full or blocked: the line is a convenience, the safety number sheet still works.
  }
}

/** Lower-case, trimmed, unique and sorted installation ids; empty ones dropped. */
export function normalizeIds(ids: readonly unknown[] | null | undefined): string[] {
  if (!Array.isArray(ids)) return [];
  const out = new Set<string>();
  for (const x of ids) {
    const s = typeof x === 'string' ? x.trim().toLowerCase() : '';
    if (s) out.add(s);
  }
  return [...out].sort();
}

const validChange = (c: any): c is DeviceChange =>
  !!c && Number.isFinite(c.at) && Number.isInteger(c.added) && Number.isInteger(c.removed) && c.added >= 0 && c.removed >= 0 && c.added + c.removed > 0;

/**
 * Records what the other person's inbox looks like now and returns the change it found, if any.
 * `inboxId` is the other person's XMTP inbox; `ids` its installations as XMTP lists them now.
 */
export function observePeerDevices(
  owner: string,
  peer: string,
  inboxId: string,
  ids: readonly unknown[],
  now: number = Date.now(),
  store: Store | undefined = browserStore(),
): DeviceChange | null {
  const current = normalizeIds(ids);
  const inbox = typeof inboxId === 'string' ? inboxId.trim().toLowerCase() : '';
  if (!owner || !peer || !inbox || current.length === 0) return null;
  const all = load(store);
  const k = entryKey(owner, peer);
  const prev = all[k];
  const prevIds = prev && Array.isArray(prev.ids) ? normalizeIds(prev.ids) : null;
  if (!prev || !prevIds || prevIds.length === 0) {
    all[k] = { inbox, ids: current, seen: now, changes: [] };
    save(store, all);
    return null;
  }
  // Another inbox behind the same address means every device is new.
  const before = prev.inbox === inbox ? new Set(prevIds) : new Set<string>();
  const after = new Set(current);
  const added = current.filter((i) => !before.has(i)).length;
  const removed = prev.inbox === inbox ? prevIds.filter((i) => !after.has(i)).length : prevIds.length;
  if (added === 0 && removed === 0) {
    // Same devices: nothing to write unless this chat was not seen for a day (keeps the cap fair).
    if (now - (prev.seen ?? 0) > 86_400_000) {
      all[k] = { ...prev, seen: now };
      save(store, all);
    }
    return null;
  }
  const change: DeviceChange = { at: now, added, removed };
  const changes = [...(Array.isArray(prev.changes) ? prev.changes.filter(validChange) : []), change].slice(-DEVICE_CHANGES_MAX);
  all[k] = { inbox, ids: current, seen: now, changes };
  save(store, all);
  return change;
}

/** The changes noticed in this chat, oldest first. */
export function deviceChangesFor(owner: string, peer: string, store: Store | undefined = browserStore()): DeviceChange[] {
  if (!owner || !peer) return [];
  const e = load(store)[entryKey(owner, peer)];
  return e && Array.isArray(e.changes) ? e.changes.filter(validChange).sort((a, b) => a.at - b.at) : [];
}

/** The devices last seen in this chat, before today's are recorded (lib/same-person/service.ts starts from them). */
export function lastSeenDevices(owner: string, peer: string, store: Store | undefined = browserStore()): { inbox: string; ids: string[] } | null {
  const e = load(store)[entryKey(owner, peer)];
  return e && typeof e.inbox === 'string' && Array.isArray(e.ids) ? { inbox: e.inbox, ids: normalizeIds(e.ids) } : null;
}

/** Which sentence the line uses. */
export type DeviceChangeKind = 'added' | 'removed' | 'changed';
export function deviceChangeKind(c: Pick<DeviceChange, 'added' | 'removed'>): DeviceChangeKind {
  if (c.added > 0 && c.removed === 0) return 'added';
  if (c.removed > 0 && c.added === 0) return 'removed';
  return 'changed';
}

/** An item of the timeline that is a device-change line, not a message. */
export interface DeviceNoticeItem {
  id: string;
  kind: 'device-change';
  conversationId: string;
  sentAtNs: number;
  added: number;
  removed: number;
  isMe: false;
  content: '';
}

export function isDeviceNotice(m: unknown): m is DeviceNoticeItem {
  return !!m && typeof m === 'object' && (m as any).kind === 'device-change' && typeof (m as any).id === 'string' && (m as any).id.startsWith('devchg:');
}

/** A message's time in ms, whether it carries ns, ms or a date. */
export function messageTimeMs(m: any): number {
  const ns = Number(m?.sentAtNs);
  if (Number.isFinite(ns) && ns > 0) return ns > 1e14 ? ns / 1e6 : ns;
  const d = m?.sentAt ?? m?.sent;
  const t = d instanceof Date ? d.getTime() : typeof d === 'string' || typeof d === 'number' ? new Date(d).getTime() : NaN;
  return Number.isFinite(t) ? t : 0;
}

/**
 * Puts each change in the timeline after the last message sent at or before it. Changes from
 * before `sinceMs` (the chat was cleared) are left out. Messages waiting to be sent later
 * (status "scheduled") stay at the end, after every line.
 */
export function withDeviceNotices<T>(messages: readonly T[], changes: readonly DeviceChange[], conversationId: string, sinceMs = 0): Array<T | DeviceNoticeItem> {
  const notices: DeviceNoticeItem[] = changes
    .filter((c) => validChange(c) && c.at > sinceMs)
    .sort((a, b) => a.at - b.at)
    .map((c) => ({ id: `devchg:${c.at}`, kind: 'device-change', conversationId, sentAtNs: c.at, added: c.added, removed: c.removed, isMe: false, content: '' }));
  if (notices.length === 0) return messages.slice();
  const out: Array<T | DeviceNoticeItem> = [];
  let n = 0;
  for (const m of messages) {
    const scheduled = (m as any)?.status === 'scheduled';
    const t = messageTimeMs(m);
    while (n < notices.length && (scheduled || notices[n].sentAtNs < t)) out.push(notices[n++]);
    out.push(m);
  }
  while (n < notices.length) out.push(notices[n++]);
  return out;
}

/**
 * The other person's inbox and devices, read from XMTP with the signed-in client (the same
 * lookup the safety number uses). Null when they cannot be read now.
 */
export async function readPeerDevices(client: any, peerAddress: string): Promise<{ inboxId: string; ids: string[] } | null> {
  try {
    if (!client || !peerAddress) return null;
    const inboxId: string | undefined =
      (await client.findInboxIdByIdentifier({ identifier: peerAddress.toLowerCase(), identifierKind: 'Ethereum' })) || undefined;
    if (!inboxId || typeof client?.preferences?.inboxStateFromInboxIds !== 'function') return null;
    const states: any[] = await client.preferences.inboxStateFromInboxIds([inboxId], true);
    const st = Array.isArray(states) ? states.find((s) => String(s?.inboxId || '').toLowerCase() === inboxId.toLowerCase()) : null;
    const ids = normalizeIds((st?.installations || []).map((i: any) => (i && typeof i.id === 'string' ? i.id : '')));
    return ids.length ? { inboxId, ids } : null;
  } catch {
    return null;
  }
}
