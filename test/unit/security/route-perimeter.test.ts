/**
 * Every API route, called with no session (22 Dec 2026, prompt v8 phase D).
 *
 * The real handlers run without the middleware, so this is what each one does by itself. The caller claims
 * to be somebody through the headers and the body, as an attacker would. A route may answer with data only
 * if it is in PUBLIC, and may write only if it is in WRITES, each with its reason. A new route that forgets
 * to ask who is calling fails here the day it is added.
 */
import { beforeAll, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { NextRequest } from 'next/server';
import { isRetiredApiRoute } from '@/lib/security/retiredRoutes';

const seen = vi.hoisted(() => ({ calls: [] as string[] }));
vi.mock('@/lib/prisma', () => {
  const model = (m: string) => new Proxy({}, { get: (_t, op: string) => async () => { seen.calls.push(`${m}.${op}`); return /Many$|groupBy/.test(op) ? [] : op === 'count' ? 0 : null; } });
  const db: any = new Proxy({}, { get: (_t, m: string) => (m === 'then' ? undefined : m === '$transaction' ? async (x: any) => (typeof x === 'function' ? x(db) : Promise.all(x)) : m.startsWith('$') ? async () => { seen.calls.push(m); return []; } : model(m)) });
  return { prisma: db, prismaRead: db, db, default: db };
});
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => undefined, getAll: () => [], has: () => false, set: () => {}, delete: () => {} }), headers: async () => new Headers() }));

/** Answers without a session, and why that is right. */
const PUBLIC: Record<string, string> = {
  'GET /api/auth/device-key/poll': 'state of a one-time code, nothing about a person',
  'POST /api/auth/logout': 'clears the caller’s own cookies',
  'POST /api/siwe/logout': 'clears the caller’s own cookies',
  'GET /api/auth/nonce': 'one-time number to sign in with',
  'GET /api/siwe/nonce': 'one-time number to sign in with',
  'GET /api/auth/session': 'says there is no session',
  'GET /api/auth/session-heal': 'says there is no session',
  'POST /api/auth/session-heal': 'says there is no session',
  'GET /api/aztec/account': 'state of the public Aztec node',
  'GET /api/aztec/identity-status': 'a public count',
  'GET /api/aztec/value-mode': 'whether payments are open',
  'POST /api/bridge/generate': 'an empty pairing code',
  'GET /api/chat/onion/register': 'public list of relays',
  'GET /api/chat/onion/relay': 'public state of the relay',
  'GET /api/communities': 'public communities, for Discover',
  'GET /api/g8/humangate/challenge': 'the human check before signing in',
  'GET /api/health': 'health',
  'GET /api/ping': 'health',
  'GET /api/ledger-stream': 'public chain activity',
  'GET /api/market/ticker': 'public prices',
  'GET /api/metrics/users': 'a public count',
  'GET /api/notifications/inbox': 'an empty list without a session',
  'GET /api/operator/me': 'says "no"',
  'GET /api/portal/artifact': 'a public contract file',
  'GET /api/protocol/metrics': 'public chain figures',
  'GET /api/security/integrity': 'public hashes',
  'GET /api/stats/live': 'public counts',
  'POST /api/stats/visit': 'counts a visit, no person',
  'GET /api/status/alpha': 'public status',
  'GET /api/status/summary': 'public status',
  'GET /api/webhooks/moonpay': 'says the webhook exists',
  'GET /api/zk/sequencer': 'public chain figures',
};
/** 204 for a caller without a session: the report is dropped, nothing is stored. */
const QUIET = new Set(['POST /api/chat/delivery-report', 'POST /api/chat/devices/announce', 'POST /api/chat/sync-report', 'POST /api/wallet/payment-report']);
const WRITES: Record<string, string> = { 'GET /api/auth/nonce': 'stores the one-time number', 'POST /api/stats/visit': 'one counter per country and day' };
const WRITE = /\.(create|createMany|update|updateMany|upsert|delete|deleteMany)$|^\$execute/;

const files = (d: string): string[] => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(path.join(d, e.name)) : e.name === 'route.ts' ? [path.join(d, e.name)] : []));
const urlOf = (f: string) => `/${path.dirname(f).replace(/^app\//, '')}`;
const ROUTES = files('app/api');
const VICTIM = `0x${'1'.repeat(40)}`;
const out: { key: string; status: unknown; calls: string[] }[] = [];

beforeAll(async () => {
  for (const m of ['log', 'warn', 'error', 'info'] as const) vi.spyOn(console, m).mockImplementation(() => {});
  vi.stubGlobal('fetch', async () => { throw new TypeError('no network in this test'); });
  for (const f of ROUTES) {
    const mod = await import(/* @vite-ignore */ path.resolve(f));
    const params = Object.fromEntries([...f.matchAll(/\[(\.\.\.)?(\w+)\]/g)].map((m) => [m[2], m[1] ? ['x1'] : 'x1']));
    const url = urlOf(f).replace(/\[(\.\.\.)?\w+\]/g, 'x1');
    for (const method of ['GET', 'POST', 'PUT', 'PATCH', 'DELETE']) {
      if (typeof mod[method] !== 'function') continue;
      seen.calls = [];
      const claims = { walletAddress: VICTIM, address: VICTIM, wallet: VICTIM, userId: VICTIM, id: 'x1', content: 'x' };
      const bodyless = method === 'GET' || method === 'DELETE';
      const req = new NextRequest(`http://localhost${url}?${new URLSearchParams({ walletAddress: VICTIM, address: VICTIM, id: 'x1' })}`, {
        method, headers: { 'content-type': 'application/json', 'x-wallet-address': VICTIM, 'x-web3-address': VICTIM, 'x-verified-session-address': '' }, ...(bodyless ? {} : { body: JSON.stringify(claims) }),
      });
      let status: unknown;
      try {
        const r: any = await Promise.race([mod[method](req, { params: Promise.resolve(params) }), new Promise((ok) => { setTimeout(() => ok({ status: 'no answer' }), 5_000); })]);
        status = r?.status;
        await r?.body?.cancel?.().catch(() => {});
      } catch { status = 'threw'; }
      out.push({ key: `${method} ${urlOf(f)}`, status, calls: [...new Set(seen.calls)] });
    }
  }
}, 240_000);

describe('no session, no data', () => {
  it('runs every route there is', () => { expect(out.length).toBeGreaterThan(ROUTES.length); });

  it('only the public ones answer, and the list has no leftovers', () => {
    const answered = out.filter((o) => typeof o.status === 'number' && o.status >= 200 && o.status < 300).map((o) => o.key);
    expect(answered.filter((k) => !(k in PUBLIC) && !QUIET.has(k))).toEqual([]);
    const all = new Set(out.map((o) => o.key));
    expect([...Object.keys(PUBLIC), ...QUIET].filter((k) => !all.has(k))).toEqual([]);
  });

  it('nothing is written for a caller nobody knows, except what is listed', () => {
    expect(out.filter((o) => o.calls.some((c) => WRITE.test(c)) && !(o.key in WRITES)).map((o) => `${o.key} ${o.calls.join(',')}`)).toEqual([]);
  });

  it('no handler is kept behind a route the middleware already retired', () => {
    expect(ROUTES.filter((f) => isRetiredApiRoute(urlOf(f).replace(/\[(\.\.\.)?\w+\]/g, 'x1')))).toEqual([]);
  });
});
