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
 *   hlSyncProbe.status()                 // timings so far and a local K2–K7 preview
 *   await hlSyncProbe.run(20)            // 20 pings, 1.5 s apart → { sent, answered, lost, rtt, oneWay }
 *   copy(hlSyncProbe.json('iphone15-safari+mbp-chrome', { v2AllChats: true, … }))   // evidence, ready to paste
 *   hlSyncProbe.help()                   // the manual fields and what each step must show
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

/**
 * Thresholds of K2–K7 (docs/architecture/SIMULTANEITY_CLOSURE_PLAN.md §4). They must equal LIMITS in
 * scripts/closure/verify-evidence.mjs; test/unit/sync/latency-probe.test.ts checks it.
 */
export const B4_LIMITS = {
  fullMs: 8_000,
  bootMs: 8_000,
  oneWayP50Ms: 2_000,
  oneWayP95Ms: 3_000,
  manualMaxS: 3,
  historyS: 120,
  minPings: 20,
} as const;

/** Exact local timings, recorded by the sync service only in debug mode (never sent anywhere). */
export function recordSyncTiming(key: keyof SyncTimings, ms: number): void {
  if (!debugEnabled()) return;
  const g = globalThis as unknown as { __hlSyncTimings?: SyncTimings };
  const v = Math.round(ms);
  g.__hlSyncTimings = { ...(g.__hlSyncTimings ?? {}), [key]: v };
  const limit = B4_LIMITS[key];
  try { console.info(`[hl-sync] B4 ${key}=${v} ms ${v < limit ? `< ${limit} OK` : `≥ ${limit} FAIL`}`); } catch { /* no console */ }
}

/** The manual answers of V2–V10, filled in by the tester. */
export interface ManualAnswers {
  v2AllChats: boolean | null;
  v4AllDelivered: boolean | null;
  v4MaxS: number | null;
  v5ReadS: number | null;
  v6NoGhost: boolean | null;
  v9Recovered: boolean | null;
  v10Resumed: boolean | null;
  historyS: number | null;
  notes: string;
}

const MANUAL_TYPES: Record<keyof ManualAnswers, 'boolean' | 'number' | 'string'> = {
  v2AllChats: 'boolean',
  v4AllDelivered: 'boolean',
  v4MaxS: 'number',
  v5ReadS: 'number',
  v6NoGhost: 'boolean',
  v9Recovered: 'boolean',
  v10Resumed: 'boolean',
  historyS: 'number',
  notes: 'string',
};
export const MANUAL_KEYS = Object.keys(MANUAL_TYPES) as Array<keyof ManualAnswers>;

/** Notes are free text: drop anything that looks like an address, id, e-mail or long number. */
export function scrubNotes(text: unknown): string {
  return String(text ?? '')
    .replace(/0x[0-9a-f]+/gi, '[id]')
    .replace(/\b[0-9a-f]{16,}\b/gi, '[id]')
    .replace(/[^\s@]+@[^\s@]+/g, '[email]')
    .replace(/\d{7,}/g, '[n]')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 200);
}

/**
 * Typed manual block: every key present (null when unknown), wrong types become null, unknown keys
 * are dropped. `problems` says what was fixed, so the tester can correct it before saving.
 */
export function normalizeManual(input: unknown): { manual: ManualAnswers; problems: string[] } {
  const src = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const problems: string[] = [];
  const manual = {} as Record<string, unknown>;
  for (const k of MANUAL_KEYS) {
    const v = src[k];
    const t = MANUAL_TYPES[k];
    if (t === 'string') { manual[k] = scrubNotes(v); continue; }
    if (v === undefined || v === null) { manual[k] = null; continue; }
    if (t === 'number' && typeof v === 'number' && Number.isFinite(v) && v >= 0) manual[k] = Math.round(v * 10) / 10;
    else if (t === 'boolean' && typeof v === 'boolean') manual[k] = v;
    else { manual[k] = null; problems.push(`${k}: expected ${t}, got ${JSON.stringify(v)}`); }
  }
  for (const k of Object.keys(src)) if (!(k in MANUAL_TYPES)) problems.push(`${k}: unknown field, dropped`);
  return { manual: manual as unknown as ManualAnswers, problems };
}

