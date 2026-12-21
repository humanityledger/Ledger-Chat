/**
 * lib/chat/scheduled.ts — messages written now and sent later.
 *
 * A scheduled message is stored on this device with the chat it belongs to,
 * and sent from this device when its time comes. It used to be a bare
 * setTimeout that sent to whichever chat was open at that moment (so it could
 * reach the wrong person) and vanished on reload.
 *
 * Messages are end to end encrypted on the device, so no server can send them
 * on the user's behalf: if Ledger Chat is closed at the chosen time, the
 * message goes the next time it is opened. The interface says so.
 */

import { syncLocal } from '@/lib/sync/syncBridge';

export interface ScheduledMessage {
  id: string;
  /** Lower-case Ethereum address of the chat it belongs to. */
  peer: string;
  /** Final message text, wrappers included, exactly as it will be sent. */
  content: string;
  /** When to send, ms since the epoch. */
  sendAt: number;
  createdAt: number;
  /** Failed send attempts so far. */
  attempts?: number;
  /**
   * The device that scheduled it (the device-sync id). D17: that device sends it; another device
   * of the person sends it only if it is still there RELAY_AFTER_MS after its time.
   */
  device?: string;
}

/** D17: how long the other devices wait for the scheduling device before they send it instead. */
export const RELAY_AFTER_MS = 10 * 60_000;
const DEVICE_ID = /^[A-Za-z0-9_-]{6,64}$/;

/** This browser's device-sync id ('hl_device_id'), or '' when storage is unavailable. */
export function thisDeviceId(): string {
  try {
    const v = typeof localStorage !== 'undefined' ? localStorage.getItem('hl_device_id') : null;
    return v && DEVICE_ID.test(v) ? v : '';
  } catch {
    return '';
  }
}

/**
 * D17 (18 Dec 2026): which device sends a scheduled message. The list is synced to every device of
 * the person, and every open tab of every device used to send what was due: the contact got it
 * once per tab. Now the device that scheduled it sends it at its time; any other device only
 * after RELAY_AFTER_MS, in case that device is closed (its sending removes the entry everywhere
 * first). Entries from before this change carry no device and are sent when due, as before.
 */
export function sendsHere(m: ScheduledMessage, deviceId: string, now = Date.now()): boolean {
  if (m.sendAt > now) return false;
  if (!m.device || !deviceId || m.device === deviceId) return true;
  return now >= m.sendAt + RELAY_AFTER_MS;
}

/** Furthest ahead a message may be scheduled. */
export const MAX_SCHEDULE_AHEAD_MS = 366 * 24 * 60 * 60 * 1000;
/** Nearest: a minute, so "now" is never a schedule. */
export const MIN_SCHEDULE_AHEAD_MS = 60 * 1000;

export const SCHEDULED_EVENT = 'ledger_scheduled_updated';

const storageKey = (owner: string) => `ledger_scheduled_${owner.toLowerCase()}`;

function isScheduled(x: unknown): x is ScheduledMessage {
  if (!x || typeof x !== 'object') return false;
  const m = x as Record<string, unknown>;
  return (
    typeof m.id === 'string' &&
    typeof m.peer === 'string' &&
    /^0x[0-9a-f]{40}$/.test(m.peer) &&
    typeof m.content === 'string' &&
    m.content.length > 0 &&
    typeof m.sendAt === 'number' &&
    Number.isFinite(m.sendAt) &&
    typeof m.createdAt === 'number' &&
    (m.device === undefined || (typeof m.device === 'string' && DEVICE_ID.test(m.device)))
  );
}

/** Why a time cannot be used, or null when it can. */
export function scheduleTimeError(sendAt: number, now = Date.now()): string | null {
  if (!Number.isFinite(sendAt)) return 'Choose a date and time.';
  if (sendAt < now + MIN_SCHEDULE_AHEAD_MS) return 'Choose a time at least a minute from now.';
  if (sendAt > now + MAX_SCHEDULE_AHEAD_MS) return 'Choose a time within the next year.';
  return null;
}

