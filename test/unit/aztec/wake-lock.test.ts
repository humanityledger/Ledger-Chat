/**
 * E-304: one screen wake lock shared by every proving operation (lib/aztec/prover/wake-lock.ts).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { withProvingWakeLock, __resetProvingWakeLock, provingWakeLockCount } from '@/lib/aztec/prover/wake-lock';

type Listener = () => void;
let requests = 0;
let releases = 0;
let visibility: 'visible' | 'hidden' = 'visible';
let deny = false;
const listeners = new Set<Listener>();
let live: { released: boolean; release(): Promise<void> }[] = [];

const doc = {
  get visibilityState() { return visibility; },
  addEventListener: (t: string, f: Listener) => { if (t === 'visibilitychange') listeners.add(f); },
  removeEventListener: (t: string, f: Listener) => { if (t === 'visibilitychange') listeners.delete(f); },
};
const wakeLock = {
  request: async () => {
    requests++;
    if (deny) throw new Error('NotAllowedError');
    const s = { released: false, release: async () => { if (!s.released) { s.released = true; releases++; } } };
    live.push(s);
    return s;
  },
};
const setVisibility = async (v: 'visible' | 'hidden') => {
  visibility = v;
  // The browser drops screen locks when the page is hidden.
  if (v === 'hidden') for (const s of live) s.released = true;
  for (const f of [...listeners]) f();
  await new Promise((r) => setTimeout(r, 0));
};
const tick = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => {
  requests = 0; releases = 0; visibility = 'visible'; deny = false; listeners.clear(); live = [];
  __resetProvingWakeLock();
  vi.stubGlobal('navigator', { wakeLock });
  vi.stubGlobal('document', doc);
});
afterEach(() => { vi.unstubAllGlobals(); });

describe('withProvingWakeLock', () => {
  it('nested and overlapping calls make one request and release once, after the last caller', async () => {
    let finishOuter!: () => void;
    const outer = withProvingWakeLock(() => new Promise<string>((r) => { finishOuter = () => r('outer'); }));
    await tick();
    const inner = await withProvingWakeLock(async () => withProvingWakeLock(async () => 'inner'));
    expect(inner).toBe('inner');
    expect([requests, releases, provingWakeLockCount()]).toEqual([1, 0, 1]);
    finishOuter();
    expect(await outer).toBe('outer');
    expect([requests, releases, provingWakeLockCount(), listeners.size]).toEqual([1, 1, 0, 0]);
  });

  it('re-acquires when the page comes back from hidden while an operation runs', async () => {
    let finish!: () => void;
    const op = withProvingWakeLock(() => new Promise<void>((r) => { finish = r; }));
    await tick();
    expect(requests).toBe(1);
    await setVisibility('hidden');
    expect(requests).toBe(1);
    await setVisibility('visible');
    expect(requests).toBe(2);
    finish();
    await op;
    expect(listeners.size).toBe(0);
  });

  it('started while hidden: acquires on the first visibilitychange to visible', async () => {
    visibility = 'hidden';
    let finish!: () => void;
    const op = withProvingWakeLock(() => new Promise<void>((r) => { finish = r; }));
    await tick();
    expect(requests).toBe(0);
    await setVisibility('visible');
    expect(requests).toBe(1);
    finish();
    await op;
    expect(releases).toBe(1);
  });

  it('fn throws: the lock is still released and the error propagates', async () => {
    await expect(withProvingWakeLock(async () => { throw new Error('boom'); })).rejects.toThrow('boom');
    expect([requests, releases, provingWakeLockCount(), listeners.size]).toEqual([1, 1, 0, 0]);
  });

  it('denied or unsupported: fn still runs and its result is returned', async () => {
    deny = true;
    expect(await withProvingWakeLock(async () => 42)).toBe(42);
    vi.stubGlobal('navigator', {});
    expect(await withProvingWakeLock(async () => 'no-api')).toBe('no-api');
    vi.unstubAllGlobals();
    // SSR: no navigator, no document.
    expect(await withProvingWakeLock(async () => 'ssr')).toBe('ssr');
  });

  it('a request that resolves after the last caller finished is released at once', async () => {
    let resolveReq!: (s: { released: boolean; release(): Promise<void> }) => void;
    vi.stubGlobal('navigator', { wakeLock: { request: () => { requests++; return new Promise((r) => { resolveReq = r; }); } } });
    await withProvingWakeLock(async () => 'quick');
    const s = { released: false, release: async () => { s.released = true; releases++; } };
    resolveReq(s);
    await tick();
    expect([requests, releases, s.released]).toEqual([1, 1, true]);
  });
});