export const safePair = (pair: unknown) => String(pair ?? '').replace(/[^a-z0-9+._-]/gi, '').slice(0, 60) || 'unnamed';

/** Evidence for docs/evidence/simultaneity/ (format: templates/b4-two-devices.json). No ids, no content. */
export function evidence(pair: string, role: 'new' | 'old' = 'new', manual?: unknown) {
  const g = globalThis as unknown as { __hlSyncTimings?: SyncTimings };
  return {
    kind: 'hl-sync-evidence',
    v: 1,
    at: new Date().toISOString(),
    pair: safePair(pair),
    role,
    timings: { ...(g.__hlSyncTimings ?? {}) },
    probe: lastStats,
    manual: normalizeManual(manual).manual,
  };
}

/** The evidence as the exact text to save: pretty JSON with a final newline. */
export function evidenceJson(pair: string, manual?: unknown, role: 'new' | 'old' = 'new'): string {
  return `${JSON.stringify(evidence(pair, role, manual), null, 2)}\n`;
}

/** File name the verifier expects: b4-<YYYY-MM-DD>-<pair>.json. */
export function evidenceFileName(pair: string, at: Date = new Date()): string {
  return `b4-${at.toISOString().slice(0, 10)}-${safePair(pair)}.json`;
}

export type CheckStatus = 'PASS' | 'FAIL' | 'MISSING';
type Ev = ReturnType<typeof evidence>;
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/**
 * Local preview of K2–K7 for one file, with the same thresholds as the verifier. The verifier also
 * needs ≥ 2 device pairs; that cannot be seen from one device.
 */
export function selfCheck(ev: Pick<Ev, 'timings' | 'probe' | 'manual'>): Record<'K2' | 'K3' | 'K4' | 'K5' | 'K6' | 'K7', { status: CheckStatus; why: string }> {
  const L = B4_LIMITS;
  const t = ev.timings as SyncTimings;
  const m = ev.manual;
  const p = ev.probe;
  const r = (status: CheckStatus, why: string) => ({ status, why });
  const bool = (v: boolean | null, okWhy: string, failWhy: string, missWhy: string) => (v === true ? r('PASS', okWhy) : v === false ? r('FAIL', failWhy) : r('MISSING', missWhy));
  const k2 = !num(t.fullMs) ? r('MISSING', 'no fullMs yet: wait for "[hl-sync] B4 fullMs=…"')
    : t.fullMs >= L.fullMs ? r('FAIL', `fullMs ${t.fullMs} ≥ ${L.fullMs}`)
    : m.v2AllChats === true ? r('PASS', `fullMs ${t.fullMs}`)
    : m.v2AllChats === false ? r('FAIL', 'v2AllChats is false') : r('MISSING', 'set manual.v2AllChats');
  const k3 = !num(t.bootMs) ? r('MISSING', 'no bootMs yet') : t.bootMs < L.bootMs ? r('PASS', `bootMs ${t.bootMs}`) : r('FAIL', `bootMs ${t.bootMs} ≥ ${L.bootMs}`);
  let k4: { status: CheckStatus; why: string };
  if (!p) k4 = r('MISSING', 'run: await hlSyncProbe.run(20)');
  else if (p.sent < L.minPings) k4 = r('FAIL', `only ${p.sent} pings, need ${L.minPings}`);
  else if (p.answered !== p.sent) k4 = r('FAIL', `${p.lost} of ${p.sent} pings unanswered: is debug on in the other device?`);
  else if (!num(p.oneWayMs.p50) || !num(p.oneWayMs.p95) || p.oneWayMs.p50 >= L.oneWayP50Ms || p.oneWayMs.p95 >= L.oneWayP95Ms) k4 = r('FAIL', `one way p50 ${p.oneWayMs.p50} / p95 ${p.oneWayMs.p95} ms`);
  else if (m.v4AllDelivered === null || m.v4MaxS === null || m.v5ReadS === null) k4 = r('MISSING', 'set manual.v4AllDelivered, v4MaxS and v5ReadS');
  else if (m.v4AllDelivered !== true || m.v4MaxS >= L.manualMaxS || m.v5ReadS >= L.manualMaxS) k4 = r('FAIL', `manual: delivered ${m.v4AllDelivered}, max ${m.v4MaxS} s, read ${m.v5ReadS} s`);
  else k4 = r('PASS', `p50 ${p.oneWayMs.p50} / p95 ${p.oneWayMs.p95} ms`);
  const k5 = m.historyS === null ? r('MISSING', 'historyS (only with PR-1 and the flag)') : m.historyS < L.historyS ? r('PASS', `${m.historyS} s`) : r('FAIL', `${m.historyS} s ≥ ${L.historyS}`);
  const k6 = bool(m.v6NoGhost, 'no ghost chats', 'a chat came back or was duplicated', 'set manual.v6NoGhost');
  const k7 = m.v9Recovered === true && m.v10Resumed === true ? r('PASS', 'recovered and resumed')
    : m.v9Recovered === false || m.v10Resumed === false ? r('FAIL', `v9 ${m.v9Recovered}, v10 ${m.v10Resumed}`) : r('MISSING', 'set manual.v9Recovered and v10Resumed');
  return { K2: k2, K3: k3, K4: k4, K5: k5, K6: k6, K7: k7 };
}

