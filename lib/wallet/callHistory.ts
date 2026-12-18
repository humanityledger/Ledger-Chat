// lib/wallet/callHistory.ts
// Sovereign Local Call History - 100% Client Side, Zero-Knowledge

import { syncLocal } from '@/lib/sync/syncBridge';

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

export const getCallHistory = (walletAddress: string): CallRecord[] => {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(getStorageKey(walletAddress));
    if (!raw) return [];
    return JSON.parse(raw) as CallRecord[];
  } catch (e) {
    console.error("Failed to parse local call history", e);
    return [];
  }
};

export const saveCallRecord = (walletAddress: string, call: Omit<CallRecord, 'id' | 'timestamp'>): CallRecord => {
  const history = getCallHistory(walletAddress);
  const now = Date.now();

  // Deduplication guard: prevent identical duplicate records from rapid signaling or stream re-runs
  const recentDuplicate = history.find(c =>
    c.peerAddress.toLowerCase() === call.peerAddress.toLowerCase() &&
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
    id: typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `call-${now}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: now,
  };

  // Prepend to keep newest first
  history.unshift(newCall);

  // Keep the newest MAX_CALL_RECORDS calls (the same number device sync keeps).
  if (history.length > MAX_CALL_RECORDS) history.length = MAX_CALL_RECORDS;

  localStorage.setItem(getStorageKey(walletAddress), JSON.stringify(history));
  syncLocal(walletAddress, { [`callrec:${newCall.id}`]: JSON.stringify(newCall) });

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('ledger_calls_updated', { detail: { walletAddress, history } }));
  }

  return newCall;
};

export const clearCallHistory = (walletAddress: string): void => {
  const existing = getCallHistory(walletAddress);
  localStorage.removeItem(getStorageKey(walletAddress));
  const tombstones: Record<string, null> = {};
  for (const rec of existing) {
    if (rec?.id) tombstones[`callrec:${rec.id}`] = null;
  }
  if (Object.keys(tombstones).length) syncLocal(walletAddress, tombstones);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('ledger_calls_updated', { detail: { walletAddress, history: [] } }));
  }
};
