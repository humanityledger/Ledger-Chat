/**
 * Data usage (design 222, ficha docs/plan/fichas/222-uso-de-datos.md).
 *
 * What this device sent and received this month, counted here and never sent anywhere:
 *   - files: encrypted attachments, voice notes, large-file pieces and story media that this
 *     device uploaded or downloaded through our storage (lib/chat/send-attachment.ts,
 *     lib/chat/large-file.ts, lib/chat/status-media.ts, RemoteAttachmentBubble, private notes);
 *   - calls: bytes of the call's connection as the browser reports them (RTCPeerConnection
 *     getStats, read by the 2 s quality check in LedgerChatV2).
 * Not counted: messages (the XMTP client does not report its traffic) and the wallet (protected).
 *
 * One small object under `ledger_data_usage` in localStorage: not synced (each device counts its
 * own traffic), and «Delete all data» removes it (lib/settings/localWipe.ts wipes `ledger_*`).
 * It starts again on the first day of each month, by this device's clock.
 */

export type DataUsageKind = 'files' | 'calls';

export interface DataUsage {
  v: 1;
  /** Local calendar month, YYYY-MM. */
  month: string;
  /** When counting began for this month (ms): the 1st at 00:00, or later the first time it counts. */
  since: number;
  files: number;
  calls: number;
  /** Short prefixes of the attachment digests already downloaded this month (count once). */
  seen: string[];
}

export const DATA_USAGE_KEY = 'ledger_data_usage';
/** How many downloaded attachments are remembered per month, oldest dropped first. */
export const SEEN_MAX = 1000;
/** One count can never add more than this (a large file is at most 32 GB). */
const MAX_BYTES_PER_COUNT = 40 * 1024 ** 3;
const DIGEST_PREFIX = 16;

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

export function monthOf(now: number): string {
  const d = new Date(now);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function monthStart(now: number): number {
  const d = new Date(now);
  return new Date(d.getFullYear(), d.getMonth(), 1).getTime();
}

export function emptyUsage(now: number, since = now): DataUsage {
  return { v: 1, month: monthOf(now), since, files: 0, calls: 0, seen: [] };
}

const count = (n: unknown): number => (typeof n === 'number' && Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0);

/**
 * The stored figures for this month. Another shape reads as nothing counted yet. A stored older
 * month means the counter was already running, so the new month counts from its first day.
 */
export function parseDataUsage(raw: string | null, now: number): DataUsage {
  if (!raw) return emptyUsage(now);
  let o: unknown;
  try { o = JSON.parse(raw); } catch { return emptyUsage(now); }
  if (!o || typeof o !== 'object') return emptyUsage(now);
  const u = o as Partial<DataUsage>;
  if (u.v !== 1 || typeof u.month !== 'string' || !/^\d{4}-\d{2}$/.test(u.month)) return emptyUsage(now);
  if (u.month !== monthOf(now)) return emptyUsage(now, monthStart(now));
  const since = typeof u.since === 'number' && Number.isFinite(u.since) ? Math.min(Math.max(u.since, monthStart(now)), now) : monthStart(now);
  const seen = Array.isArray(u.seen) ? u.seen.filter((s): s is string => typeof s === 'string' && s.length <= DIGEST_PREFIX).slice(-SEEN_MAX) : [];
  return { v: 1, month: u.month, since, files: count(u.files), calls: count(u.calls), seen };
}

/**
 * Adds bytes to one kind. With a digest, a download counts once a month on this device (a file
 * opened again comes from the browser's cache). Bad input (not a positive finite number) is ignored.
 */
export function addUsage(u: DataUsage, kind: DataUsageKind, bytes: number, now: number, digest?: string): DataUsage {
  const cur = u.month === monthOf(now) ? u : emptyUsage(now, monthStart(now));
  if (kind !== 'files' && kind !== 'calls') return cur;
  if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes <= 0) return cur;
  const add = Math.min(Math.floor(bytes), MAX_BYTES_PER_COUNT);
  if (add === 0) return cur;
  let seen = cur.seen;
  if (digest) {
    const key = digest.toLowerCase().replace(/[^0-9a-f]/g, '').slice(0, DIGEST_PREFIX);
    if (key) {
      if (seen.includes(key)) return cur;
      seen = [...seen, key].slice(-SEEN_MAX);
    }
  }
  return { ...cur, [kind]: cur[kind] + add, seen };
}

function store(storage?: StorageLike): StorageLike | null {
  if (storage) return storage;
  try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch { return null; }
}

/** This month's figures on this device (nothing counted yet when storage is blocked). */
export function readDataUsage(storage?: StorageLike, now = Date.now()): DataUsage {
  const s = store(storage);
  if (!s) return emptyUsage(now);
  try { return parseDataUsage(s.getItem(DATA_USAGE_KEY), now); } catch { return emptyUsage(now); }
}

/** Counts bytes sent or received. Never throws: a full or blocked storage just skips the count. */
export function recordDataUsage(kind: DataUsageKind, bytes: number, opts: { digest?: string; storage?: StorageLike; now?: number } = {}): void {
  const s = store(opts.storage);
  if (!s) return;
  const now = opts.now ?? Date.now();
  try {
    const before = parseDataUsage(s.getItem(DATA_USAGE_KEY), now);
    const after = addUsage(before, kind, bytes, now, opts.digest);
    if (after !== before) s.setItem(DATA_USAGE_KEY, JSON.stringify(after));
  } catch { /* storage full or blocked: not counted */ }
}

/**
 * Bytes sent plus received so far on a call's connection, from getStats(). Chrome and Safari give
 * transport totals; Firefox only candidate pairs, so their sum is used there. Null when neither.
 */
type StatLike = { type?: unknown; bytesSent?: unknown; bytesReceived?: unknown };

export function callBytesFromStats(stats: { forEach(cb: (r: StatLike) => void): void }): number | null {
  const num = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) && n > 0 ? n : 0);
  const has = (r: StatLike) => typeof r.bytesSent === 'number' || typeof r.bytesReceived === 'number';
  let transport = 0; let hasTransport = false;
  let pairs = 0; let hasPairs = false;
  stats.forEach((r) => {
    if (!r || typeof r !== 'object') return;
    if (r.type === 'transport' && has(r)) { transport += num(r.bytesSent) + num(r.bytesReceived); hasTransport = true; }
    if (r.type === 'candidate-pair' && has(r)) { pairs += num(r.bytesSent) + num(r.bytesReceived); hasPairs = true; }
  });
  if (hasTransport) return transport;
  if (hasPairs) return pairs;
  return null;
}

const callTotals = new WeakMap<object, number>();

/**
 * The bytes a call's connection used since the last reading of that same connection. The first
 * reading counts everything so far (each call has its own connection). A total that goes down
 * (a new transport after a network change) counts from zero again.
 */
export function callBytesDelta(connection: object, total: number | null): number {
  if (total === null || !Number.isFinite(total) || total < 0) return 0;
  const last = callTotals.get(connection);
  callTotals.set(connection, total);
  if (last === undefined || total < last) return total;
  return total - last;
}
