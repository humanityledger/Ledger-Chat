import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import path from 'path';
import { askFailureOf, joinStatus, JOIN_HINT_MS, type JoinInput } from '@/lib/communities/join-status';
import { __resetDeviceSetupForTests, getDeviceSetup, onDeviceSetup, READY_VISIBLE_MS, setDeviceSetup } from '@/lib/sync/device-setup';
import { BACK_ONLINE_MS, stripLine } from '@/components/chat/SyncStatusStrip';
import { SYNC_CODES } from '@/lib/sync/telemetry-codes';
import { createDeviceSyncService } from '@/lib/sync/device-sync-service';

const root = path.resolve(__dirname, '../../..');
const read = (p: string) => readFileSync(path.join(root, p), 'utf8');
const T0 = 1_000_000;
const base: JoinInput = { online: true, xmtpReady: true, waitingSince: T0, askedAt: null, askFailure: null, checkedAt: T0, now: T0 + 1_000 };

describe('community join status: every state says what this device knows (2 Dec 2026)', () => {
  it('walks asking → waiting → blocked (R2) as the facts change', () => {
    expect(joinStatus(base).phase).toBe('asking');
    expect(joinStatus({ ...base, askedAt: T0 + 500 }).phase).toBe('waiting');
    const blocked = joinStatus({ ...base, askedAt: T0 + 500, now: T0 + JOIN_HINT_MS });
    expect(blocked.phase).toBe('blocked');
    expect(blocked.waitedS).toBe(45);
    expect(blocked.text).toMatch(/Only a device already in the channel can add this one/);
    expect(blocked.queued).toMatch(/one of your devices or a member to open Ledger Chat/);
  });
  it('offline wins over everything; starting before the client is ready', () => {
    expect(joinStatus({ ...base, online: false, now: T0 + 10 * 60_000 }).phase).toBe('offline');
    expect(joinStatus({ ...base, xmtpReady: false }).phase).toBe('starting');
  });
  it('a request the server did not take is said, with the reason, and retried', () => {
    expect(askFailureOf(200)).toBeNull();
    expect(askFailureOf(429)).toBe('rate');
    expect(askFailureOf(403)).toBe('forbidden');
    expect(askFailureOf(503)).toBe('server');
    expect(askFailureOf(null)).toBe('network');
    const r = joinStatus({ ...base, askFailure: 'rate' });
    expect(r.phase).toBe('retrying');
    expect(r.text).toMatch(/Too many requests/);
    expect(joinStatus({ ...base, askFailure: 'forbidden' }).text).toMatch(/Join it again from the invite link/);
    // After 45 s the R2 explanation still comes first, and the hint says the request is retried.
    expect(joinStatus({ ...base, askFailure: 'server', now: T0 + JOIN_HINT_MS }).hint).toMatch(/asked again/);
  });
  it('never shows an eternal state: every phase has a reason and a next step, translated', () => {
    const inputs: JoinInput[] = [
      { ...base, online: false }, { ...base, xmtpReady: false }, base, { ...base, askedAt: T0 },
      { ...base, askFailure: 'rate' }, { ...base, askFailure: 'forbidden' }, { ...base, askFailure: 'network' },
      { ...base, now: T0 + JOIN_HINT_MS }, { ...base, now: T0 + JOIN_HINT_MS, askFailure: 'server' },
    ];
    const texts = new Set<string>();
    for (const i of inputs) { const s = joinStatus(i); texts.add(s.text); texts.add(s.hint); texts.add(s.queued); expect(s.hint.length).toBeGreaterThan(10); }
    for (const lang of ['es', 'de', 'ru', 'zh']) {
      const d = JSON.parse(read(`lib/i18n/messages/${lang}.json`));
      for (const t of texts) expect(d[t], `${lang}: ${t}`).toBeTruthy();
    }
  });
});

