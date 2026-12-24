/** What happens by itself: one server at a time, a heartbeat, and an alert when it stops. */
import { describe, expect, it, vi } from 'vitest';
import { jobsMode, jobStates, readBeat, runDue, type Job, type Store } from '@/lib/ops/jobs';
import { decide, message, type Memory } from '@/lib/ops/watch';

function redis(clock: () => number) {
  const m = new Map<string, { v: string; end: number }>();
  const live = (k: string) => { const e = m.get(k); return e && e.end > clock() ? e.v : null; };
  const store: Store = {
    get: async (k) => live(k),
    set: async (k, v, ...a) => { if (a.includes('NX') && live(k) !== null) return null; const px = a.indexOf('PX'); const ex = a.indexOf('EX'); m.set(k, { v, end: px >= 0 ? clock() + Number(a[px + 1]) : ex >= 0 ? clock() + Number(a[ex + 1]) * 1000 : Infinity }); return 'OK'; },
    del: async (k) => m.delete(k),
  };
  return { store, m };
}
const job = (run: Job['run'], over: Partial<Job> = {}): Job => ({ name: 'j', everyMs: 60_000, maxMs: 5_000, run, ...over });

describe('jobs', () => {
  it('five servers at the same time: it runs once, and again only after its period', async () => {
    let now = 1e9; const { store } = redis(() => now); const run = vi.fn(async () => { await new Promise((r) => setTimeout(r, 5)); return { done: 3, left: 0 }; });
    const all = await Promise.all(Array.from({ length: 5 }, () => runDue([job(run)], store, () => now)));
    expect([run.mock.calls.length, all.filter((r) => r.j === 'ran').length]).toEqual([1, 1]);
    now += 59_999; expect((await runDue([job(run)], store, () => now)).j).toBe('not-due');
    now += 1; expect((await runDue([job(run)], store, () => now)).j).toBe('ran');
  });
  it('one that fails leaves its mark without the text of the error, does not stop the next, and is tried again soon', async () => {
    let now = 1e9; const { store } = redis(() => now); vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const bad = job(async () => { throw new Error('secret 0x' + 'a'.repeat(40)); }, { everyMs: 3_600_000 }); const good = vi.fn(async () => ({ done: 0, left: 0 }));
    expect(await runDue([bad, job(good, { name: 'k' })], store, () => now)).toEqual({ j: 'failed', k: 'ran' });
    const beat = await readBeat(store, 'j'); expect([beat?.ok, beat?.error, beat?.lastOkAt]).toEqual([false, 'Error', null]);
    now += 299_999; expect((await runDue([bad], store, () => now)).j).toBe('not-due');
    now += 1; expect((await runDue([bad], store, () => now)).j).toBe('failed');
    vi.restoreAllMocks();
  });
  it('a server that dies in the middle does not stop it for ever', async () => {
    let now = 1e9; const { store } = redis(() => now); const run = vi.fn(async () => ({ done: 0, left: 0 }));
    await store.set('ops:job:j:lock', 'the dead one', 'PX', 10_000, 'NX');
    expect((await runDue([job(run)], store, () => now)).j).toBe('elsewhere');
    now += 10_000; expect((await runDue([job(run)], store, () => now)).j).toBe('ran');
  });
  it('one that never ends is left behind', async () => {
    const now = 1e9; const { store } = redis(() => now); vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect((await runDue([job(() => new Promise(() => {}), { maxMs: 20 })], store, () => now)).j).toBe('failed'); vi.restoreAllMocks();
  });
  it('without Redis nothing runs and nothing breaks', async () => {
    const run = vi.fn(async () => ({ done: 0, left: 0 })); const dead: Store = { get: async () => null, set: async () => { throw new Error('down'); }, del: async () => 0 };
    expect([(await runDue([job(run)], dead)).j, run.mock.calls.length]).toEqual(['no-store', 0]);
  });
  it('late: two periods and ten minutes without a good end; one that never ran, once the server has been up that long', async () => {
    let now = 1e9; const { store } = redis(() => now); const j = job(async () => ({ done: 0, left: 4 })); await runDue([j], store, () => now);
    expect(await jobStates([j], store, now + 720_000, 0)).toEqual([{ name: 'j', lastOkAt: new Date(now).toISOString(), late: false, left: 4 }]);
    expect((await jobStates([j], store, now + 720_001, 0))[0].late).toBe(true);
    expect([(await jobStates([{ name: 'new', everyMs: 60_000 }], store, now, 720_000))[0].late, (await jobStates([{ name: 'new', everyMs: 60_000 }], store, now, 720_001))[0].late]).toEqual([false, true]);
    now += 1;
  });
  it('deletes only when the operator says so', () => {
    expect([undefined, '', 'maybe', 'off', '0', 'on', '1', ' ON '].map((v) => jobsMode(v))).toEqual(['count', 'count', 'count', 'off', 'off', 'on', 'on', 'on']);
  });
});

describe('what the operator is told', () => {
  const p = (key: string) => ({ key, detail: 'x' }); const MIN = 60_000;
  const run = (steps: [number, string[]][]) => { let memory: Memory = {}; return steps.map(([at, keys]) => { const r = decide(memory, keys.map(p), at * MIN); memory = r.memory; return [r.told.map((t) => t.key), r.ended]; }); };
  it('the second time in a row, once, and when it ends', () => {
    expect(run([[0, ['redis']], [5, ['redis']], [10, ['redis']], [15, []], [20, []]])).toEqual([[[], []], [['redis'], []], [[], []], [[], ['redis']], [[], []]]);
  });
  it('one slow answer wakes nobody up', () => { expect(run([[0, ['redis']], [5, []], [10, ['redis']], [15, []]]).flat(2)).toEqual([]); });
  it('one that goes on, every six hours', () => { expect(run([[0, ['redis']], [5, ['redis']], [364, ['redis']], [365, ['redis']]]).map(([t]) => t.length)).toEqual([0, 1, 0, 1]); });
  it('ten at once are one message', () => {
    const keys = Array.from({ length: 10 }, (_, i) => `k${i}`); const a = decide({}, keys.map(p), 0); const b = decide(a.memory, keys.map(p), 5 * MIN);
    const m = message(b.told, b.ended, b.memory, 5 * MIN)!; expect([m.title, m.body.split('\n').length]).toEqual(['10 avisos de Ledger Chat', 10]);
    expect(message([], [], {}, 0)).toBeNull();
  });
});
