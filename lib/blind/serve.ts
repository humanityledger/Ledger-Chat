/**
 * One of the two servers, on a network (`npm run blind:server`). The two must be run by organisations that do not share what
 * they see: with both in the same hands, whoever holds them reads who talks to whom, and there is no privacy at all.
 *
 * It writes nothing to disk and logs no request.
 */
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { timingSafeEqual } from 'node:crypto';
import { Hall, HallError } from './hall';
import { BOXES_PER_PERSON, ROUND_MS, checkBits } from './params';
import { WRITE_SIZE, hallSize, packAnswer, packHall, readSize, unpackHall, unpackRead, unpackWrite, type Clock } from './wire';

export const PLACES = (bits: number) => 2 ** bits / BOXES_PER_PERSON;

export interface ServeOptions {
  role: 'lead' | 'second';
  bits: number;
  /** Shared by the two servers: only the lead can hand a hall to the second. 32 characters or more. */
  syncKey: string;
  /** The lead only: where the second is. */
  secondUrl?: string;
  roundMs?: number;
  /** Origins of the pages that may ask, or `*`. */
  origins?: string[];
  /** Newcomers admitted per minute, everyone together: a laboratory's brake, not a proof of anything. */
  joinsPerMinute?: number;
}

const STATUS: Record<HallError['code'], number> = { full: 503, not_yours: 403, late: 409, bad_size: 400, no_round: 404, differs: 409 };

async function body(req: IncomingMessage, size: number): Promise<Uint8Array> {
  if (Number(req.headers['content-length']) !== size) throw new HallError('bad_size');
  const parts: Buffer[] = [];
  let n = 0;
  for await (const p of req) { n += (p as Buffer).length; if (n > size) throw new HallError('bad_size'); parts.push(p as Buffer); }
  if (n !== size) throw new HallError('bad_size');
  return new Uint8Array(Buffer.concat(parts));
}

export function serve(o: ServeOptions): { server: Server; hall: Hall; stop: () => void } {
  checkBits(o.bits);
  if (o.syncKey.length < 32) throw new Error('the sync key needs 32 characters or more');
  const roundMs = o.roundMs ?? ROUND_MS;
  const hall = new Hall(o.bits);
  const key = Buffer.from(`Bearer ${o.syncKey}`);
  const roundNow = () => Math.floor(Date.now() / roundMs);
  let joins = 0, reads = 0, readsOf = 0;
  const brake = setInterval(() => { joins = 0; }, 60_000);
  let timer: ReturnType<typeof setTimeout> | undefined;

  const turn = () => {
    const closed = hall.close();
    const round = roundNow();
    hall.begin(round);
    if (closed && o.secondUrl) {
      void fetch(`${o.secondUrl.replace(/\/+$/, '')}/v1/hall`, { method: 'POST', body: packHall(closed) as unknown as BodyInit, headers: { authorization: `Bearer ${o.syncKey}`, 'content-type': 'application/octet-stream' } }).catch(() => undefined);
    }
    timer = setTimeout(turn, (round + 1) * roundMs - Date.now() + 5);
  };
  if (o.role === 'lead') turn();

  const server = createServer((req: IncomingMessage, res: ServerResponse) => {
    void (async () => {
      const origin = String(req.headers.origin ?? '');
      const allowed = o.origins?.includes('*') ? '*' : o.origins?.includes(origin) ? origin : '';
      if (allowed) { res.setHeader('access-control-allow-origin', allowed); res.setHeader('vary', 'origin'); res.setHeader('access-control-allow-headers', 'content-type'); res.setHeader('access-control-max-age', '86400'); }
      res.setHeader('cache-control', 'no-store');
      if (req.method === 'OPTIONS') { res.writeHead(204).end(); return; }
      const send = (b: Uint8Array) => { res.writeHead(200, { 'content-type': 'application/octet-stream', 'content-length': b.length }).end(b); };
      const path = `${req.method} ${(req.url ?? '').split('?')[0]}`;
      if (path === 'GET /v1/clock') {
        const clock: Clock = { bits: o.bits, roundMs, round: roundNow(), into: Date.now() % roundMs, role: o.role };
        res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(clock));
      } else if (path === 'POST /v1/read') {
        // Four times what a full hall needs in a round. Reading needs no word, or it would say who reads.
        if (readsOf !== roundNow()) { readsOf = roundNow(); reads = 0; }
        if (++reads > 4 * PLACES(o.bits)) { res.writeHead(429).end(); return; }
        const { round, keys } = unpackRead(o.bits, await body(req, readSize(o.bits)));
        const { digest, answers } = hall.read(round, keys);
        send(packAnswer(digest, answers));
      } else if (path === 'POST /v1/join' && o.role === 'lead') {
        const hash = await body(req, 32);
        if (++joins > (o.joinsPerMinute ?? 60)) { res.writeHead(429).end(); return; }
        const first = new Uint8Array(4);
        new DataView(first.buffer).setUint32(0, hall.join(hash)[0]);
        send(first);
      } else if (path === 'POST /v1/write' && o.role === 'lead') {
        const w = unpackWrite(await body(req, WRITE_SIZE));
        hall.write(w.round, w.first, w.word, w.envelopes);
        send(new Uint8Array(0));
      } else if (path === 'POST /v1/hall' && o.role === 'second') {
        const given = Buffer.from(String(req.headers.authorization ?? ''));
        if (given.length !== key.length || !timingSafeEqual(given, key)) { res.writeHead(401).end(); return; }
        hall.accept(unpackHall(await body(req, hallSize(o.bits))));
        send(new Uint8Array(0));
      } else res.writeHead(404).end();
    })().catch((e: unknown) => {
      if (res.headersSent) { res.destroy(); return; }
      res.writeHead(e instanceof HallError ? STATUS[e.code] : 500).end();
    });
  });
  server.requestTimeout = 10_000;
  server.maxHeadersCount = 40;
  return { server, hall, stop: () => { clearInterval(brake); clearTimeout(timer); server.close(); server.closeAllConnections(); } };
}