const HELP = `hlSyncProbe (B4, docs/sync/TWO_DEVICE_VALIDATION.md)
  status()                     timings so far + local K2–K7 preview
  await run(20)                probe with the old device open (debug on in both)
  json(pair, manual)           evidence text; in DevTools: copy(hlSyncProbe.json(...))
  fileName(pair)               where to save it in docs/evidence/simultaneity/
  manual fields: ${MANUAL_KEYS.join(', ')}`;

/** Exposes window.hlSyncProbe in debug mode only. */
export function installProbeConsole(send: (text: string) => Promise<unknown>): void {
  if (!debugEnabled() || typeof window === 'undefined') return;
  const status = (manual?: unknown) => {
    const ev = evidence('status', 'new', manual);
    const checks = selfCheck(ev);
    try { console.table(Object.fromEntries(Object.entries(checks).map(([k, v]) => [k, `${v.status}: ${v.why}`]))); } catch { /* no console.table */ }
    return { timings: ev.timings, probe: ev.probe, checks };
  };
  (window as any).hlSyncProbe = {
    help: () => { try { console.info(HELP); } catch { /* no console */ } return HELP; },
    status,
    run: async (count = 20) => {
      const stats = await runProbe({ send, count });
      try { console.info(`[hl-sync] B4 probe ${stats.answered}/${stats.sent} answered; one way p50 ${stats.oneWayMs.p50} ms, p95 ${stats.oneWayMs.p95} ms (need < ${B4_LIMITS.oneWayP50Ms} / < ${B4_LIMITS.oneWayP95Ms})`); } catch { /* no console */ }
      return stats;
    },
    evidence: (pair = 'unnamed', role: 'new' | 'old' = 'new', manual?: unknown) => evidence(pair, role, manual),
    json: (pair = 'unnamed', manual?: unknown, role: 'new' | 'old' = 'new') => {
      const { problems } = normalizeManual(manual);
      if (problems.length) try { console.warn(`[hl-sync] B4 manual fields fixed: ${problems.join('; ')}`); } catch { /* no console */ }
      status(manual);
      try { console.info(`[hl-sync] B4 save as docs/evidence/simultaneity/${evidenceFileName(pair)}`); } catch { /* no console */ }
      return evidenceJson(pair, manual, role);
    },
    fileName: (pair = 'unnamed') => evidenceFileName(pair),
  };
  try { console.info('[hl-sync] probe ready: hlSyncProbe.help()'); } catch { /* no console */ }
}
