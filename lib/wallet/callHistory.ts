// lib/wallet/callHistory.ts
// Sovereign Local Call History - 100% Client Side, Zero-Knowledge

import { syncLocal, syncedKeys } from '@/lib/sync/syncBridge';

export interface CallRecord {
  id: string;
  peerAddress: string;
  type: 'audio' | 'video';
  direction: 'incoming' | 'outgoing';
  status: 'answered' | 'missed' | 'declined';
  durationSeconds: number;
  timestamp: number;
}

const getStorageKey = (walletAddress: string) => `ledger_calls_${walletAddress.toLowerCase()}`;

/**
 * How many calls are kept, here and by device sync (lib/sync/deviceState.ts). 18 Dec 2026 (B13): this
 * file kept 1,000 and sync wrote back 100, so the first sync dropped 900 calls.
 */
export const MAX_CALL_RECORDS = 300;

const STATUS_RANK: Record<CallRecord['status'], number> = { answered: 3, declined: 2, missed: 1 };

/**
 * One line per call (B14). Each device writes its own record of a call with its own id (the phone that
 * answered, the computer that rang), and both reach every device: one call showed two or three times.
 * Records of the same person, direction and kind within a minute are one call: the best outcome
 * (answered > declined > missed), the longest duration, the earliest time.
 */
export function collapseCallRecords(records: readonly CallRecord[], windowMs = 60_000): CallRecord[] {
  const sorted = [...records].sort((a, b) => a.timestamp - b.timestamp);
  const out: CallRecord[] = [];
  for (const r of sorted) {
    const same = out.find((o) => o.peerAddress.toLowerCase() === r.peerAddress.toLowerCase() && o.direction === r.direction && o.type === r.type && Math.abs(r.timestamp - o.timestamp) <= windowMs);
    if (!same) { out.push({ ...r }); continue; }
    if (STATUS_RANK[r.status] > STATUS_RANK[same.status]) { same.status = r.status; same.id = r.id; }
    same.durationSeconds = Math.max(same.durationSeconds, r.durationSeconds);
  }
  return out.sort((a, b) => b.timestamp - a.timestamp);
}

/** L33: the person a record belongs to, in one spelling (addresses in lower case). */
export function callPeerKey(peer: unknown): string {
  const p = String(peer ?? '').trim();
  return /^0x[0-9a-fA-F]{40}$/.test(p) ? p.toLowerCase() : p;
}

/** L17 (18 Dec 2026): a stored record is used only if it has the shape the call list reads. */
export function isCallRecord(x: unknown): x is CallRecord {
  if (!x || typeof x !== 'object') return false;
  const r = x as Record<string, unknown>;
  return typeof r.id === 'string' && r.id.length > 0 &&
    typeof r.peerAddress === 'string' && r.peerAddress.length > 0 &&
    (r.type === 'audio' || r.type === 'video') &&
    (r.direction === 'incoming' || r.direction === 'outgoing') &&
    (r.status === 'answered' || r.status === 'missed' || r.status === 'declined') &&
    typeof r.durationSeconds === 'number' && Number.isFinite(r.durationSeconds) && r.durationSeconds >= 0 &&
    typeof r.timestamp === 'number' && Number.isFinite(r.timestamp);
}

/**
 * The stored call list, newest first. L17: a damaged value ('{}', a list with broken entries) used
 * to break saveCallRecord and the Calls tab; now invalid entries are left out.
 */
export const getCallHistory = (walletAddress: string): CallRecord[] => {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(getStorageKey(walletAddress));
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(isCallRecord).map((r) => ({ ...r, peerAddress: callPeerKey(r.peerAddress) })) : [];
  } catch {
    return [];
  }
};

/**
 * Records a call. L16 (18 Dec 2026): never throws. With storage full, setItem threw inside
 * declineCall before the call was ended, and the camera could stay on. The record still goes to
 * the person's other devices through sync when it cannot be stored here.
 */
export const saveCallRecord = (walletAddress: string, call: Omit<CallRecord, 'id' | 'timestamp'>): CallRecord => {
  const history = getCallHistory(walletAddress);
  const now = Date.now();
  const peer = callPeerKey(call.peerAddress);

  // Deduplication guard: prevent identical duplicate records from rapid signaling or stream re-runs
  const recentDuplicate = history.find(c =>
    c.peerAddress === peer &&
    c.status === call.status &&
    c.direction === call.direction &&
    c.type === call.type &&
    Math.abs(now - c.timestamp) < 5000
  );
  if (recentDuplicate) {
    return recentDuplicate;
  }

  const newCall: CallRecord = {
    ...call,
    peerAddress: peer,
    id: typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `call-${now}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: now,
  };

  // Prepend to keep newest first
  history.unshift(newCall);

  // Keep the newest MAX_CALL_RECORDS calls (the same number device sync keeps).
  if (history.length > MAX_CALL_RECORDS) history.length = MAX_CALL_RECORDS;

  try {
    localStorage.setItem(getStorageKey(walletAddress), JSON.stringify(history));
  } catch {
    console.warn('[calls] the call list could not be stored on this device');
  }
  try { syncLocal(walletAddress, { [`callrec:${newCall.id}`]: JSON.stringify(newCall) }); } catch { /* sync not ready */ }

  if (typeof window !== 'undefined') {
    try { window.dispatchEvent(new CustomEvent('ledger_calls_updated', { detail: { walletAddress, history } })); } catch { /* no listeners */ }
  }

  return newCall;
};

/**
 * Clears the call list on every device. L26 (18 Dec 2026): the synced state keeps more records
 * than the local list (which is trimmed), and only the local ones were tombstoned: the others came
 * back with the next snapshot. Every callrec: key the synced state holds is tombstoned too.
 */
export const clearCallHistory = (walletAddress: string): void => {
  const existing = getCallHistory(walletAddress);
  try { localStorage.removeItem(getStorageKey(walletAddress)); } catch { /* storage unavailable */ }
  const tombstones: Record<string, null> = {};
  for (const rec of existing) {
    if (rec?.id) tombstones[`callrec:${rec.id}`] = null;
  }
  for (const k of syncedKeys(walletAddress, 'callrec:')) tombstones[k] = null;
  if (Object.keys(tombstones).length) syncLocal(walletAddress, tombstones);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('ledger_calls_updated', { detail: { walletAddress, history: [] } }));
  }
};
