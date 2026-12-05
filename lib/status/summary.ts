/**
 * lib/status/summary.ts (server only): the public status of Ledger Chat and of the Aztec network it
 * uses, for /status and for the maintenance gate (5 Dec 2026).
 *
 * Every component is measured, never assumed: a database query, a Redis round trip, the migrations
 * table, the server's own configuration, the ZKPassport verifier loading, the delivery and payment
 * reports of the last 24 hours (lib/ops/counters.ts), and the pinned Aztec Alpha node read by the
 * protocol report (lib/protocol/read.ts). One check runs at a time per server; its result is reused
 * for 20 s. States and their colours are defined in lib/status/logic.ts.
 *
 * History: each fresh check adds one count per component and state to a Redis hash per UTC day
 * (status:day:YYYYMMDD, kept 100 days). A day without counts is "no data", never green.
 *
 * Maintenance (logic.ts maintenanceDecision): MAINTENANCE_MODE=on forces it, =off forbids it;
 * otherwise only a critical component (database, migrations, sign-in configuration) down in two checks
 * in a row. Aztec, XMTP or ZKPassport problems turn their bars red but never close the chat.
 */
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { prisma } from '@/lib/prisma';
import { checkRedisHealth, redisClient, safeRedisGet, safeRedisSet } from '@/lib/redis/client';
import { latestMigrationName, migrationProgress } from '@/lib/health';
import { currentReport } from '@/lib/protocol/read';
import { readCounters } from '@/lib/ops/counters';
import { alphaAlerts } from '@/lib/ops/alerts';
import { PAYMENT_STAGES } from '@/lib/aztec/wallet/payment-report';
import { AZTEC_NETWORKS } from '@/lib/aztec/sequencer/networks';
import { loadZkPassportSdk } from '@/lib/personhood/verify';
import { applyPersonhoodQuery, personhoodDomain, personhoodRequired } from '@/lib/personhood/config';
import { maintenanceDecision, overallOf, type DayCount, type Overall, type State } from './logic';

export type { State, DayCount } from './logic';
export type Group = 'app' | 'aztec';

export interface StatusComponent {
  id: string;
  group: Group;
  name: string;
  /** What it is, in one line. */
  description: string;
  /** What it means for a person using Ledger Chat when it is not green. */
  impact: string;
  state: State;
  /** English text with {placeholders}, translated by the page; params fill it. "{value}" is shown as is. */
  detail: string;
  params?: Record<string, string | number>;
  latencyMs?: number | null;
  /** A critical component down twice in a row puts Ledger Chat in maintenance. */
  critical?: boolean;
}

export interface AztecFacts {
  network: string;
  l1ChainId: number;
  pinnedRollupVersion: number;
  pinnedNodeVersion: string;
  nodeVersion: string | null;
  rollupVersion: number | null;
  block: number | null;
  secondsSinceNewBlock: number | null;
}

export interface StatusSummary {
  checkedAt: string;
  overall: Overall;
  maintenance: { on: boolean; reason: 'manual' | 'critical' | null };
  build: { commit: string | null; uptimeMinutes: number };
  components: StatusComponent[];
  aztec: AztecFacts;
  /** Per component, the last 90 UTC days, oldest first; null = no data that day. */
  history: Record<string, (DayCount | null)[]>;
}

const TIMEOUT_MS = 3_000;
const CACHE_MS = 20_000;
const DAYS = 90;
const DELIVERY = ['send_published', 'send_failed', 'publish_gave_up', 'stream_failed', 'receive_unresolved'] as const;
const PINS = AZTEC_NETWORKS.mainnet as any;

