/**
 * @vitest-environment jsdom
 *
 * From the search box to the table: the two real routes, the real log over an in-memory Prisma, and what the
 * browser does with the answer. Only the network, the session and the database are stand-ins.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const db = vi.hoisted(() => {
  const names = new Map<string, { walletAddress: string; username: string; linkToken: string }>();
  let log: any[] = [];
  let turn: Promise<unknown> = Promise.resolve();
  const pick = (o: any, select: any) => Object.fromEntries(Object.keys(select).map((k) => [k, o[k]]));
  const client = {
    user: { findUnique: async () => null },
    chatUsername: { findUnique: async ({ where: w }: any) => [...names.values()].find((r) => (w.username ? r.username === w.username : w.linkToken ? r.linkToken === w.linkToken : r.walletAddress === w.walletAddress)) ?? null },
    nameLogEntry: {
      findMany: async ({ where: w, select }: any) => log.filter((r) => (w.seq ? r.seq >= w.seq.gte : r.nameIndex === w.nameIndex && r.version >= w.version.gte)).map((r) => pick(r, select)),
      create: async ({ data }: any) => { if (log.some((r) => r.seq === data.seq)) throw Object.assign(new Error('unique'), { code: 'P2002' }); log.push({ ...data }); return data; },
    },
    $executeRaw: vi.fn(async (_q: TemplateStringsArray, ..._v: unknown[]) => 1),
  };
  const prisma = { ...client, $transaction: (work: any) => { const run = turn.then(() => work(client)); turn = run.catch(() => undefined); return run; } };
  return { names, prisma, caller: '', get log() { return log; }, clear() { names.clear(); log = []; } };
});
vi.mock('@/lib/prisma', () => ({ prisma: db.prisma }));
vi.mock('@/lib/security/verifiedCaller', () => ({ getVerifiedCaller: async () => db.caller || null }));
vi.mock('@/lib/security/rateLimiter', () => ({ checkRateLimit: async () => ({ allowed: true }) }));
vi.mock('@/lib/personhood/store', () => ({ bindingForWallet: async () => null }));

const KEY = '33'.repeat(32);
const ANA = '0x' + 'a'.repeat(40);
const EVE = '0x' + 'e'.repeat(40);
const BOB = '0x' + 'b'.repeat(40);
const TOKEN = 'Q'.repeat(22);
const save = (username: string, walletAddress: string) => { for (const [k, r] of db.names) if (r.username === username || k === walletAddress) db.names.delete(k); db.names.set(walletAddress, { username, walletAddress, linkToken: TOKEN }); };

let change: (body: any) => any = (b) => b;
let asked: string[] = [];
let app: typeof import('@/lib/chat/useUsername');

/** A fresh server and a fresh page. The browser's storage stays, as it does when a page is loaded again. */
async function start(on = true) {
  vi.resetModules();
  vi.stubEnv('NAMES_LOG_KEY', on ? KEY : '');
  const { publicKeyOf } = await import('@/lib/transparency/format');
  vi.stubEnv('NEXT_PUBLIC_NAMES_LOG_KEY', on ? publicKeyOf(KEY) : '');
  const lookup = (await import('@/app/api/chat/username/lookup/route')).GET;
  const link = (await import('@/app/api/chat/username/link/route')).POST;
  const mine = (await import('@/app/api/chat/username/route')).GET;
  vi.stubGlobal('fetch', async (url: string, init: any = {}) => {
    asked.push(url);
    const req = new NextRequest(new URL(url, 'https://ledgerchat.org'), { method: init.method ?? 'GET', headers: init.headers, body: init.body });
    const res = await (url.includes('/lookup') ? lookup(req) : url.includes('/link') ? link(req) : mine(req));
    return res.ok ? new Response(JSON.stringify(change(await res.json())), { status: res.status }) : res;
  });
  app = await import('@/lib/chat/useUsername');
}

beforeEach(async () => { db.clear(); localStorage.clear(); change = (b) => b; asked = []; db.caller = BOB; save('ana', ANA); await start(); });

