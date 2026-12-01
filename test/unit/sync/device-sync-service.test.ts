/**
 * DeviceSyncService and its anonymous telemetry (2 Dec 2026).
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { createDeviceSyncService, type DeviceSyncDeps } from '@/lib/sync/device-sync-service';
import { SYNC_CODES, bucketPercentile, isSyncCode, syncBucket } from '@/lib/sync/telemetry-codes';

const done = { checked: 3, covered: 3, missing: 0, signals: 0, waiting: 0, ms: 5 };

function harness(over: DeviceSyncDeps = {}, client: any = {}) {
  const codes: string[] = [];
  let t = 1_000;
  const svc = createDeviceSyncService(client, {
    bootstrap: async () => 2,
    cover: async () => done,
    report: (c) => codes.push(c),
    now: () => t,
    nativeHistoryEnabled: false,
    ...over,
  });
  return { svc, codes, advance: (ms: number) => { t += ms; } };
}

describe('DeviceSyncService', () => {
  it('reports how long a new device took to see every chat, once, as a bucket', async () => {
    let r = { ...done, missing: 2, signals: 1 };
    const h = harness({ cover: async () => r });
    h.advance(1_500);
    await h.svc.cover();
    expect(h.codes).toEqual(['cover_missing', 'cover_signal']);
    r = done;
    h.advance(20_000);
    await h.svc.cover();
    await h.svc.cover();
    expect(h.codes.filter((c) => c.startsWith('full_'))).toEqual(['full_lt30s']);
  });

  it('reports the contact bootstrap once', async () => {
    const h = harness();
    h.advance(800);
    expect(await h.svc.bootstrap(['0xabc'])).toBe(2);
    await h.svc.bootstrap(['0xabc']);
    expect(h.codes).toEqual(['boot_lt2s']);
  });

  it('native history sync: unsupported on SDK 5.2, off unless the flag is set, used when both hold', async () => {
    expect(await harness().svc.requestHistory()).toBe('unsupported');
    let called = 0;
    const client = { sendSyncRequest: async () => { called++; } };
    expect(await harness({}, client).svc.requestHistory()).toBe('disabled');
    expect(called).toBe(0);
    const on = harness({ nativeHistoryEnabled: true }, client);
    expect(await on.svc.requestHistory()).toBe('sent');
    expect(called).toBe(1);
    expect(on.codes).toEqual(['history_sent']);
    expect(on.svc.capabilities().nativeHistorySync).toBe(true);
    expect(harness().svc.capabilities().nativeHistorySync).toBe(false);
  });

  it('every reported code is on the allowlist, and nothing else is', () => {
    for (const c of ['boot_lt2s', 'full_ge120s', 'cover_missing', 'history_unsupported']) expect(isSyncCode(c)).toBe(true);
    for (const c of ['0xabc', 'full_5321ms', '', null, 'boot']) expect(isSyncCode(c)).toBe(false);
    expect(SYNC_CODES.every((c) => /^[a-z0-9_]+$/.test(c))).toBe(true);
  });

  it('buckets and percentiles', () => {
    expect(syncBucket(0)).toBe('lt2s');
    expect(syncBucket(9_999)).toBe('lt10s');
    expect(syncBucket(119_999)).toBe('lt120s');
    expect(syncBucket(1e9)).toBe('ge120s');
    expect(syncBucket(Number.NaN)).toBe('ge120s');
    const counts = { full_lt2s: 10, full_lt10s: 70, full_lt30s: 15, full_lt120s: 4, full_ge120s: 1 };
    expect(bucketPercentile(counts, 'full', 0.5)).toBe('lt10s');
    expect(bucketPercentile(counts, 'full', 0.95)).toBe('lt30s');
    expect(bucketPercentile({}, 'full', 0.5)).toBeNull();
  });

  it('the report route only counts allowlisted codes, signed in and rate limited', () => {
    const route = fs.readFileSync('app/api/chat/sync-report/route.ts', 'utf8');
    expect(route).toContain('requireWallet(req)');
    expect(route).toContain("prefix: 'rl:sync-report'");
    expect(route).toContain("if (isSyncCode(body?.code)) await bumpCounter('sync', body.code);");
    expect(route).not.toMatch(/x-forwarded-for|x-wallet-address|x-web3-address|console\./);
  });
});
