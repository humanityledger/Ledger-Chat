/**
 * GET /api/status/alpha — measured data only (package 6): counts of the delivery and payment
 * reports over the last 24 hours, whether the Aztec Alpha node's block number is moving, and the
 * alerts those numbers raise (lib/ops/alerts.ts). No target, estimate or uptime claim is returned.
 * Public; nothing personal is in it. Read by /status and by the "Alpha alerts" workflow.
 */
import { NextResponse } from 'next/server';
import { readCounters } from '@/lib/ops/counters';
import { SYNC_CODES, bucketPercentile } from '@/lib/sync/telemetry-codes';
import { alphaAlerts, ALERT_THRESHOLDS } from '@/lib/ops/alerts';
import { PAYMENT_REASONS, PAYMENT_STAGES } from '@/lib/aztec/wallet/payment-report';
import { safeRedisGet, safeRedisSet } from '@/lib/redis/client';
import { AZTEC_NETWORKS } from '@/lib/aztec/sequencer/networks';
import { rolloutPercent } from '@/lib/flags/rollout';
import { dailyNewMax, newVerificationCounts, SPIKE, verificationSpike } from '@/lib/personhood/new-count';
import { campaignTotals } from '@/lib/stats/campaign-count';

export const dynamic = 'force-dynamic';

const DELIVERY = ['send_published', 'send_failed', 'publish_gave_up', 'stream_failed', 'receive_unresolved'] as const;

async function nodeBlock(): Promise<number | null> {
  try {
    const res = await fetch(process.env.AZTEC_MAINNET_NODE_URL || AZTEC_NETWORKS.mainnet.publicNodeRpc, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'node_getBlockNumber', params: [] }),
      redirect: 'error',
      cache: 'no-store',
      signal: AbortSignal.timeout(6_000),
    });
    const body: any = await res.json().catch(() => null);
    const n = Number(body?.result);
    return res.ok && Number.isSafeInteger(n) && n > 0 ? n : null;
  } catch {
    return null;
  }
}

/** Seconds since the block number last changed, from the previous reading kept in Redis. */
async function stalledSeconds(block: number | null, now: number): Promise<number | null> {
  if (block === null) return null;
  const prev = await safeRedisGet('ops:node:last');
  let last: { block: number; seenAt: number } | null = null;
  try { last = prev && prev !== 'TIMEOUT' ? JSON.parse(prev) : null; } catch { last = null; }
  if (!last || last.block !== block) {
    await safeRedisSet('ops:node:last', JSON.stringify({ block, seenAt: now }), 'EX', 86400);
    return 0;
  }
  return Math.max(0, Math.round((now - last.seenAt) / 1000));
}

export async function GET() {
  const now = Date.now();
  const [payments, failedByReason, delivery, syncCounts, block] = await Promise.all([
    readCounters('payment', PAYMENT_STAGES),
    readCounters('payment', PAYMENT_REASONS.map((r) => `failed_${r}`)),
    readCounters('delivery', DELIVERY),
    readCounters('sync', SYNC_CODES),
    nodeBlock(),
  ]);
  const stalled = await stalledSeconds(block, now);
  const alerts = alphaAlerts({ payments, delivery, nodeStalledSeconds: stalled });
  // New ZKPassport verifications per UTC day (7 Dec 2026, BN254 warning): counts only, no person.
  const spike = verificationSpike(await newVerificationCounts(15, new Date(now)));
  const newMax = dailyNewMax();
  if (spike.spike) alerts.push({ key: 'personhood_spike', detail: `${spike.today} new verifications today against a 14-day mean of ${spike.mean14}` });
  // The jobs that run by themselves (lib/ops/schedule.ts): one that stopped is an alert, the watch too.
  const { jobsNow } = await import('@/lib/ops/schedule');
  const jobs = await jobsNow().catch(() => []);
  const late = jobs.filter((j) => j.late).map((j) => j.name);
  if (late.length) alerts.push({ key: 'job_late', detail: `${late.join(', ')}: no good run in two periods` });
  // Arrivals from our outreach links over 7 days, by source and kind of page (lib/stats/campaign.ts).
  const bn254Campaign = await campaignTotals('bn254', 7, new Date(now));
  return NextResponse.json(
    {
      measuredAt: new Date(now).toISOString(),
      window: '24h',
      network: 'Aztec Alpha',
      payments: { ...payments, failedByReason: Object.fromEntries(PAYMENT_REASONS.map((r) => [r, failedByReason[`failed_${r}`] ?? 0])) },
      delivery,
      // Multi-device sync (2 Dec 2026): time until a new device sees every chat, as buckets.
      sync: {
        counts: syncCounts,
        newDeviceFull: { p50: bucketPercentile(syncCounts, 'full', 0.5), p95: bucketPercentile(syncCounts, 'full', 0.95) },
        contactsOpened: { p50: bucketPercentile(syncCounts, 'boot', 0.5), p95: bucketPercentile(syncCounts, 'boot', 0.95) },
        communityJoin: { p50: bucketPercentile(syncCounts, 'join', 0.5), p95: bucketPercentile(syncCounts, 'join', 0.95) },
      },
      // Rollout of the multi-device flags of the deployed build, as percentages (K12 of
      // docs/architecture/SIMULTANEITY_CLOSURE_PLAN.md needs 7 days at 100 %). The SSE kill switch counts as 0.
      rollout: {
        nativeHistory: rolloutPercent(process.env.NEXT_PUBLIC_XMTP_NATIVE_HISTORY_SYNC),
        eventsSse: process.env.EVENTS_SSE_DISABLED === '1' ? 0 : rolloutPercent(process.env.NEXT_PUBLIC_EVENTS_SSE),
      },
      node: { blockNumber: block, secondsSinceNewBlock: stalled },
      personhood: { newToday: spike.today, mean14: spike.mean14, spikeRule: SPIKE, dailyNewMax: newMax, newPaused: newMax === 0 },
      campaigns: { bn254: bn254Campaign },
      jobs,
      thresholds: ALERT_THRESHOLDS,
      alerts,
    },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