describe('searching for a username with the log of names on', () => {
  it('opens the account that the log has, and remembers it', async () => {
    expect(await app.lookupUsername('@Ana')).toEqual({ address: ANA, username: 'ana', name: null, moved: false });
    expect(await app.lookupUsername('ana')).toMatchObject({ address: ANA, moved: false });
    expect(asked[1]).toContain('&from=2&since=1');
    expect(db.prisma.$executeRaw.mock.calls[0]).toEqual([['SELECT pg_advisory_xact_lock(', ')'], 72707380]);
    expect(await app.lookupUsername('nadie')).toBeNull();
  });

  it('opens nothing when the address is not the logged one, or the proof is missing or belongs to another name', async () => {
    save('eve', EVE);
    await app.lookupUsername('ana');
    for (const lie of [
      (b: any) => ({ ...b, address: EVE }),
      (b: any) => ({ ...b, address: EVE, proof: { ...b.proof, current: { ...b.proof.current, address: EVE } } }),
      (b: any) => ({ ...b, proof: undefined }),
    ]) {
      change = lie;
      await expect(app.lookupUsername('ana')).rejects.toThrow('could not be checked, so nothing was opened');
    }
    change = (b) => b;
    const eve = await (await fetch('/api/chat/username/lookup?u=eve&from=2')).json();
    change = () => eve;
    await expect(app.lookupUsername('ana')).rejects.toThrow('nothing was opened');
    change = (b) => b;
    expect(await app.lookupUsername('ana')).toMatchObject({ address: ANA });
  });

  it('says that a name moved, after the page and the server start again', async () => {
    await app.lookupUsername('ana');
    save('ana', EVE);
    await start();
    expect(await app.lookupUsername('ana')).toMatchObject({ address: EVE, moved: true });
    expect(await app.lookupUsername('ana')).toMatchObject({ address: EVE, moved: false });
  });

  it('a profile link goes through the same check', async () => {
    expect(await app.openProfileLink(TOKEN)).toEqual({ address: ANA, username: 'ana', moved: false });
    change = (b) => ({ ...b, address: EVE });
    await expect(app.openProfileLink(TOKEN)).rejects.toThrow('nothing was opened');
  });

  it('the owner hears that the name pointed to somebody else for a while', async () => {
    db.caller = ANA;
    expect(await app.strangersOnMyName(ANA)).toEqual({ username: 'ana', times: 0 });
    save('ana', EVE);
    db.caller = BOB;
    await (await fetch('/api/chat/username/lookup?u=ana')).json();
    db.names.clear();
    save('ana', ANA);
    db.caller = ANA;
    expect(await app.strangersOnMyName(ANA.toUpperCase().replace('0X', '0x'))).toEqual({ username: 'ana', times: 1 });
    expect(await app.strangersOnMyName(ANA)).toEqual({ username: 'ana', times: 0 });
  });

  it('two answers that arrive the wrong way round do not make the device forget', async () => {
    await app.lookupUsername('ana');
    const place = Object.keys(localStorage).find((k) => k.startsWith('hl.names.v1.'))!;
    const { askAbout } = await import('@/lib/transparency/device');
    const early = askAbout('ana')!;
    const first = await (await fetch('/api/chat/username/lookup?u=ana&from=2&since=1')).json();
    save('luis', EVE);
    await app.lookupUsername('luis');
    await early.confirm(first);
    expect(JSON.parse(localStorage.getItem(place)!).seen.size).toBe(3);
  });

  it('works without storage: nothing remembered, everything still proved', async () => {
    const broken = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
    expect(await app.lookupUsername('ana')).toMatchObject({ address: ANA });
    broken.mockRestore();
  });
});

describe('with the log of names off', () => {
  it('answers as before: no proof, no row, nothing remembered', async () => {
    await start(false);
    expect(await (await fetch('/api/chat/username/lookup?u=ana')).json()).toEqual({ found: true, address: ANA, username: 'ana', name: null });
    expect(await app.lookupUsername('ana')).toEqual({ address: ANA, username: 'ana', name: null, moved: false });
    expect(await app.openProfileLink(TOKEN)).toEqual({ address: ANA, username: 'ana', moved: false });
    expect(await app.strangersOnMyName(ANA)).toBeNull();
    expect(db.log).toHaveLength(0);
    expect(localStorage).toHaveLength(0);
  });

  it('a key that is not a key is an error of the server, not an answer without proof', async () => {
    vi.stubEnv('NAMES_LOG_KEY', 'not a key');
    const res = await fetch('/api/chat/username/lookup?u=ana');
    expect(res.status).toBe(500);
  });
});