describe('chat list strip: offline, back online, a new device', () => {
  it('priority and timing follow the real signals', () => {
    __resetDeviceSetupForTests();
    const setup = getDeviceSetup();
    expect(stripLine({ online: true, backAt: null, setup, now: T0 })).toBeNull();
    expect(stripLine({ online: false, backAt: null, setup: { ...setup, phase: 'opening' }, now: T0 })?.kind).toBe('offline');
    expect(stripLine({ online: true, backAt: T0, setup, now: T0 + 1_000 })?.kind).toBe('back');
    expect(stripLine({ online: true, backAt: T0, setup, now: T0 + BACK_ONLINE_MS })).toBeNull();
    const opening = stripLine({ online: true, backAt: null, setup: { ...setup, phase: 'opening', total: 12 }, now: T0 });
    expect(opening?.kind).toBe('opening');
    expect(opening?.vars).toEqual({ total: 12 });
    const ready = { ...setup, phase: 'ready' as const, at: T0 };
    expect(stripLine({ online: true, backAt: null, setup: ready, now: T0 + 1_000 })?.text).toMatch(/earlier ones stay on your other devices/);
    expect(stripLine({ online: true, backAt: null, setup: { ...ready, history: true }, now: T0 + 1_000 })?.text).toMatch(/Earlier messages arrive/);
    expect(stripLine({ online: true, backAt: null, setup: ready, now: T0 + READY_VISIBLE_MS })).toBeNull();
    expect(stripLine({ online: true, backAt: null, setup: { ...setup, phase: 'partial' }, now: T0 + 10 * 60_000 })?.kind).toBe('partial');
  });
  it('the setup store notifies and is set by the coverage hook, never left on "opening"', () => {
    __resetDeviceSetupForTests();
    const seen: string[] = [];
    const off = onDeviceSetup((s) => seen.push(s.phase));
    setDeviceSetup({ phase: 'opening', total: 3 });
    setDeviceSetup({ phase: 'ready', opened: 3 });
    off();
    setDeviceSetup({ phase: 'none' });
    expect(seen).toEqual(['opening', 'ready']);
    const h = read('hooks/useOwnDevicesCoverage.ts');
    expect(h).toMatch(/finally \{[\s\S]*setDeviceSetup\(r \? \{ phase: r\.failed \? 'partial' : 'ready'/);
    expect(read('components/terminal/LedgerChatV2.tsx')).toMatch(/<SyncStatusStrip \/>/);
  });
  it('every strip line is translated', () => {
    const src = read('components/chat/SyncStatusStrip.tsx');
    const texts = [...src.matchAll(/(?:text: |\? |: )'([A-Z][^']{20,})'/g)].map((m) => m[1]);
    expect(texts.length).toBeGreaterThanOrEqual(6);
    for (const lang of ['es', 'de', 'ru', 'zh']) {
      const d = JSON.parse(read(`lib/i18n/messages/${lang}.json`));
      for (const t of texts) expect(d[t], `${lang}: ${t}`).toBeTruthy();
    }
  });
});

describe('join path: faster where it was still waiting', () => {
  it('a new device is announced before it opens its chats, not after', () => {
    const h = read('hooks/useOwnDevicesCoverage.ts');
    expect(h.indexOf('void announceThisDevice(client, kv, fetch);')).toBeLessThan(h.indexOf('await boot();'));
    expect(h).toMatch(/reportSyncCode\('devices_heard'\)/);
  });
  it('a welcome heard during a run is not dropped', () => {
    const w = read('hooks/useCommunityWelcomer.ts');
    expect(w).toMatch(/if \(busy\) \{ again = true; return; \}/);
    expect(w).toMatch(/if \(again && !stopped\) \{ again = false; lastRun = 0; void tick\(\); \}/);
  });
  it('a device that never held the channel asks before the slow syncs; reconnect and tab return look again', () => {
    const r = read('components/communities/CommunityReader.tsx');
    expect(r.indexOf("if (!seenHere && !(await Promise.resolve(xmtpClient.conversations?.getConversationById?.(mlsGroup)).catch(() => null))) signalWaiting();"))
      .toBeLessThan(r.indexOf('const inGroup = await resolveGroupForClient(xmtpClient, mlsGroup).catch(() => null);'));
    expect(r).toMatch(/window\.addEventListener\('online', on\);/);
    expect(r).toMatch(/document\.addEventListener\('visibilitychange', vis\);/);
    expect(r).toMatch(/const access = joinStatus\(\{ online, xmtpReady: !!xmtpClient/);
    expect(r).toMatch(/ : tr\(access\.queued\)\}/);
    expect(r).toMatch(/reportSyncCode\('join_ask_failed'\)/);
  });
  it('history is promised only where it runs', () => {
    const svc = createDeviceSyncService({ inboxId: 'x' }, { nativeHistoryEnabled: true, kv: null, report: () => {} });
    expect(svc.historyActive()).toBe(false); // SDK 5.2: no sendSyncRequest
    const svc2 = createDeviceSyncService({ inboxId: 'x', sendSyncRequest: () => Promise.resolve() }, { nativeHistoryEnabled: true, kv: null, report: () => {} });
    expect(svc2.historyActive()).toBe(true);
    for (const c of ['devices_heard', 'join_ask_failed']) expect(SYNC_CODES).toContain(c);
  });
});
