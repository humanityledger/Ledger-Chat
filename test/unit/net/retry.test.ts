/**
 * M-055 (23 Dec 2026): one way to retry network work, with exponential waits, jitter, a cap,
 * Retry-After, cancellation, and only for errors and requests that are safe to repeat.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { backoffDelay, fetchWithRetry, isRetryableStatus, retry, retryAfterMs, sleep } from '@/lib/net/retry';

const noWait = () => Promise.resolve();

describe('backoffDelay', () => {
  it('grows exponentially up to the cap', () => {
    const none = (n: number) => backoffDelay(n, { baseMs: 100, factor: 2, maxMs: 1000, jitter: 'none' });
    expect([0, 1, 2, 3, 4, 10].map(none)).toEqual([100, 200, 400, 800, 1000, 1000]);
  });
  it('full jitter spreads from 0 to the wait; equal jitter never goes below half', () => {
    expect(backoffDelay(2, { baseMs: 100, jitter: 'full', random: () => 0 })).toBe(0);
    expect(backoffDelay(2, { baseMs: 100, jitter: 'full', random: () => 1 })).toBe(400);
    expect(backoffDelay(2, { baseMs: 100, jitter: 'equal', random: () => 0 })).toBe(200);
    expect(backoffDelay(2, { baseMs: 100, jitter: 'equal', random: () => 1 })).toBe(400);
  });
  it('a thousand clients that fail together come back spread out, not in one instant', () => {
    const waits = Array.from({ length: 1000 }, () => backoffDelay(3, { baseMs: 1000, factor: 1.5, maxMs: 15_000, jitter: 'equal' }));
    const buckets = new Set(waits.map((w) => Math.floor(w / 100)));
    expect(Math.min(...waits)).toBeGreaterThanOrEqual(1687);
    expect(Math.max(...waits)).toBeLessThanOrEqual(3375);
    expect(buckets.size).toBeGreaterThan(10);
  });
  it('odd inputs never give a negative or endless wait', () => {
    for (const n of [-1, Number.NaN, Number.POSITIVE_INFINITY, 1e9]) {
      const w = backoffDelay(n, { baseMs: 100, maxMs: 5000, jitter: 'none' });
      expect(w).toBeGreaterThanOrEqual(0);
      expect(w).toBeLessThanOrEqual(5000);
    }
  });
});

describe('Retry-After and statuses', () => {
  it('reads seconds and HTTP dates', () => {
    expect(retryAfterMs('2')).toBe(2000);
    expect(retryAfterMs('0.5')).toBe(500);
    const now = Date.parse('2026-12-23T12:00:00Z');
    expect(retryAfterMs('Wed, 23 Dec 2026 12:00:03 GMT', now)).toBe(3000);
    expect(retryAfterMs('soon')).toBeNull();
    expect(retryAfterMs(null)).toBeNull();
  });
  it('retries only what can pass by itself', () => {
    for (const s of [408, 425, 429, 500, 502, 503, 504]) expect(isRetryableStatus(s)).toBe(true);
    for (const s of [200, 400, 401, 403, 404, 409, 410, 422, 501]) expect(isRetryableStatus(s)).toBe(false);
  });
});

describe('retry', () => {
  it('tries again after a network error and returns the first success', async () => {
    let n = 0;
    const r = await retry(async () => { if (n++ < 2) throw new TypeError('Failed to fetch'); return 'ok'; }, { sleep: noWait });
    expect(r).toBe('ok');
    expect(n).toBe(3);
  });
  it('stops at the attempt limit with the last error', async () => {
    let n = 0;
    await expect(retry(async () => { n++; throw new TypeError('down'); }, { attempts: 4, sleep: noWait })).rejects.toThrow('down');
    expect(n).toBe(4);
  });
  it('never retries a non-retryable error or a cancelled one', async () => {
    let n = 0;
    await expect(retry(async () => { n++; throw new Error('bad input'); }, { sleep: noWait })).rejects.toThrow('bad input');
    expect(n).toBe(1);
    const ac = new AbortController();
    ac.abort();
    await expect(retry(async () => 'never', { signal: ac.signal })).rejects.toMatchObject({ name: 'AbortError' });
  });
  it('cancelling while waiting stops at once', async () => {
    const ac = new AbortController();
    const p = retry(async () => { throw new TypeError('down'); }, { signal: ac.signal, baseMs: 60_000, jitter: 'none', attempts: 5 });
    setTimeout(() => ac.abort(), 5);
    await expect(p).rejects.toMatchObject({ name: 'AbortError' });
  });
  it('sleep rejects at once on an already aborted signal', async () => {
    const ac = new AbortController();
    ac.abort();
    await expect(sleep(10, ac.signal)).rejects.toMatchObject({ name: 'AbortError' });
  });
});

describe('fetchWithRetry', () => {
  const res = (status: number, headers: Record<string, string> = {}) => new Response(status === 204 ? null : 'x', { status, headers });

  it('repeats a GET on 503 and on a network error, then returns the success', async () => {
    const calls: number[] = [];
    const fetchImpl = vi.fn(async () => {
      calls.push(calls.length);
      if (calls.length === 1) return res(503);
      if (calls.length === 2) throw new TypeError('Failed to fetch');
      return res(200);
    });
    const r = await fetchWithRetry('/api/x', {}, { fetchImpl: fetchImpl as unknown as typeof fetch, sleep: noWait });
    expect(r.status).toBe(200);
    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });
  it('honours Retry-After up to the cap', async () => {
    const waits: number[] = [];
    let n = 0;
    const fetchImpl = (async () => (n++ === 0 ? res(429, { 'retry-after': '120' }) : res(200))) as unknown as typeof fetch;
    await fetchWithRetry('/api/x', {}, { fetchImpl, maxMs: 5000, sleep: async (ms) => { waits.push(ms); } });
    expect(waits).toEqual([5000]);
  });
  it('never repeats a POST without an idempotency key, even on 503', async () => {
    const fetchImpl = vi.fn(async () => res(503));
    const r = await fetchWithRetry('/api/x', { method: 'POST', body: '{}' }, { fetchImpl: fetchImpl as unknown as typeof fetch, sleep: noWait });
    expect(r.status).toBe(503);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });
  it('repeats a POST that carries an Idempotency-Key', async () => {
    let n = 0;
    const fetchImpl = vi.fn(async () => (n++ === 0 ? res(502) : res(201)));
    const r = await fetchWithRetry('/api/x', { method: 'POST', headers: { 'Idempotency-Key': 'k1' } }, { fetchImpl: fetchImpl as unknown as typeof fetch, sleep: noWait });
    expect(r.status).toBe(201);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });
  it('a 4xx is returned at once; when attempts run out the last response is returned', async () => {
    const f404 = vi.fn(async () => res(404));
    expect((await fetchWithRetry('/api/x', {}, { fetchImpl: f404 as unknown as typeof fetch, sleep: noWait })).status).toBe(404);
    expect(f404).toHaveBeenCalledTimes(1);
    const f503 = vi.fn(async () => res(503));
    expect((await fetchWithRetry('/api/x', {}, { fetchImpl: f503 as unknown as typeof fetch, attempts: 3, sleep: noWait })).status).toBe(503);
    expect(f503).toHaveBeenCalledTimes(3);
  });
});

describe('the wiring', () => {
  it('the chat stream restarts with jitter (equal: never a tight loop), not on one fixed schedule for everybody', () => {
    const chat = readFileSync('components/terminal/LedgerChatV2.tsx', 'utf8');
    expect(chat).toContain("backoffDelay(streamRestarts, { baseMs: 1000, factor: 1.5, maxMs: 15_000, jitter: 'equal' })");
    expect(chat).not.toContain('Math.min(1000 * Math.pow(1.5, streamRestarts), 15000)');
  });
});
