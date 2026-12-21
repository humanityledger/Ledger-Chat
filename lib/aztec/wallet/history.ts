/**
 * lib/aztec/wallet/history.ts
 *
 * The device's record of what this wallet did, kept in the browser only.
 *
 * Private transfers (sent and received) are rebuilt from the private Transfer
 * events the PXE decrypts, so they survive a device change. Shield, unshield
 * and faucet operations do not emit a private event, so they are recorded here
 * when this device sends them. Nothing in this file is sent to our server.
 */

import type { TokenKey } from './config';

export type ActivityKind = 'shield' | 'unshield' | 'send' | 'receive' | 'faucet' | 'deploy' | 'issue' | 'operator';
export type ActivityStatus = 'proving' | 'pending' | 'settled' | 'failed';

export interface Activity {
  id: string;
  kind: ActivityKind;
  token?: TokenKey;
  /** Base units, as a decimal string so it survives JSON. */
  amount?: string;
  counterparty?: string;
  txHash?: string;
  blockNumber?: number;
  status: ActivityStatus;
  error?: string;
  createdAt: number;
  /** For an asset that is not one of the configured tokens (Oxide DAI, lib/aztec/oxide/activity.ts). */
  symbol?: string;
  decimals?: number;
  via?: 'oxide';
  /** An Ethereum transaction (an Oxide deposit); txHash is always an Aztec one. */
  l1TxHash?: string;
}

const KEY = (aztecAddress: string) => `hl_aztec_activity_v1_${aztecAddress.toLowerCase()}`;

/**
 * 13 Dec 2026: transfers vanished from Activity after a while. Two causes, both fixed here:
 *  1. Sign-out (hooks/useSystemSignOut.ts) removed every localStorage key it did not know, and these
 *     were not on its list. cUSDC emits no private event (A-06), so its sends and receipts can only be
 *     rebuilt from this record: once removed they were gone for good. The baseline went with them, so a
 *     payment that arrived while signed out was never detected. isWalletRecordKey lists what to keep.
 *  2. The list was cut to 200 entries in insertion order. It now keeps MAX_ACTIVITY entries, newest by
 *     date first, and gives up failed attempts before any settled payment.
 */
export const MAX_ACTIVITY = 2000;

/**
 * Ids of this device's own operations already subtracted from the baseline. W06 (18 Dec 2026): it was
 * 400 while the history keeps MAX_ACTIVITY entries, so past 400 settled operations the oldest ids fell
 * out, were subtracted again at the next read, and faked falls that hid real receipts, at every read.
 * It now holds as many as the history, and only ids still in it (an id gone from the history can never
 * be counted again).
 */
const MAX_ACCOUNTED = MAX_ACTIVITY;

/** Wallet records kept on this device across sign-out: no keys, no secrets, only what the wallet did. */
export const WALLET_RECORD_PREFIXES = ['hl_aztec_activity_v1_', 'hl_aztec_balance_baseline_v1_', 'hl.payments.paidrequests.', 'hl_aztec_firstseen_v1_', 'hl.payments.noticeoutbox.'] as const;

export function isWalletRecordKey(key: string): boolean {
  const k = String(key || '').toLowerCase();
  return WALLET_RECORD_PREFIXES.some((p) => k.startsWith(p));
}

/** At most `max` entries: newest first by date; failed ones go before anything else is dropped. */
export function trimActivity(items: ReadonlyArray<Activity>, max: number = MAX_ACTIVITY): Activity[] {
  const sorted = [...items].sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
  if (sorted.length <= max) return sorted;
  const keep = sorted.filter((a) => a.status !== 'failed');
  if (keep.length >= max) return keep.slice(0, max);
  const failed = sorted.filter((a) => a.status === 'failed').slice(0, max - keep.length);
  return [...keep, ...failed].sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
}

const KINDS: ReadonlySet<string> = new Set(['shield', 'unshield', 'send', 'receive', 'faucet', 'deploy', 'issue', 'operator']);
const STATUSES: ReadonlySet<string> = new Set(['proving', 'pending', 'settled', 'failed']);

/** W18: an entry is used only with the fields every reader of the activity relies on. */
export function isActivity(x: unknown): x is Activity {
  if (!x || typeof x !== 'object') return false;
  const a = x as Record<string, unknown>;
  return typeof a.id === 'string' && a.id.length > 0 &&
    typeof a.kind === 'string' && KINDS.has(a.kind) &&
    typeof a.status === 'string' && STATUSES.has(a.status) &&
    typeof a.createdAt === 'number' && Number.isFinite(a.createdAt) &&
    (a.amount === undefined || (typeof a.amount === 'string' && /^\d+$/.test(a.amount))) &&
    (a.txHash === undefined || typeof a.txHash === 'string');
}