export function loadScheduled(owner: string | null | undefined): ScheduledMessage[] {
  if (!owner || typeof localStorage === 'undefined') return [];
  try {
    const raw = JSON.parse(localStorage.getItem(storageKey(owner)) || '[]');
    return Array.isArray(raw) ? raw.filter(isScheduled).sort((a, b) => a.sendAt - b.sendAt) : [];
  } catch {
    return [];
  }
}

function save(owner: string, list: ScheduledMessage[]) {
  const prev = loadScheduled(owner);
  try {
    if (list.length) localStorage.setItem(storageKey(owner), JSON.stringify(list));
    else localStorage.removeItem(storageKey(owner));
  } catch {
    /* storage full or blocked: the list still lives in memory for this session */
  }
  const prevMap = new Map(prev.map((x) => [x.id, JSON.stringify(x)]));
  const nextIds = new Set(list.map((x) => x.id));
  const changes: Record<string, string | null> = {};
  for (const old of prev) {
    if (!nextIds.has(old.id)) changes[`sched:${old.id}`] = null;
  }
  for (const item of list) {
    const ser = JSON.stringify(item);
    if (prevMap.get(item.id) !== ser) changes[`sched:${item.id}`] = ser;
  }
  if (Object.keys(changes).length) syncLocal(owner, changes);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(SCHEDULED_EVENT, { detail: { owner: owner.toLowerCase(), list } }));
  }
}

export function addScheduled(
  owner: string,
  input: { peer: string; content: string; sendAt: number },
  now = Date.now(),
): ScheduledMessage[] {
  const item: ScheduledMessage = {
    id: `sched_${now.toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
    peer: input.peer.toLowerCase(),
    content: input.content,
    sendAt: input.sendAt,
    createdAt: now,
    ...(thisDeviceId() ? { device: thisDeviceId() } : {}),
  };
  if (!isScheduled(item)) throw new Error('Invalid scheduled message');
  const list = [...loadScheduled(owner), item].sort((a, b) => a.sendAt - b.sendAt);
  save(owner, list);
  return list;
}

export function removeScheduled(owner: string, id: string): ScheduledMessage[] {
  const list = loadScheduled(owner).filter((m) => m.id !== id);
  save(owner, list);
  return list;
}

export function markAttempt(owner: string, id: string): ScheduledMessage[] {
  const list = loadScheduled(owner).map((m) => (m.id === id ? { ...m, attempts: (m.attempts ?? 0) + 1 } : m));
  save(owner, list);
  return list;
}

/** Messages whose time has come, oldest first; with a device id, only those this device sends (D17). */
export function dueScheduled(list: ScheduledMessage[], now = Date.now(), deviceId?: string): ScheduledMessage[] {
  return list
    .filter((m) => (deviceId === undefined ? m.sendAt <= now : sendsHere(m, deviceId, now)))
    .sort((a, b) => a.sendAt - b.sendAt);
}

export function scheduledForPeer(list: ScheduledMessage[], peer: string | null | undefined): ScheduledMessage[] {
  if (!peer) return [];
  const p = peer.toLowerCase();
  return list.filter((m) => m.peer === p);
}

/** "Today at 18:30", "Tomorrow at 09:00" or "Fri 14 Nov at 09:00", in the reader's locale. */
export function describeSendTime(sendAt: number, now = Date.now(), locale?: string): string {
  const d = new Date(sendAt);
  const time = d.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
  const startOf = (t: number) => {
    const x = new Date(t);
    x.setHours(0, 0, 0, 0);
    return x.getTime();
  };
  const days = Math.round((startOf(sendAt) - startOf(now)) / 86_400_000);
  if (days === 0) return `Today at ${time}`;
  if (days === 1) return `Tomorrow at ${time}`;
  const date = d.toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'short', ...(d.getFullYear() !== new Date(now).getFullYear() ? { year: 'numeric' } : {}) });
  return `${date} at ${time}`;
}
