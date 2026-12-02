/**
 * B4 (2 Dec 2026): the two-device latency probe (lib/sync/latency-probe.ts).
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { decodeProbe, encodeProbe, evidence, handleProbe, isProbeContent, percentile, runProbe,
  B4_LIMITS, MANUAL_KEYS, evidenceFileName, evidenceJson, normalizeManual, scrubNotes, selfCheck } from '@/lib/sync/latency-probe';
import { LIMITS } from '../../../scripts/closure/verify-evidence.mjs';

describe('two-device latency probe', () => {
  it('measures the round trip with one clock; the other device answers only in debug mode', async () => {
    let t = 0;
    const now = () => t;
    const sleep = async (ms: number) => { t += ms; await Promise.resolve(); };
    const A = 'aaaaaaaa';
    const B = 'bbbbbbbb';
    // The sync group delivers each message to both devices; B answers after 400 ms, the pong takes 300 ms more.
    const sendFromA = async (text: string) => {
      handleProbe(text, async () => {}, { tab: A, now, debug: true }); // A sees its own ping: ignored
      const ans: string[] = [];
      handleProbe(text, async (pong) => { ans.push(pong); }, { tab: B, now, debug: true });
      await Promise.resolve();
      if (ans[0]) { const at = t + 700; const pong = ans[0]; queue.push([at, pong]); }
    };
    const queue: Array<[number, string]> = [];
    const realSleep = async (ms: number) => {
      const end = t + ms;
      for (;;) {
        queue.sort((a, b) => a[0] - b[0]);
        if (!queue.length || queue[0][0] > end) break;
        const [at, pong] = queue.shift()!;
        t = at;
        handleProbe(pong, async () => {}, { tab: A, now, debug: true });
      }
      t = end;
    };
    const stats = await runProbe({ send: sendFromA, count: 10, gapMs: 1500, timeoutMs: 5000, tab: A, now, sleep: realSleep });
    expect(stats).toMatchObject({ sent: 10, answered: 10, lost: 0 });
    expect(stats.rttMs.p50).toBe(700);
    expect(stats.oneWayMs.p95).toBe(350);
    void sleep;
  });

  it('without debug on the other device nothing answers, and unanswered pings count as lost', async () => {
    let t = 0;
    const stats = await runProbe({
      send: async (text) => { expect(handleProbe(text, async () => { throw new Error('must not answer'); }, { tab: 'bbbbbbbb', debug: false })).toBe('ignored'); },
      count: 3, gapMs: 10, timeoutMs: 100, tab: 'aaaaaaaa', now: () => t, sleep: async (ms) => { t += ms; },
    });
    expect(stats).toMatchObject({ sent: 3, answered: 0, lost: 3 });
    expect(stats.rttMs.p50).toBeNull();
  });

  it('rejects anything malformed; probes are hidden signals', () => {
    expect(isProbeContent(encodeProbe({ t: 'ping', n: 'ab', d: '0123abcd' }))).toBe(true);
    expect(encodeProbe({ t: 'ping', n: 'ab', d: '0123abcd' }).startsWith('__SIGNAL_')).toBe(true);
    for (const bad of ['__SIGNAL_PROBE__{', '__SIGNAL_PROBE__{"v":2,"t":"ping","n":"a","d":"0123abcd"}',
      '__SIGNAL_PROBE__{"v":1,"t":"ping","n":"0x12","d":"0123abcd"}', '__SIGNAL_PROBE__{"v":1,"t":"x","n":"a","d":"0123abcd"}',
      `__SIGNAL_PROBE__${'x'.repeat(300)}`, 'hello']) expect(decodeProbe(bad)).toBeNull();
  });

  it('percentiles are nearest-rank', () => {
    expect(percentile([], 0.5)).toBeNull();
    expect(percentile([5, 1, 3], 0.5)).toBe(3);
    expect(percentile(Array.from({ length: 20 }, (_, i) => i + 1), 0.95)).toBe(19);
  });

  it('evidence carries no ids or content, only the tester label, timings and stats', () => {
    const e = evidence('iPhone 15 <script>+Mac/Chrome', 'new');
    expect(e).toMatchObject({ kind: 'hl-sync-evidence', v: 1, role: 'new', pair: 'iPhone15script+MacChrome' });
    expect(JSON.stringify(e)).not.toMatch(/0x|inbox|installation/i);
  });

  it('the runtime hides probes, accepts them only from the own sync group, and the probe never calls the server', () => {
    const rt = fs.readFileSync('lib/sync/runtime.ts', 'utf8');
    const i = rt.indexOf('export function handleDeviceSyncMessage');
    const body = rt.slice(i, rt.indexOf('\n}\n', i));
    expect(body.indexOf('isProbeContent(msg.content)')).toBeLessThan(body.indexOf('isSyncContent(msg.content)'));
    expect(body).toContain('rt.channel.accepts(msg)');
    expect(fs.readFileSync('lib/sync/latency-probe.ts', 'utf8')).not.toMatch(/\bfetch\(|XMLHttpRequest|sendBeacon/);
  });

  // ---- B4 evidence capture (2 Dec 2026) -------------------------------------------------------
  const GOOD = { v2AllChats: true, v4AllDelivered: true, v4MaxS: 2.1, v5ReadS: 1.2, v6NoGhost: true, v9Recovered: true, v10Resumed: true, historyS: 75 };
  const goodProbe = { sent: 20, answered: 20, lost: 0, rttMs: { p50: 1300, p95: 2800, max: 2900 }, oneWayMs: { p50: 650, p95: 1400 } };

  it('B4 thresholds in the probe are the verifier\'s', () => {
    expect(B4_LIMITS).toEqual({
      fullMs: LIMITS.chatsNewDeviceMs, bootMs: LIMITS.contactsNewDeviceMs, oneWayP50Ms: LIMITS.messageOneWayP50Ms,
      oneWayP95Ms: LIMITS.messageOneWayP95Ms, manualMaxS: LIMITS.manualMessageMaxS, historyS: LIMITS.historyS, minPings: LIMITS.minProbePings,
    });
  });

  it('the manual block is typed: every key present, wrong types nulled and reported, unknown keys dropped', () => {
    const { manual, problems } = normalizeManual({ ...GOOD, v4MaxS: '2.1', v6NoGhost: 'yes', extra: 1, historyS: 75.04 });
    expect(Object.keys(manual)).toEqual(MANUAL_KEYS);
    expect(manual).toMatchObject({ v4MaxS: null, v6NoGhost: null, historyS: 75, notes: '' });
    expect(problems).toEqual(['v4MaxS: expected number, got "2.1"', 'v6NoGhost: expected boolean, got "yes"', 'extra: unknown field, dropped']);
    expect(normalizeManual(undefined).manual.v2AllChats).toBeNull();
    expect(normalizeManual({ v4MaxS: -1 }).problems[0]).toContain('v4MaxS');
  });

  it('notes cannot carry addresses, ids, e-mails or long numbers', () => {
    const n = scrubNotes('V4 failed for 0xAbC123def456 and inbox 3f9a1c2b4d5e6f708192a3b4 mail ana@example.com tel 600123456');
    expect(n).toBe('V4 failed for [id] and inbox [id] mail [email] tel [n]');
    expect(scrubNotes('x'.repeat(500))).toHaveLength(200);
  });

  it('json() is the exact text to save; two pairs of it pass K2–K7 in the verifier', () => {
    const g = globalThis as any;
    const keep = g.__hlSyncTimings;
    g.__hlSyncTimings = { bootMs: 2100, fullMs: 4200 };
    try {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'b4-'));
      for (const pair of ['iphone15-safari+mbp-chrome', 'pixel8-chrome+win-chrome']) {
        const raw = evidenceJson(pair, GOOD);
        expect(raw.endsWith('}\n')).toBe(true);
        // The probe itself is exercised above; here a recorded good run stands in for it.
        const text = JSON.stringify({ ...JSON.parse(raw), probe: goodProbe }, null, 2);
        fs.writeFileSync(path.join(dir, evidenceFileName(pair, new Date('2026-12-05T10:00:00Z'))), text);
      }
      expect(fs.readdirSync(dir).sort()).toEqual(['b4-2026-12-05-iphone15-safari+mbp-chrome.json', 'b4-2026-12-05-pixel8-chrome+win-chrome.json']);
      const r = spawnSync(process.execPath, ['scripts/closure/verify-evidence.mjs', '--dir', dir, '--json'], { encoding: 'utf8' });
      const st = Object.fromEntries(JSON.parse(r.stdout).criteria.map((c: any) => [c.id, c.status]));
      for (const k of ['K2', 'K3', 'K4', 'K5', 'K6', 'K7']) expect(st[k], k).toBe('PASS');
    } finally { g.__hlSyncTimings = keep; }
  });

  it('the local self-check agrees with the verifier and says what is missing', () => {
    const ok = selfCheck({ timings: { bootMs: 2100, fullMs: 4200 }, probe: goodProbe, manual: normalizeManual(GOOD).manual });
    expect(Object.values(ok).map((c) => c.status)).toEqual(['PASS', 'PASS', 'PASS', 'PASS', 'PASS', 'PASS']);
    const slow = selfCheck({ timings: { bootMs: 2100, fullMs: 8000 }, probe: { ...goodProbe, answered: 19, lost: 1 }, manual: normalizeManual({ ...GOOD, v4MaxS: 3 }).manual });
    expect(slow.K2).toMatchObject({ status: 'FAIL', why: 'fullMs 8000 ≥ 8000' });
    expect(slow.K4.why).toContain('unanswered');
    const empty = selfCheck({ timings: {}, probe: null, manual: normalizeManual({}).manual });
    expect(Object.values(empty).every((c) => c.status === 'MISSING')).toBe(true);
    expect(empty.K4.why).toContain('hlSyncProbe.run(20)');
  });

  it('the console helpers exist only in debug mode and the runbook names them', () => {
    const src = fs.readFileSync('lib/sync/latency-probe.ts', 'utf8');
    expect(src).toMatch(/export function installProbeConsole[\s\S]*?if \(!debugEnabled\(\) \|\| typeof window === 'undefined'\) return;/);
    const doc = fs.readFileSync('docs/sync/TWO_DEVICE_VALIDATION.md', 'utf8');
    for (const f of ['hlSyncProbe.status()', 'hlSyncProbe.json(', '[hl-sync] B4 fullMs=', '[hl-sync] B4 probe']) expect(doc, f).toContain(f);
    for (const k of MANUAL_KEYS) expect(doc, k).toContain(k);
  });
});
