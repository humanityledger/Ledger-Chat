/** The server never waits for ever for somebody else (lib/ops/fetch-limit.ts). A real local server that does not answer. */
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { BEGIN_MS, limitedFetch, UPLOAD_MS } from '@/lib/ops/fetch-limit';

let server: Server; let at = '';
beforeAll(async () => { server = createServer((req, res) => { if (req.url === '/slow-body') { res.write('a'); setTimeout(() => res.end('b'), 80); } else if (req.url === '/ok') res.end('ok'); }); await new Promise<void>((r) => server.listen(0, '127.0.0.1', r)); at = `http://127.0.0.1:${(server.address() as AddressInfo).port}`; });
afterAll(async () => { server.closeAllConnections(); await new Promise((r) => server.close(r)); });

describe('a call to another service', () => {
  it('that is not answered ends, with a name that says why', async () => {
    const spy = vi.spyOn(globalThis, 'setTimeout').mockImplementation(((fn: () => void, ms: number) => { asked.push(ms); return realTimeout(fn, 30); }) as never); const asked: number[] = [];
    const f = limitedFetch(fetch); await expect(f(`${at}/never`)).rejects.toMatchObject({ name: 'TimeoutError' }); await expect(f(`${at}/never`, { method: 'POST', body: 'x' })).rejects.toMatchObject({ name: 'TimeoutError' });
    spy.mockRestore(); expect([asked.includes(BEGIN_MS), asked.includes(UPLOAD_MS)]).toEqual([true, true]);
  });
  it('that began to answer is not cut, and one that is answered leaves nothing behind', async () => {
    const f = limitedFetch(fetch); expect(await (await f(`${at}/slow-body`)).text()).toBe('ab'); expect(await (await f(`${at}/ok`)).text()).toBe('ok');
  });
  it('with a limit of its own keeps it', async () => { const raw = vi.fn(async () => new Response('')); const signal = AbortSignal.timeout(5); await limitedFetch(raw as unknown as typeof fetch)('http://x', { signal }); expect(raw).toHaveBeenCalledWith('http://x', { signal }); });
});
const realTimeout = globalThis.setTimeout;
