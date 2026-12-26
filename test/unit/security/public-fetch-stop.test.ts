/** fetchPublicUrl stops at a marker however the page is cut on its way (lib/security/publicFetch.ts), against a real server. */
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';

const to = vi.hoisted(() => ({ port: 0 }));
vi.mock('node:http', async (real) => {
  const m = await real<typeof import('node:http')>();
  // The page comes from this computer; everything else is as in the real one.
  return { ...m, default: { ...m, request: (url: URL, o: object, cb: never) => m.request({ ...o, host: '127.0.0.1', port: to.port, path: url.pathname, lookup: undefined }, cb) } };
});
import { fetchPublicUrl } from '@/lib/security/publicFetch';

const HEAD = '<html><head><title>é</title></head>';
let server: Server;
beforeAll(async () => {
  server = createServer(async (req, res) => {
    const size = Number(req.url!.slice(1)), page = Buffer.from(`${HEAD}${'x'.repeat(5_000)}`);
    res.setHeader('content-type', 'text/html');
    for (let i = 0; i < Math.min(page.length, 300) && !res.destroyed; i += size) { res.write(page.subarray(i, i + size)); await new Promise((r) => setImmediate(r)); }
    res.end(page.subarray(300));
  });
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
  to.port = (server.address() as AddressInfo).port;
});
afterAll(() => { server.closeAllConnections(); server.close(); });

it.each([1, 2, 3, 4, 5, 6, 7, 8, 40])('cut every %i bytes', async (size) => {
  const r = await fetchPublicUrl(`http://example.com/${size}`, { stopAt: '</head>', timeoutMs: 5_000 });
  expect(r.body.startsWith(HEAD)).toBe(true);
  expect(r.truncated).toBe(true);
  expect(r.body.length).toBeLessThan(400);
});
