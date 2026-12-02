/**
 * B4 (2 Dec 2026): the two-device latency probe (lib/sync/latency-probe.ts).
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { decodeProbe, encodeProbe, evidence, handleProbe, isProbeContent, percentile, runProbe } from '@/lib/sync/latency-probe';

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
});