/**
 * The stored activity. W18 (18 Dec 2026): a damaged value ('{}', broken entries) used to break
 * upsertActivity, which runs at the start of every payment; invalid entries are now left out.
 */
export function loadLocalActivity(aztecAddress: string): Activity[] {
  try {
    const raw = window.localStorage.getItem(KEY(aztecAddress));
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) { console.warn('[wallet] stored activity was not a list; ignored'); return []; }
    const ok = parsed.filter(isActivity);
    if (ok.length !== parsed.length) console.warn('[wallet] stored activity had invalid entries; ignored', parsed.length - ok.length);
    return ok;
  } catch {
    return [];
  }
}

export function saveLocalActivity(aztecAddress: string, items: Activity[]) {
  try {
    window.localStorage.setItem(KEY(aztecAddress), JSON.stringify(trimActivity(items)));
  } catch {
    // Storage full or blocked: history is a convenience, never a source of truth.
  }
}

export function upsertActivity(aztecAddress: string, item: Activity): Activity[] {
  const items = loadLocalActivity(aztecAddress);
  const i = items.findIndex((x) => x.id === item.id);
  // The date of an entry is when it was made (18 Dec 2026, C11): every update passed Date.now() as
  // createdAt, so a payment moved to the time it settled, could change day, and the dropped-tx grace
  // period was counted from the last update.
  if (i >= 0) items[i] = { ...items[i], ...item, createdAt: items[i].createdAt || item.createdAt };
  else items.unshift(item);
  saveLocalActivity(aztecAddress, items);
  return items;
}

/** Merge local records with event-derived ones, newest first, without duplicates. */
/** W08: how many first-seen times are kept per wallet (oldest dropped). */
export const MAX_FIRST_SEEN = 5000;
const FIRST_SEEN_KEY = (aztecAddress: string) => `hl_aztec_firstseen_v1_${aztecAddress.toLowerCase()}`;
type KVLike = { getItem(k: string): string | null; setItem(k: string, v: string): void };

/**
 * W08 (18 Dec 2026): the time shown for a movement rebuilt from the private events. It was the time
 * of each read (Date.now() in every loadActivity), so every receipt and send showed as "Today" at
 * the current time, moved at every refresh, and the CSV export carried false dates. Without a block
 * time, the first time this device saw the movement is kept and reused.
 */
export function stampFirstSeen(aztecAddress: string, items: Activity[], now = Date.now(), kv: KVLike | null = (typeof window !== 'undefined' ? window.localStorage : null)): Activity[] {
  let seen: Record<string, number> = {};
  try {
    const parsed: unknown = JSON.parse(kv?.getItem(FIRST_SEEN_KEY(aztecAddress)) ?? '{}');
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) if (typeof v === 'number' && Number.isFinite(v)) seen[k] = v;
    }
  } catch { /* unreadable: start over */ }
  let changed = false;
  const out = items.map((a) => {
    const at = seen[a.id];
    if (at !== undefined) return { ...a, createdAt: at };
    seen[a.id] = now;
    changed = true;
    return { ...a, createdAt: now };
  });
  if (changed && kv) {
    const entries = Object.entries(seen);
    if (entries.length > MAX_FIRST_SEEN) seen = Object.fromEntries(entries.sort((x, y) => y[1] - x[1]).slice(0, MAX_FIRST_SEEN));
    try { kv.setItem(FIRST_SEEN_KEY(aztecAddress), JSON.stringify(seen)); } catch { /* storage full: the times stay for this read */ }
  }
  return out;
}

export function mergeActivity(local: Activity[], fromEvents: Activity[]): Activity[] {
  const byTx = new Map<string, Activity>();
  const out: Activity[] = [];
  for (const a of local) {
    out.push(a);
    if (a.txHash) byTx.set(`${a.txHash}:${a.kind}`, a);
  }
  for (const e of fromEvents) {
    const k = `${e.txHash}:${e.kind}`;
    const existing = e.txHash ? byTx.get(k) : undefined;
    if (existing) {
      existing.status = 'settled';
      existing.blockNumber = existing.blockNumber ?? e.blockNumber;
      continue;
    }
    // The same event can come twice (overlapping block ranges): one line per transaction and kind (C12).
    if (e.txHash) byTx.set(k, e);
    out.push(e);
  }
  return out.sort((a, b) => (b.blockNumber ?? Number.MAX_SAFE_INTEGER) - (a.blockNumber ?? Number.MAX_SAFE_INTEGER) || b.createdAt - a.createdAt);
}

/**
 * A-06 (docs/AZTEC_ALIGNMENT_AUDIT.md): the aztec-standards Token (cUSDC) delivers the recipient's
 * note but emits no private event, so an incoming payment shows in the balance and not in the
 * activity list. Comparing two balance reads closes that gap honestly: a rise in the private
 * balance that this device did not cause becomes one "receive" entry, labelled as detected from
 * the balance (no sender, no transaction hash: the wallet does not know them).
 *
 * `expected` is what this device itself moved in the meantime (its own shields, for example), so
 * those are not counted as received. Pure: the caller stores the result with upsertActivity.
 */
