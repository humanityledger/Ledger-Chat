/** One notification to one push service (lib/push/devices.ts deliver), against a real server: what counts is its status, and it is asked for a limited time. */
import { createServer, type Server, type ServerResponse } from 'node:http';
import { Agent } from 'node:https';
import { connect, type AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { deliver } from '@/lib/push/devices';

let server: Server | undefined;
/** A push service on this computer. The agent opens a plain socket to it, so the test needs no certificate. */
async function service(answer: (res: ServerResponse, body: string) => void): Promise<Agent> {
  server = createServer((req, res) => { let body = ''; req.on('data', (c) => { body += c; }); req.on('end', () => answer(res, body)); });
  await new Promise<void>((ok) => server!.listen(0, '127.0.0.1', ok));
  const { port } = server.address() as AddressInfo, agent = new Agent({ keepAlive: true });
  (agent as unknown as { createConnection: () => unknown }).createConnection = () => connect(port, '127.0.0.1');
  return agent;
}
const details = { endpoint: 'https://push.example.com/send/a', method: 'POST', headers: { TTL: 60 }, body: Buffer.from('hello') };
afterEach(async () => { server?.closeAllConnections(); await new Promise((ok) => (server ? server.close(ok) : ok(0))); server = undefined; });

describe('one notification', () => {
  it.each([201, 410, 503])('says the status of the service: %i', async (status) => {
    let got = '';
    const via = await service((res, body) => { got = body; res.writeHead(status); res.end('a few words'); });
    expect(await deliver(details, via)).toBe(status);
    expect(got).toBe('hello');
  });
  it('does not wait for an answer that does not end, nor keep it', async () => {
    let written = 0, cut = false;
    const via = await service((res) => {
      res.on('close', () => { cut = true; });
      res.writeHead(201);
      const piece = Buffer.alloc(65_536, 97), more = () => { if (cut) return; written += piece.length; if (res.write(piece)) setImmediate(more); else res.once('drain', more); };
      more();
    });
    expect(await deliver(details, via)).toBe(201);
    await expect.poll(() => cut, { timeout: 3_000 }).toBe(true);
    expect(written).toBeLessThan(32 * 1024 * 1024);
  });
  it('the time counts from the start, also for a service that keeps the line open without saying anything', async () => {
    const via = await service(() => undefined), start = Date.now();
    await expect(deliver(details, via, 200)).rejects.toMatchObject({ code: 'ETIMEDOUT' });
    expect(Date.now() - start).toBeLessThan(2_000);
  });
  it('a service that changes the subject has not answered, and nobody waits for it', async () => {
    const via = await service(() => undefined);
    server!.on('connection', (socket) => socket.once('data', () => socket.write('HTTP/1.1 101 Switching Protocols\r\nConnection: Upgrade\r\nUpgrade: x\r\n\r\n')));
    await expect(deliver(details, via, 400)).rejects.toThrow();
  }, 3_000);
  it('and for one that answers its status and then a letter now and then', async () => {
    let cut = false;
    const via = await service((res) => { res.on('close', () => { cut = true; }); res.writeHead(201); const t = setInterval(() => (cut ? clearInterval(t) : res.write('.')), 20); });
    expect(await deliver(details, via, 300)).toBe(201);
    await expect.poll(() => cut, { timeout: 3_000 }).toBe(true);
  });
});
