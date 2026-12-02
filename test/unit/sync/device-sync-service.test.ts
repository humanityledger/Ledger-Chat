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
    kv: null,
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
    expect(on.codes).toEqual(['sdk_native', 'history_sent']);
    expect(on.svc.capabilities().nativeHistorySync).toBe(true);
    expect(harness().svc.capabilities().nativeHistorySync).toBe(false);
  });

  it('startHistory: requests once per installation, pulls until an archive is processed, survives a closed tab', async () => {
    const mem = new Map<string, string>();
    const kv = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => { mem.set(k, v); } };
    const timers: Array<{ fn: () => void; ms: number }> = [];
    const schedule = (fn: () => void, ms: number) => { const t = { fn, ms }; timers.push(t); return () => { const i = timers.indexOf(t); if (i >= 0) timers.splice(i, 1); }; };
    let sent = 0; let pulls = 0;
    const client = {
      installationId: 'ab12',
      sendSyncRequest: async () => { sent++; },
      processSyncArchive: async () => { pulls++; if (pulls < 2) throw new Error('no archive'); },
    };
    const h = harness({ nativeHistoryEnabled: true, kv, schedule }, client);
    h.svc.startHistory();
    await new Promise((r) => setTimeout(r, 0));
    expect(sent).toBe(1);
    expect(timers.map((t) => t.ms)).toEqual([5_000, 15_000, 45_000, 120_000]);
    // the tab closes before any pull: a new tab does not send again, it only pulls
    const again = harness({ nativeHistoryEnabled: true, kv, schedule: () => () => {} }, client);
    again.svc.startHistory();
    await new Promise((r) => setTimeout(r, 0));
    expect(sent).toBe(1);
    // first pull: nothing yet; second: processed, marked, the rest cancelled
    await timers[0].fn();
    expect(h.codes).toContain('history_none');
    await timers[1].fn();
    expect(h.codes).toContain('history_pulled');
    expect(JSON.parse(mem.get('hl.sync.history.v1.ab12')!).pulledAt).toBeGreaterThan(0);
    expect(timers.length).toBe(0);
    // once pulled, never again
    harness({ nativeHistoryEnabled: true, kv, schedule }, client).svc.startHistory();
    await new Promise((r) => setTimeout(r, 0));
    expect(sent).toBe(1);
    expect(timers.length).toBe(0);
  });

  it('flag off or SDK 5.2: startHistory and pullHistory do nothing', async () => {
    let sent = 0;
    const timers: unknown[] = [];
    const schedule = (fn: () => void) => { timers.push(fn); return () => {}; };
    harness({ schedule }, { installationId: 'cd', sendSyncRequest: async () => { sent++; } }).svc.startHistory();
    harness({ nativeHistoryEnabled: true, schedule }, { installationId: 'cd' }).svc.startHistory();
    await new Promise((r) => setTimeout(r, 0));
    expect(sent).toBe(0);
    expect(timers.length).toBe(0);
    expect(await harness().svc.pullHistory()).toBe('disabled');
    expect(await harness({ nativeHistoryEnabled: true }).svc.pullHistory()).toBe('unsupported');
  });

  it('an open older device nudges its sync groups at most every 30 s (native flag only)', async () => {
    let nudges = 0;
    const client = { syncAllDeviceSyncGroups: async () => { nudges++; } };
    const h = harness({ nativeHistoryEnabled: true }, client);
    await h.svc.cover();
    await h.svc.cover();
    expect(nudges).toBe(1);
    h.advance(30_000);
    await h.svc.cover();
    expect(nudges).toBe(2);
    const off = harness({}, client);
    await off.svc.cover();
    expect(nudges).toBe(2);
  });

  it('every reported code is on the allowlist, and nothing else is', () => {
    for (const c of ['boot_lt2s', 'full_ge120s', 'cover_missing', 'history_unsupported']) expect(isSyncCode(c)).toBe(true);
    for (const c of ['0xabc', 'full_5321ms', '', null, 'boot']) expect(isSyncCode(c)).toBe(false);
    expect(SYNC_CODES.every((c) => /^[a-z0-9_]+$/.test(c))).toBe(true);
  });

  it('buckets and percentiles', () => {
    expect(syncBucket(0)).toBe('lt2s');
    expect(syncBucket(7_999)).toBe('lt8s');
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
