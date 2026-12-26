/** A start that fails leaves no worker holding the message files (lib/xmtp/start-client.ts). With the real SDK: scripts/xmtp/refused-start.mjs. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { startClient } from '@/lib/xmtp/start-client';

class FakeWorker { terminate = vi.fn(); constructor(readonly url: string, readonly options?: object) { made.push(this); } }
let made: FakeWorker[] = [];
/** The SDK's shape: its worker is made before the first wait, and the client is handed over only at the end. */
const sdk = (end: () => Promise<void>) => async () => { const worker = new Worker('client.js', { type: 'module' }); await end(); return { worker }; };

beforeEach(() => { made = []; vi.stubGlobal('Worker', FakeWorker); });
afterEach(() => vi.unstubAllGlobals());

describe('starting the message engine', () => {
  it('declined: its worker is closed before the error arrives', async () => {
    const wrong = new Error('User rejected the request.');
    await expect(startClient(sdk(async () => { throw wrong; })).done).rejects.toBe(wrong);
    expect(made).toHaveLength(1);
    expect(made[0].terminate).toHaveBeenCalledTimes(1);
  });
  it('started: its worker goes on, made as the SDK asked', async () => {
    const { worker } = await startClient(sdk(async () => {})).done;
    expect(worker).toBeInstanceOf(FakeWorker);
    expect([made[0].url, made[0].options]).toEqual(['client.js', { type: 'module' }]);
    expect(made[0].terminate).not.toHaveBeenCalled();
  });
  it('a worker of something else, made while the person decides, is not touched', async () => {
    let decline = () => {};
    const p = startClient(sdk(() => new Promise((_, no) => { decline = () => no(new Error('no')); }))).done;
    expect(globalThis.Worker).toBe(FakeWorker); // given back at once
    const other = new Worker('sounds.js') as unknown as FakeWorker;
    decline();
    await expect(p).rejects.toThrow('no');
    expect(made[0].terminate).toHaveBeenCalledTimes(1);
    expect(other.terminate).not.toHaveBeenCalled();
  });
  it('an SDK that throws at once does not leave our Worker behind; without workers nothing changes', async () => {
    await expect(startClient(() => { throw new Error('at once'); }).done).rejects.toThrow('at once');
    expect(globalThis.Worker).toBe(FakeWorker);
    vi.stubGlobal('Worker', undefined);
    await expect(startClient(async () => 'ok').done).resolves.toBe('ok');
  });
  it('stopped from outside: it ends at once with that error, although the SDK never answers', async () => {
    const start = startClient(sdk(() => new Promise(() => {})));
    start.stop(new Error('signed out'));
    await expect(start.done).rejects.toThrow('signed out');
    expect(made[0].terminate).toHaveBeenCalledTimes(1);
    // Too late: it had already started, and it is not touched.
    const ready = startClient(sdk(async () => {}));
    const { worker } = await ready.done;
    ready.stop(new Error('late'));
    expect((worker as unknown as FakeWorker).terminate).not.toHaveBeenCalled();
  });
  it('the app starts its client this way', () => {
    expect(readFileSync('lib/xmtp/client.ts', 'utf8')).toMatch(/startClient\(\(\) => LabsClient\.create\(/);
  });
});