export function detectNoteReceipts(
  prev: ReadonlyArray<{ key: TokenKey; privateUnits: bigint }>,
  next: ReadonlyArray<{ key: TokenKey; privateUnits: bigint }>,
  opts: { emitsEvents: (key: TokenKey) => boolean; expected?: Partial<Record<string, bigint>>; now?: number },
): Activity[] {
  const before = new Map(prev.map((b) => [b.key, b.privateUnits]));
  const out: Activity[] = [];
  const now = opts.now ?? Date.now();
  for (const b of next) {
    if (opts.emitsEvents(b.key)) continue;
    const was = before.get(b.key);
    if (was === undefined) continue;
    const rise = b.privateUnits - was - (opts.expected?.[b.key] ?? 0n);
    if (rise <= 0n) continue;
    out.push({ id: `note-sync:${b.key}:${now}`, kind: 'receive', token: b.key, amount: rise.toString(), status: 'settled', createdAt: now });
  }
  return out;
}

/**
 * The private balances seen at the last read, kept on this device so a payment that arrived while
 * the app was closed is still detected at the next open. `accounted` lists the ids of this
 * device's own shields and test-token operations already subtracted once.
 */
export interface BalanceBaseline {
  balances: Record<string, string>;
  accounted: string[];
  /**
   * The private balance before a fall this device did not cause, per token, and when it was seen.
   * A fall like that is the PXE still syncing after a reopen, or the same account spending on
   * another device. While it lasts, a rise back up to it is a recovery, not money received.
   */
  floors?: Record<string, { units: string; at: number }>;
}

/** An unexplained fall older than this is taken as real (spent on another device). */
export const FLOOR_TTL_MS = 30 * 60_000;

const OWN_IN: ReadonlyArray<ActivityKind> = ['shield', 'faucet', 'issue'];
const OWN_OUT: ReadonlyArray<ActivityKind> = ['send', 'unshield'];

/**
 * One balance read, start to finish: which rises are money received, and the baseline to keep.
 * Pure, so every case is tested directly (test/unit/payments/receive-activity-and-scan.test.ts).
 *
 *  - This device's own operations explain changes: shields, test tokens and issues add to the
 *    private balance; sends and unshields take from it. Each is applied once (its id goes into
 *    `accounted`) and only once it has settled.
 *  - A token with one of those operations still proving or pending is skipped and keeps its old
 *    baseline, so a half-finished operation is never read as a payment.
 *  - A fall nothing explains sets a floor; a later rise counts as received only above it. A floor
 *    older than FLOOR_TTL_MS is dropped.
 *  - The first read of a token only records it.
 */
export function trackNoteReceipts(input: {
  base: BalanceBaseline | null;
  balances: ReadonlyArray<{ key: TokenKey; privateUnits: bigint }>;
  activity: ReadonlyArray<Activity>;
  emitsEvents: (key: TokenKey) => boolean;
  now?: number;
}): { receipts: Activity[]; baseline: BalanceBaseline } {
  const now = input.now ?? Date.now();
  const base = input.base;
  const balances: Record<string, string> = { ...(base?.balances ?? {}) };
  const floors: Record<string, { units: string; at: number }> = {};
  for (const [k, f] of Object.entries(base?.floors ?? {})) if (now - f.at < FLOOR_TTL_MS) floors[k] = f;
  const accounted = new Set(base?.accounted ?? []);
  const receipts: Activity[] = [];

  for (const b of input.balances) {
    const own = input.activity.filter((a) => a.token === b.key && (OWN_IN.includes(a.kind) || OWN_OUT.includes(a.kind)));
    if (own.some((a) => a.status === 'proving' || a.status === 'pending')) continue; // keeps its old baseline
    let explained = 0n;
    for (const a of own) {
      if (a.status !== 'settled' || accounted.has(a.id)) continue;
      accounted.add(a.id);
      const units = a.amount ? BigInt(a.amount) : 0n;
      explained += OWN_IN.includes(a.kind) ? units : -units;
    }
    const cur = b.privateUnits;
    const prevText = balances[b.key];
    balances[b.key] = cur.toString();
    if (prevText === undefined || input.emitsEvents(b.key)) continue;
    const expectedNow = BigInt(prevText) + explained;
    const floor = floors[b.key] ? BigInt(floors[b.key].units) + explained : undefined;
    if (cur < expectedNow) {
      // Nothing this device did explains the fall: remember the higher of the old floor and the expected balance.
      const keep = floor !== undefined && floor > expectedNow ? floor : expectedNow;
      floors[b.key] = { units: keep.toString(), at: floor !== undefined ? floors[b.key].at : now };
      continue;
    }
    const from = floor !== undefined && floor > expectedNow ? floor : expectedNow;
    if (floor !== undefined) {
      if (cur >= floor) delete floors[b.key];
      else floors[b.key] = { units: floor.toString(), at: floors[b.key].at };
    }
    const rise = cur - from;
    if (rise > 0n) {
      receipts.push({ id: `note-sync:${b.key}:${now}`, kind: 'receive', token: b.key, amount: rise.toString(), status: 'settled', createdAt: now });
    }
  }
  const present = new Set(input.activity.map((a) => a.id));
  return {
    receipts,
    baseline: { balances, accounted: [...accounted].filter((id) => present.has(id)).slice(-MAX_ACCOUNTED), ...(Object.keys(floors).length ? { floors } : {}) },
  };
}