function withTimeout<T>(p: Promise<T>, ms = TIMEOUT_MS): Promise<T> {
  return Promise.race([p, new Promise<T>((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);
}

const realRedis = () => !!redisClient && !(redisClient as any).__isMock && !(redisClient as any).__isBuildMock;

function web(): StatusComponent {
  return {
    id: 'web', group: 'app', name: 'Web app', description: 'ledgerchat.org answers.',
    impact: 'If this is down, the site does not open.',
    state: 'operational', detail: 'Up {minutes} min', params: { minutes: Math.round(process.uptime() / 60) },
  };
}

async function database(): Promise<StatusComponent> {
  const base = { id: 'database', group: 'app' as const, name: 'Database', description: 'Accounts, contacts and communities.', impact: 'Sign in, contacts and communities stop working. Messages already on your device stay readable.', critical: true };
  if (!process.env.DATABASE_URL) return { ...base, state: 'outage', detail: 'Not configured' };
  const t0 = Date.now();
  try {
    await withTimeout(prisma.$queryRaw`SELECT 1`);
    const ms = Date.now() - t0;
    return { ...base, state: ms < 1_000 ? 'operational' : 'degraded', detail: 'Answered in {ms} ms', params: { ms }, latencyMs: ms };
  } catch {
    return { ...base, state: 'outage', detail: 'No answer', latencyMs: null };
  }
}

let shipped: string | null | undefined;
async function migrations(): Promise<StatusComponent> {
  const base = { id: 'migrations', group: 'app' as const, name: 'Database schema', description: 'The database matches this version of Ledger Chat.', impact: 'New features that need the newest tables may fail until the update is applied.', critical: true };
  try {
    if (shipped === undefined) {
      try { shipped = latestMigrationName(readdirSync(join(process.cwd(), 'prisma', 'migrations'))); } catch { shipped = null; }
    }
    const failed = await withTimeout(prisma.$queryRaw<{ migration_name: string }[]>`SELECT migration_name FROM "_prisma_migrations" WHERE finished_at IS NULL AND rolled_back_at IS NULL`);
    if (failed.length) return { ...base, state: 'outage', detail: 'A migration needs attention' };
    const last = await withTimeout(prisma.$queryRaw<{ migration_name: string }[]>`SELECT migration_name FROM "_prisma_migrations" WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL ORDER BY migration_name DESC LIMIT 1`);
    const progress = migrationProgress(last[0]?.migration_name ?? null, shipped ?? null);
    return progress === 'BEHIND'
      ? { ...base, critical: false, state: 'limited', detail: 'Behind this version' }
      : { ...base, state: 'operational', detail: 'Up to date' };
  } catch {
    return { ...base, critical: false, state: 'limited', detail: 'Could not be read' };
  }
}

async function cache(): Promise<StatusComponent> {
  const base = { id: 'cache', group: 'app' as const, name: 'Real-time cache', description: 'Online status, device linking and delivery between servers.', impact: 'Online status, linking a device and instant delivery between servers slow down or pause.' };
  if (!process.env.REDIS_URL) return { ...base, state: 'limited', detail: 'Not configured' };
  try {
    const r = await withTimeout(checkRedisHealth());
    if (r.mode !== 'real' || !r.ok) return { ...base, state: 'outage', detail: 'No answer' };
    const ms = r.latencyMs ?? 0;
    return { ...base, state: ms < 500 ? 'operational' : 'degraded', detail: 'Answered in {ms} ms', params: { ms }, latencyMs: ms };
  } catch {
    return { ...base, state: 'outage', detail: 'No answer' };
  }
}

function signIn(): StatusComponent {
  const ok = !!process.env.JWT_SECRET && !!process.env.PERSONHOOD_ID_SECRET;
  return {
    id: 'signin', group: 'app', name: 'Sign in', description: 'Passkeys, sessions and one person, one account.',
    impact: 'Nobody can sign in. People already signed in keep their session.', critical: true,
    state: ok ? 'operational' : 'outage', detail: ok ? 'Configured' : 'Missing configuration',
  };
}

/**
 * 5 Dec 2026: this check used a loader of its own, which failed in production and reported
 * "could not be loaded" while real verifications answered 200. It now runs the verification's own
 * code path: the same loader (loadZkPassportSdk) and the same query builder, without a proof.
 */
let sdkCheck: { at: number; ok: boolean; error?: string } | undefined;
let sdkPending: Promise<void> | null = null;
/** Loading the SDK takes from 1 to about 20 s on a cold server; it runs in the background. */
function startSdkCheck(): void {
  if (sdkPending) return;
  sdkPending = (async () => {
    // require() of the SDK is synchronous: let this answer leave first, then load.
    await new Promise((r) => setTimeout(r, 0));
    try {
      const mod = await withTimeout(loadZkPassportSdk(), 90_000);
      const zk = new mod.ZKPassport(personhoodDomain());
      applyPersonhoodQuery(zk.createQuery(), null, 'hlp1-status-check').done();
      sdkCheck = { at: Date.now(), ok: true };
    } catch (e) {
      sdkCheck = { at: Date.now(), ok: false, error: String((e as Error)?.message || e).slice(0, 160) };
      console.error('[status] ZKPassport verifier check failed:', sdkCheck.error);
    } finally {
      sdkPending = null;
    }
  })();
}

async function zkpassport(): Promise<StatusComponent> {
  const base = { id: 'zkpassport', group: 'app' as const, name: 'ZKPassport verification', description: 'Checks the proof made on your phone from your document.', impact: 'New verifications and sign ins with ZKPassport fail. Open sessions are not affected.' };
  if (!personhoodRequired()) return { ...base, state: 'limited', detail: 'Switched off by the operator' };
  // A success is kept; a failure is checked again after a minute.
  if (!sdkCheck || (!sdkCheck.ok && Date.now() - sdkCheck.at > 60_000)) startSdkCheck();
  if (!sdkCheck) return { ...base, state: 'info', detail: 'Loading the verifier' };
  return sdkCheck.ok ? { ...base, state: 'operational', detail: 'Verifier ready' } : { ...base, state: 'outage', detail: 'Verifier could not be loaded' };
}

function push(): StatusComponent {
  const ok = !!process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && !!process.env.VAPID_PRIVATE_KEY;
  return {
    id: 'push', group: 'app', name: 'Notifications', description: 'Web push to your devices.',
    impact: 'You only see new messages and requests while Ledger Chat is open.',
    state: ok ? 'operational' : 'limited', detail: ok ? 'Configured' : 'Not configured',
  };
}

async function messaging(): Promise<StatusComponent> {
  const base = { id: 'messaging', group: 'app' as const, name: 'Encrypted messages (XMTP)', description: 'Delivery reported by open Ledger Chat pages, last 24 hours.', impact: 'Messages may take longer to arrive or need to be sent again.' };
  try {
    const d = await withTimeout(readCounters('delivery', DELIVERY));
    const sent = d.send_published ?? 0;
    const failed = (d.send_failed ?? 0) + (d.publish_gave_up ?? 0);
    if (sent + failed === 0) return { ...base, state: 'info', detail: 'No reports in 24 h' };
    const bad = alphaAlerts({ payments: {}, delivery: d, nodeStalledSeconds: 0 }).some((a) => a.key === 'delivery_failures');
    return { ...base, state: bad ? 'degraded' : 'operational', detail: '{sent} sent, {failed} failed in 24 h', params: { sent, failed } };
  } catch {
    return { ...base, state: 'info', detail: 'Could not be read' };
  }
}

async function payments(): Promise<StatusComponent> {
  const base = { id: 'payments', group: 'aztec' as const, name: 'Private payments', description: 'cUSDC payments reported by open pages, last 24 hours.', impact: 'Private payments may fail or take longer to confirm. Funds are not lost: a payment that fails does not move them.' };
  try {
    const p = await withTimeout(readCounters('payment', PAYMENT_STAGES));
    const mined = p.mined ?? 0;
    const failed = p.failed ?? 0;
    if ((p.attempted ?? 0) + mined + failed === 0) return { ...base, state: 'info', detail: 'No payments in 24 h' };
    const bad = alphaAlerts({ payments: p, delivery: {}, nodeStalledSeconds: 0 }).some((a) => a.key === 'payment_failures');
    return { ...base, state: bad ? 'degraded' : 'operational', detail: '{mined} confirmed, {failed} failed in 24 h', params: { mined, failed } };
  } catch {
    return { ...base, state: 'info', detail: 'Could not be read' };
  }
}

/** Seconds since the node's block number last changed (its own key, separate from /api/status/alpha). */
async function stalled(block: number | null, now: number): Promise<number | null> {
  if (block === null) return null;
  const prev = await safeRedisGet('status:node:last');
  let last: { block: number; at: number } | null = null;
  try { last = prev && prev !== 'TIMEOUT' ? JSON.parse(prev) : null; } catch { last = null; }
  if (!last || last.block !== block) {
    await safeRedisSet('status:node:last', JSON.stringify({ block, at: now }), 'EX', 86_400);
    return 0;
  }
  return Math.max(0, Math.round((now - last.at) / 1000));
}

const fromMetric = (m: any): State =>
  !m ? 'outage' : m.status === 'live' ? 'operational' : m.status === 'mismatch' || m.status === 'unavailable' ? 'outage' : 'info';

/** "Node 6.1.0, rollup version 2070860440, settling on L1 chain 1." (lib/protocol/metrics.ts) */
export function parseNodeDetail(detail: unknown): { nodeVersion: string | null; rollupVersion: number | null } {
  const m = /Node (\S+), rollup version (\d+)/.exec(String(detail ?? ''));
  return { nodeVersion: m ? m[1] : null, rollupVersion: m ? Number(m[2]) : null };
}

async function aztec(now: number): Promise<{ components: StatusComponent[]; facts: AztecFacts }> {
  const facts: AztecFacts = {
    network: String(PINS?.label ?? 'Aztec Alpha'), l1ChainId: Number(PINS?.l1ChainId ?? 1),
    pinnedRollupVersion: Number(PINS?.rollupVersion ?? 0), pinnedNodeVersion: String(PINS?.nodeVersion ?? ''),
    nodeVersion: null, rollupVersion: null, block: null, secondsSinceNewBlock: null,
  };
  const nodeImpact = 'The private wallet refuses to move value until the node matches the pinned network again. Messages are not affected.';
  try {
    const report = await withTimeout(currentReport(), 10_000);
    const by = (id: string) => report.metrics.find((m: any) => m.id === id);
    const node = by('aztec-node');
    const pins = by('l1-pins');
    const contracts = by('contracts');
    const block = report.anchorBlock;
    const s = await stalled(block, now);
    Object.assign(facts, parseNodeDetail(node?.detail), { block, secondsSinceNewBlock: s });
    const nodeState = fromMetric(node);
    const blockState: State = block === null ? 'outage' : s !== null && s > 1_800 ? 'outage' : s !== null && s > 600 ? 'degraded' : 'operational';
    const versionNote = facts.nodeVersion && facts.pinnedNodeVersion && facts.nodeVersion !== facts.pinnedNodeVersion;
    return {
      facts,
      components: [
        {
          id: 'aztec-node', group: 'aztec', name: 'Aztec Alpha node', description: 'The node answers and runs the network this build is pinned to.', impact: nodeImpact,
          // A newer node software on the same rollup, chain and contracts is not drift (lib/protocol/metrics.ts):
          // the protocol is the same, so it is green; the detail still names both versions.
          state: nodeState,
          detail: nodeState === 'outage' ? (node?.status === 'mismatch' ? 'Differs from the pinned network' : 'No answer') : versionNote ? 'Node {node}, same rollup as this build ({pinned})' : 'Node {node}, rollup {rollup}',
          params: { node: facts.nodeVersion ?? '?', pinned: facts.pinnedNodeVersion, rollup: facts.rollupVersion ?? '?' },
        },
        {
          id: 'aztec-blocks', group: 'aztec', name: 'Block production', description: 'New blocks keep arriving on Aztec Alpha.', impact: 'Private payments wait until blocks are produced again.',
          state: blockState, detail: block === null ? 'No answer' : 'Block {block}, last change {s} s ago', params: block === null ? undefined : { block, s: s ?? 0 },
        },
        {
          id: 'aztec-pins', group: 'aztec', name: 'Ethereum settlement', description: 'Chain, rollup and Fee Juice portal match the pinned values.', impact: nodeImpact,
          state: fromMetric(pins), detail: pins?.status === 'live' ? 'Ethereum chain {chain}, matches' : 'Not compared', params: { chain: facts.l1ChainId },
        },
        {
          id: 'aztec-contracts', group: 'aztec', name: 'Our contracts on Alpha', description: 'Deployments recorded in deployments/aztec-mainnet.json.', impact: 'Features that need our own contracts stay unavailable.',
          state: fromMetric(contracts), detail: contracts?.value ? '{count} recorded' : contracts?.status === 'not-deployed' ? 'None deployed yet' : 'Not read', params: contracts?.value ? { count: String(contracts.value) } : undefined,
        },
      ],
    };
  } catch {
    return {
      facts,
      components: [{ id: 'aztec-node', group: 'aztec', name: 'Aztec Alpha node', description: 'The node answers and runs the network this build is pinned to.', impact: nodeImpact, state: 'outage', detail: 'No answer' }],
    };
  }
}

const dayKey = (t: number) => new Date(t).toISOString().slice(0, 10).replace(/-/g, '');

async function record(components: StatusComponent[], now: number): Promise<void> {
  if (!realRedis()) return;
  try {
    const key = `status:day:${dayKey(now)}`;
    const m = (redisClient as any).multi();
    for (const c of components) if (c.state !== 'info') m.hincrby(key, `${c.id}:${c.state}`, 1);
    m.expire(key, 100 * 86_400);
    await withTimeout(m.exec());
  } catch { /* history is best effort */ }
}

async function history(ids: string[], now: number): Promise<Record<string, (DayCount | null)[]>> {
  const out: Record<string, (DayCount | null)[]> = Object.fromEntries(ids.map((id) => [id, Array(DAYS).fill(null)]));
  if (!realRedis()) return out;
  try {
    const days = Array.from({ length: DAYS }, (_, i) => now - (DAYS - 1 - i) * 86_400_000);
    const p = (redisClient as any).pipeline();
    for (const t of days) p.hgetall(`status:day:${dayKey(t)}`);
    const res: [Error | null, Record<string, string>][] = await withTimeout(p.exec());
    res.forEach(([err, h], i) => {
      if (err || !h) return;
      const d = new Date(days[i]).toISOString().slice(0, 10);
      for (const id of ids) {
        const n = (st: string) => Number(h[`${id}:${st}`] || 0);
        const c: DayCount = { d, operational: n('operational'), limited: n('limited'), degraded: n('degraded'), outage: n('outage') };
        if (c.operational + c.limited + c.degraded + c.outage > 0) out[id][i] = c;
      }
    });
  } catch { /* no history: the bars show "no data" */ }
  return out;
}

async function maintenance(components: StatusComponent[]): Promise<StatusSummary['maintenance']> {
  const critical = components.some((c) => c.critical && c.state === 'outage');
  const prev = await safeRedisGet('status:critical:prev');
  await safeRedisSet('status:critical:prev', critical ? '1' : '0', 'EX', 300);
  return maintenanceDecision(process.env.MAINTENANCE_MODE, critical, prev === '1');
}

export async function computeStatus(now = Date.now()): Promise<StatusSummary> {
  const [db, mig, redis, msg, pay, az] = await Promise.all([database(), migrations(), cache(), messaging(), payments(), aztec(now)]);
  // After the timed checks, so loading the SDK never inflates a measured latency.
  const zkp = await zkpassport();
  const components: StatusComponent[] = [web(), signIn(), zkp, db, mig, redis, msg, push(), ...az.components, pay];
  const [maint] = await Promise.all([maintenance(components), record(components, now)]);
  return {
    checkedAt: new Date(now).toISOString(),
    overall: overallOf(components.map((c) => c.state)),
    maintenance: maint,
    build: { commit: (process.env.RAILWAY_GIT_COMMIT_SHA || '').slice(0, 12) || null, uptimeMinutes: Math.round(process.uptime() / 60) },
    components,
    aztec: az.facts,
    history: await history(components.map((c) => c.id), now),
  };
}

let cached: { at: number; value: StatusSummary } | null = null;
let inFlight: Promise<StatusSummary> | null = null;

export function statusSummary(): Promise<StatusSummary> {
  if (cached && Date.now() - cached.at < CACHE_MS) return Promise.resolve(cached.value);
  if (!inFlight) {
    inFlight = computeStatus()
      .then((value) => { cached = { at: Date.now(), value }; return value; })
      .finally(() => { inFlight = null; });
  }
  return inFlight;
}
