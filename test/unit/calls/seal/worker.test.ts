/** The worker that seals and opens, on streams like the browser's: who is heard, and when nobody else is any more. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openOne } from '@/lib/calls/seal/stream';
import { streamKey } from '@/lib/calls/seal/sframe';

const rnd = (n: number) => crypto.getRandomValues(new Uint8Array(n));
const tick = () => new Promise((r) => setImmediate(r));
const settle = async (done: () => boolean) => { for (const end = performance.now() + 1500; performance.now() < end && !done();) await tick(); };

/** A worker of its own for each side of a call. */
async function worker() {
  vi.resetModules(); const said: any[] = []; const self: any = { postMessage: (m: any) => said.push(m) }; vi.stubGlobal('self', self);
  await import('@/lib/calls/seal/frames.worker');
  const tell = (data: any) => self.onmessage({ data });
  const stream = (options: any) => {
    let push: any; const out: Uint8Array[] = [];
    self.onrtctransform({ transformer: { options, readable: new ReadableStream({ start: (c) => { push = c; } }), writable: new WritableStream({ write: (f: any) => { out.push(new Uint8Array(f.data)); } }) } });
    return { out, put: (d: Uint8Array) => push.enqueue({ data: Uint8Array.from(d).buffer }) };
  };
  return { tell, stream, said };
}
const voice = () => { const d = rnd(60); return d; };

describe('the worker of a sealed call', () => {
  let now = 1_000_000;
  beforeEach(() => { now = 1_000_000; vi.spyOn(Date, 'now').mockImplementation(() => now); });
  afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

  it('holds the voice while it waits, and the picture stays in line', async () => {
    const w = await worker(); const mic = w.stream({ side: 'send', kid: 0, kind: 'audio' }); const cam = w.stream({ side: 'send', kid: 1, kind: 'video' });
    mic.put(voice()); cam.put(rnd(400)); cam.put(rnd(400)); await settle(() => cam.out.length > 0); expect([mic.out.length, cam.out.length]).toEqual([0, 0]);
    w.tell({ op: 'mode', mode: 'clear' }); await settle(() => cam.out.length === 2); expect([mic.out.length, cam.out.length]).toEqual([0, 2]);
  }, 10_000);
  it('two sides hear each other, and what leaves can be opened only with the key', async () => {
    const [ka, kb] = [rnd(64), rnd(64)]; const a = await worker(); const mic = a.stream({ side: 'send', kid: 3, kind: 'audio' });
    a.tell({ op: 'keys', n: 1, send: ka, recv: kb }); a.tell({ op: 'mode', mode: 'seal' }); const said = voice(); mic.put(said); mic.put(said); await settle(() => mic.out.length === 2);
    expect(mic.out[0]).not.toEqual(mic.out[1]);
    expect(await openOne((kid) => streamKey(ka, kid, ['decrypt']), 'audio', mic.out[0])).toEqual(said);
    const b = await worker(); b.tell({ op: 'keys', n: 1, send: kb, recv: ka }); b.tell({ op: 'strict' }); const ear = b.stream({ side: 'recv', kind: 'audio' });
    ear.put(mic.out[0]); await settle(() => ear.out.length === 1); expect(ear.out[0]).toEqual(said); expect(b.said.at(-1)).toEqual({ op: 'sealed', kind: 'audio' });
    ear.put(voice()); ear.put(mic.out[1]); await settle(() => ear.out.length === 2); expect(ear.out.length, 'what is not sealed is not heard').toBe(2);
  });
  it('someone who never seals is heard for as long as nothing was agreed', async () => {
    const w = await worker(); const ear = w.stream({ side: 'recv', kind: 'audio' }); w.tell({ op: 'keys', n: 1, send: rnd(64), recv: rnd(64) });
    for (let i = 0; i < 5; i++) { now += 20_000; ear.put(voice()); } await settle(() => ear.out.length === 5); expect(ear.out.length).toBe(5);
  });
  it('once agreed, what was on its way is taken for a moment and nothing in clear after that', async () => {
    const w = await worker(); const ear = w.stream({ side: 'recv', kind: 'audio' }); w.tell({ op: 'keys', n: 1, send: rnd(64), recv: rnd(64) }); w.tell({ op: 'strict' });
    now += 3_900; ear.put(voice()); await settle(() => ear.out.length === 1); now += 200; ear.put(voice()); await settle(() => ear.out.length > 1); expect(ear.out.length).toBe(1);
  }, 10_000);
  it('it says what goes through it, and says in time that what arrives does not open; then it lets it through', async () => {
    const w = await worker(); const ear = w.stream({ side: 'recv', pc: 2, kind: 'audio' }); w.tell({ op: 'keys', n: 1, send: rnd(64), recv: rnd(64) }); w.tell({ op: 'strict' });
    ear.put(voice()); await settle(() => ear.out.length === 1); expect(w.said).toContainEqual({ op: 'flow', pc: 2, side: 'recv' });
    now += 3_100; for (let i = 0; i < 24; i++) ear.put(voice()); await settle(() => ear.out.length === 25); expect(w.said.some((m) => m.op === 'shut')).toBe(false);
    ear.put(voice()); await settle(() => w.said.some((m) => m.op === 'shut')); expect(w.said.filter((m) => m.op === 'shut')).toEqual([{ op: 'shut', kind: 'audio' }]);
    w.tell({ op: 'give' }); now += 60_000; ear.put(voice()); await settle(() => ear.out.length === 27); expect(ear.out.length, 'nobody is left without sound').toBe(27);
  }, 10_000);
  it('without its key a stream that should be sealed sends nothing', async () => {
    const w = await worker(); const mic = w.stream({ side: 'send', kid: 0, kind: 'audio' }); w.tell({ op: 'mode', mode: 'seal' }); mic.put(voice()); await settle(() => mic.out.length > 0); expect(mic.out.length).toBe(0);
  }, 10_000);
});