const BASELINE_KEY = (aztecAddress: string) => `hl_aztec_balance_baseline_v1_${aztecAddress.toLowerCase()}`;

export function loadBalanceBaseline(aztecAddress: string): BalanceBaseline | null {
  try {
    const raw = window.localStorage.getItem(BASELINE_KEY(aztecAddress));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as BalanceBaseline;
    return parsed && parsed.balances && typeof parsed.balances === 'object' && Array.isArray(parsed.accounted) ? parsed : null;
  } catch {
    return null;
  }
}

export function saveBalanceBaseline(aztecAddress: string, baseline: BalanceBaseline) {
  try {
    window.localStorage.setItem(BASELINE_KEY(aztecAddress), JSON.stringify({ ...baseline, accounted: baseline.accounted.slice(-MAX_ACCOUNTED) }));
  } catch {
    // Storage full or blocked: detection resumes from the next successful read.
  }
}

/** A transaction the node reports dropped is shown as failed only after this long (another node may still hold it). */
export const DROP_GRACE_MS = 30 * 60_000;

/**
 * What an entry still "Waiting for the network" becomes, given the node's receipt for it, or null
 * to leave it as it is. `ageMs` is how long ago the entry was last updated.
 */
export function pendingOutcome(
  receipt: { isMined?: () => boolean; isDropped?: () => boolean; hasExecutionSucceeded?: () => boolean; status?: unknown; blockNumber?: unknown; error?: string } | null | undefined,
  ageMs: number,
): Partial<Activity> | null {
  if (!receipt) return null;
  if (receipt.isMined?.()) {
    // W17 (18 Dec 2026): success must be stated. A receipt without hasExecutionSucceeded (another
    // SDK) used to count as success, so a reverted transaction was shown as settled. Without the
    // method, the receipt's status says it; if nothing says it, the entry keeps waiting.
    const ok = typeof receipt.hasExecutionSucceeded === 'function'
      ? receipt.hasExecutionSucceeded()
      : typeof receipt.status === 'string' && /revert|fail/i.test(receipt.status) ? false
        : typeof receipt.status === 'string' && /success/i.test(receipt.status) ? true
          : null;
    if (ok === true) {
      return { status: 'settled', blockNumber: Number(receipt.blockNumber ?? 0) || undefined, error: undefined };
    }
    if (ok === null) return { error: 'The network included this transaction; its result could not be read yet.' };
    return { status: 'failed', error: 'The network included this transaction but it reverted. Check your balance before trying again.' };
  }
  if (receipt.isDropped?.() && ageMs > DROP_GRACE_MS) {
    return { status: 'failed', error: 'The network dropped this transaction. Check your balance; if it did not change, you can send it again.' };
  }
  return null;
}

/** An entry left "proving" without a transaction hash for this long, with nothing in flight, never reached the network. */
export const STALE_PROVING_MS = 15 * 60_000;
export const STALE_PROVING_ERROR = 'Not sent: the proof did not finish. Nothing left this device.';

/**
 * E-304: what a "proving" entry becomes when the wallet loads its activity, or null to leave it. A tab suspended
 * mid-proof (screen locked, app switched) leaves such an entry; with no live operation in this tab and no hash it is
 * a terminal "not sent". An entry with a hash is decided by the node's receipt (pendingOutcome), not here.
 */
export function staleProvingOutcome(a: Pick<Activity, 'status' | 'txHash' | 'createdAt'>, now: number, inflight: number): Partial<Activity> | null {
  if (inflight !== 0 || a.status !== 'proving' || a.txHash) return null;
  return now - (a.createdAt ?? 0) > STALE_PROVING_MS ? { status: 'failed', error: STALE_PROVING_ERROR } : null;
}

/** The label the activity list shows for an entry made by detectNoteReceipts. */
export const NOTE_SYNC_LABEL = 'Received (detected from your private balance)';
export function isNoteSyncActivity(a: Pick<Activity, 'id'>): boolean {
  return a.id.startsWith('note-sync:');
}
