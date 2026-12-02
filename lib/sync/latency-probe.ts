/**
 * lib/sync/latency-probe.ts — B4 two-device latency probe (2 Dec 2026, docs/sync/TWO_DEVICE_VALIDATION.md).
 *
 * Debug only: nothing here runs unless localStorage `hl.debug.sync` is "1" on the device.
 *
 * Device A sends `__SIGNAL_PROBE__{ping}` into the person's own device-sync group (only their own
 * installations are in it). Device B, also in debug mode, answers `{pong}` at once. A measures the
 * round trip with its own clock, so there is no clock skew between devices; the one-way estimate is
 * half of it. The `__SIGNAL_` prefix keeps probes out of every chat list, unread count and
 * notification. Nothing goes to the Ledger Chat server; the evidence is copied by the tester.
 *
 * Console (device A, with hl.debug.sync = 1 on both devices):
 *   await hlSyncProbe.run(20)            // 20 pings, 1.5 s apart → { sent, answered, lost, rtt, oneWay }
 *   hlSyncProbe.evidence('iphone15-safari+mbp-chrome', 'new')   // JSON for docs/evidence/simultaneity/
 */

export const PROBE_PREFIX = '__SIGNAL_PROBE__';

export interface ProbeStats {
  sent: number;
  answered: number;
  lost: number;
  rttMs: { p50: number | null; p95: number | null; max: number | null };
  oneWayMs: { p50: number | null; p95: number | null };
}

export interface SyncTimings {
  /** ms from the sync service start until the contact DMs were opened (bootstrap). */
  bootMs?: number;
  /** ms until every conversation had every installation of this inbox. */
  fullMs?: number;
}

type ProbeMsg = { v: 1; t: 'ping' | 'pong'; n: string; d: string };

const TAB = Array.from({ length: 4 }, () => Math.floor(Math.random() * 256).toString(16).padStart(2, '0')).join('');
const pending = new Map<string, number>();
let lastStats: ProbeStats | null = null;

export const isProbeContent = (c: unknown): c is string => typeof c === 'string' && c.startsWith(PROBE_PREFIX);

export function debugEnabled(): boolean {
  try { return typeof window !== 'undefined' && window.localStorage?.getItem('hl.debug.sync') === '1'; } catch { return false; }
}

export function encodeProbe(m: Omit<ProbeMsg, 'v'>): string {
  return `${PROBE_PREFIX}${JSON.stringify({ v: 1, ...m })}`;
}

export function decodeProbe(content: unknown): ProbeMsg | null {
  if (!isProbeContent(content) || content.length > 200) return null;
  try {
    const m = JSON.parse(content.slice(PROBE_PREFIX.length));
    if (m?.v !== 1 || (m.t !== 'ping' && m.t !== 'pong')) return null;
    if (typeof m.n !== 'string' || !/^[0-9a-f]{1,32}$/.test(m.n)) return null;
    if (typeof m.d !== 'string' || !/^[0-9a-f]{8}$/.test(m.d)) return null;
    return m as ProbeMsg;
  } catch { return null; }
}

/** Nearest-rank percentile of a list of numbers (null when empty). */
export function percentile(values: readonly number[], p: number): number | null {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  const i = Math.min(s.length - 1, Math.max(0, Math.ceil(p * s.length) - 1));
  return Math.round(s[i]);
}

const clock = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
const rtts: number[] = [];

/**
 * A probe arrived from the own device-sync group. Answers pings from other tabs (debug only) and
 * records pongs for this tab's pings. Returns what it did.
 */
export function handleProbe(content: unknown, send: (text: string) => Promise<unknown>, opts: { tab?: string; now?: () => number; debug?: boolean } = {}): 'answered' | 'recorded' | 'ignored' {
  const m = decodeProbe(content);
  if (!m) return 'ignored';
  const tab = opts.tab ?? TAB;
  const debug = opts.debug ?? debugEnabled();
  if (m.t === 'ping' && m.d !== tab && debug) {
    void send(encodeProbe({ t: 'pong', n: m.n, d: m.d })).catch(() => null);
    return 'answered';
  }
  if (m.t === 'pong' && m.d === tab && pending.has(m.n)) {
    rtts.push((opts.now ?? clock)() - pending.get(m.n)!);
    pending.delete(m.n);
    return 'recorded';
  }
  return 'ignored';
}

export async function runProbe(opts: {
  send: (text: string) => Promise<unknown>;
  count?: number;
  gapMs?: number;
  timeoutMs?: number;
  tab?: string;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
}): Promise<ProbeStats> {
  const count = Math.max(1, Math.min(200, opts.count ?? 20));
  const gap = opts.gapMs ?? 1_500;
  const timeout = opts.timeoutMs ?? 15_000;
  const now = opts.now ?? clock;
  const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const tab = opts.tab ?? TAB;
  rtts.length = 0;
  pending.clear();
  for (let i = 0; i < count; i++) {
    const n = `${Date.now().toString(16)}${i.toString(16)}`.slice(-32);
    pending.set(n, now());
    await opts.send(encodeProbe({ t: 'ping', n, d: tab })).catch(() => null);
    if (i < count - 1) await sleep(gap);
  }
  const until = now() + timeout;
  while (pending.size && now() < until) await sleep(250);
  const lost = pending.size;
  pending.clear();
  const oneWay = rtts.map((r) => r / 2);
  lastStats = {
    sent: count,
    answered: rtts.length,
    lost,
    rttMs: { p50: percentile(rtts, 0.5), p95: percentile(rtts, 0.95), max: rtts.length ? Math.round(Math.max(...rtts)) : null },
    oneWayMs: { p50: percentile(oneWay, 0.5), p95: percentile(oneWay, 0.95) },
  };
  return lastStats;
}

/** Exact local timings, recorded by the sync service only in debug mode (never sent anywhere). */
export function recordSyncTiming(key: keyof SyncTimings, ms: number): void {
  if (!debugEnabled()) return;
  const g = globalThis as unknown as { __hlSyncTimings?: SyncTimings };
  g.__hlSyncTimings = { ...(g.__hlSyncTimings ?? {}), [key]: Math.round(ms) };
}

/** Evidence for docs/evidence/simultaneity/ (format: templates/b4-two-devices.json). No ids, no content. */
export function evidence(pair: string, role: 'new' | 'old') {
  const g = globalThis as unknown as { __hlSyncTimings?: SyncTimings };
  return {
    kind: 'hl-sync-evidence',
    v: 1,
    at: new Date().toISOString(),
    pair: String(pair).replace(/[^a-z0-9+._-]/gi, '').slice(0, 60),
    role,
    timings: { ...(g.__hlSyncTimings ?? {}) },
    probe: lastStats,
  };
}

/** Exposes window.hlSyncProbe in debug mode only. */
export function installProbeConsole(send: (text: string) => Promise<unknown>): void {
  if (!debugEnabled() || typeof window === 'undefined') return;
  (window as any).hlSyncProbe = {
    run: (count = 20) => runProbe({ send, count }),
    evidence: (pair = 'unnamed', role: 'new' | 'old' = 'new') => evidence(pair, role),
  };
  try { console.info('[hl-sync] probe ready: await hlSyncProbe.run(20); hlSyncProbe.evidence("<pair>", "new")'); } catch { /* no console */ }
}
