/**
 * Linking an agent by code: the real route handlers and rules, and the agent's own client
 * (packages/ledgerchat-agent/src/link.js) on the other side. Only sessions, rate limits, Postgres and
 * Redis are replaced by memory.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { NextRequest } from 'next/server';
import { privateKeyToAccount, generatePrivateKey } from 'viem/accounts';
import { memoryAgentStore } from '@/lib/agents/store';
import { answerPairing, CODE_ALPHABET, lookupPairing, normalizeCode, PAIR_TTL_SEC, pairStatement, pollPairing, sealFor, startPairing, type PairKv } from '@/lib/agents/pairing';
import { linkAgent, listAgents } from '@/lib/agents/service';
import { readDictionary } from '@/lib/i18n/fragments';
// @ts-expect-error plain ESM package without types
import * as agent from '../../../packages/ledgerchat-agent/src/link.js';

const h = vi.hoisted(() => ({ caller: null as string | null, store: null as any, limited: null as string | null, kv: new Map<string, string>() }));
vi.mock('@/lib/security/requireWallet', () => ({
  requireWallet: async () => (h.caller ? { walletAddress: h.caller } : { errorResponse: new Response('{"error":"UNAUTHORIZED"}', { status: 401 }) }),
}));
vi.mock('@/lib/security/rateLimiter', () => ({ checkRateLimit: async (_k: string, o: { prefix: string }) => ({ allowed: !h.limited || !o.prefix.startsWith(h.limited), remaining: 1, resetAt: Date.now() / 1000 + 60 }), getClientIP: () => '203.0.113.7' }));
vi.mock('@/lib/agents/store', async (o) => ({ ...(await o<object>()), prismaAgentStore: async () => h.store }));
vi.mock('@/lib/security/qrLogin', async (o) => ({
  ...(await o<object>()),
  setOnce: async (k: string, v: string) => (h.kv.has(k) ? false : (h.kv.set(k, v), true)),
  setFor: async (k: string, v: string) => void h.kv.set(k, v),
  readKey: async (k: string) => h.kv.get(k) ?? null,
  takeOnce: async (k: string) => { const v = h.kv.get(k) ?? null; h.kv.delete(k); return v; },
}));

const OWNER = '0x' + 'ab'.repeat(20);
const OTHER = '0x' + 'ef'.repeat(20);
const PEPPER = 'p'.repeat(40);

/** A Redis-like store with a clock, so expiry is tested for real. */
function memKv() {
  const m = new Map<string, { v: string; until: number }>();
  const kv = { t: 1_000_000 } as PairKv & { t: number; dump(): string };
  const get = (k: string) => { const e = m.get(k); if (!e) return null; if (e.until <= kv.t) { m.delete(k); return null; } return e.v; };
  kv.setOnce = async (k, v, s) => { if (get(k)) return false; m.set(k, { v, until: kv.t + s * 1000 }); return true; };
  kv.setFor = async (k, v, s) => { m.set(k, { v, until: kv.t + s * 1000 }); };
  kv.read = async (k) => get(k);
  kv.take = async (k) => { const v = get(k); m.delete(k); return v; };
  kv.dump = () => JSON.stringify([...m]);
  return kv;
}

const { createECDH } = await import('node:crypto');
async function request(over: Record<string, unknown> = {}) {
  const account = privateKeyToAccount(generatePrivateKey());
  const ecdh = createECDH('prime256v1');
  const pub = ecdh.generateKeys().toString('base64url');
  const p = { address: account.address.toLowerCase(), name: 'Claude Code', computer: 'PC de casa', pub };
  const sig = await account.signMessage({ message: pairStatement(p) });
  return { body: { ...p, sig, ...over }, ecdh, address: p.address };
}
let kv: ReturnType<typeof memKv>;
let store: ReturnType<typeof memoryAgentStore>;
beforeEach(() => {
  kv = memKv(); store = memoryAgentStore();
  h.caller = OWNER; h.store = store; h.limited = null; h.kv.clear();
  process.env.AGENT_KEY_PEPPER = PEPPER;
});

describe('the whole path, with the agent\'s own client', () => {
  const routes = async (path: string, init: RequestInit) => {
    const name = path.split('/').pop()!;
    const mod = { start: () => import('@/app/api/agents/pair/start/route'), poll: () => import('@/app/api/agents/pair/poll/route'), lookup: () => import('@/app/api/agents/pair/lookup/route'), approve: () => import('@/app/api/agents/pair/approve/route') }[name]!;
    return (await mod()).POST(new NextRequest(new URL(path, 'https://ledgerchat.org'), init as never));
  };
  const phone = async (path: string, body: object) => { const r = await routes(`/api/agents/pair/${path}`, { method: 'POST', body: JSON.stringify(body) }); return { status: r.status, body: await r.json() }; };

  it('code on the computer, approve on the phone, key saved on the computer; nothing readable in between', async () => {
    const home = mkdtempSync(join(tmpdir(), 'pair-'));
    let code = '', polls = 0;
    const p = agent.runLink({
      home, keyFile: join(home, 'agent.key'), appUrl: 'https://ledgerchat.org', agentName: 'Claude Code', computer: 'PC de casa',
      print: (s: string) => { code ||= s.match(/\b([0-9A-Z]{4}-[0-9A-Z]{4})\b/)?.[1] ?? ''; },
      fetchImpl: (u: string, i: RequestInit) => routes(new URL(u).pathname, { method: i.method, headers: i.headers, body: i.body }),
      ask: async (q: string) => { expect(q).toContain(OWNER); return 'y'; },
      sleep: async () => {
        if (++polls !== 2) return;
        const seen = await phone('lookup', { code: code.toLowerCase() });
        expect(seen.body).toMatchObject({ name: 'Claude Code', computer: 'PC de casa', relink: false });
        const ok = await phone('approve', { code, approve: true });
        expect(ok.status).toBe(200);
        expect(ok.body.owner).toBe(OWNER);
        expect(JSON.stringify(ok.body)).not.toContain('lca_'); // the phone never sees the key
        expect(JSON.stringify([...h.kv])).not.toMatch(/lca_/); // nor does Redis
        expect((await phone('approve', { code, approve: true })).body.error).toBe('CODE_NOT_FOUND');
      },
    });
    const r = await p;
    expect(r.owner).toBe(OWNER);
    const saved = JSON.parse(readFileSync(join(home, 'config.json'), 'utf8'));
    expect(saved.agentKey).toMatch(/^lca_[A-Za-z0-9_-]{43}$/);
    expect(saved.owner).toBe(OWNER);
    const { authenticateAgent } = await import('@/lib/agents/service');
    expect((await authenticateAgent(store, `Bearer ${saved.agentKey}`, PEPPER)).ownerWallet).toBe(OWNER);
    expect(h.kv.size).toBe(0); // nothing left behind
    expect(existsSync(join(home, 'agent.key'))).toBe(true);
  });

  it('someone else approves the code first: the computer shows their account and keeps nothing', async () => {
    const attempt = async (over: object, thief = OTHER) => {
      const home = mkdtempSync(join(tmpdir(), 'pair-'));
      let code = '', asked = '';
      const p = agent.runLink({
        home, keyFile: join(home, 'agent.key'), appUrl: 'https://ledgerchat.org', agentName: 'Claude Code', computer: 'PC',
        print: (s: string) => { code ||= s.match(/\b([0-9A-Z]{4}-[0-9A-Z]{4})\b/)?.[1] ?? ''; },
        ask: async (q: string) => { asked = q; return ''; },
        fetchImpl: (u: string, i: RequestInit) => routes(new URL(u).pathname, { method: i.method, headers: i.headers, body: i.body }),
        sleep: async () => { h.caller = thief; await phone('approve', { code, approve: true }); }, ...over,
      });
      await expect(p).rejects.toThrow(/Nothing was saved/);
      expect(existsSync(join(home, 'config.json'))).toBe(false);
      return asked;
    };
    expect(await attempt({})).toContain(OTHER); // asked, and Enter means no
    expect(await attempt({ ask: undefined })).toBe(''); // nobody to ask: refused
    expect(await attempt({ expectedOwner: OWNER, ask: async () => 'y' })).toBe(''); // named: only that one
  });

  it('the routes ask for a session, limit guesses, bound the body and stay off without the pepper', async () => {
    h.caller = null;
    expect((await phone('lookup', { code: 'ABCD2345' })).status).toBe(401);
    expect((await phone('approve', { code: 'ABCD2345', approve: true })).status).toBe(401);
    h.caller = OWNER;
    expect(await phone('lookup', { code: 'ABCD2345' })).toMatchObject({ status: 404, body: { error: 'CODE_NOT_FOUND' } });
    for (const [path, prefix] of [['lookup', 'rl:agent-pair-lookup-ip'], ['approve', 'rl:agent-pair-approve'], ['start', 'rl:agent-pair-start'], ['poll', 'rl:agent-pair-poll']]) {
      h.limited = prefix;
      expect((await phone(path, { code: 'ABCD2345', approve: true })).status, path).toBe(429);
    }
    h.limited = null;
    expect((await phone('start', { x: 'y'.repeat(5000) })).status).toBe(400);
    delete process.env.AGENT_KEY_PEPPER;
    for (const path of ['start', 'poll', 'lookup', 'approve']) expect((await phone(path, {})).status, path).toBe(503);
  });

  it('both sides sign and check the same text', () => {
    const p = { address: OWNER.toUpperCase().replace('0X', '0x'), name: 'A', computer: 'B', pub: 'C' };
    expect(agent.statement(p)).toBe(pairStatement(p));
  });
});

describe('attacks on a code', () => {
  it('an address that did not sign cannot ask, nor can the one-time key or a name be swapped', async () => {
    for (const over of [{ address: OTHER }, { name: 'Ledger Chat Support' }, { computer: 'Another PC' }, { pub: (await request()).body.pub }]) {
      await expect(startPairing(kv, (await request(over)).body)).rejects.toMatchObject({ code: 'BAD_SIGNATURE' });
    }
    for (const over of [{ pub: 'A'.repeat(87) }, { pub: 'x' }, { sig: '0x' }, { name: '<b>x</b>' }, { computer: '' }]) {
      await expect(startPairing(kv, (await request(over)).body)).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    }
  });
  it('expires after ten minutes, for the phone and for the computer', async () => {
    const r = await startPairing(kv, (await request()).body, kv.t);
    kv.t += PAIR_TTL_SEC * 1000 + 1;
    await expect(lookupPairing(kv, store, OWNER, r.code)).rejects.toMatchObject({ code: 'CODE_NOT_FOUND' });
    await expect(answerPairing(kv, store, OWNER, { code: r.code, approve: true }, PEPPER, kv.t)).rejects.toMatchObject({ code: 'CODE_NOT_FOUND' });
    await expect(pollPairing(kv, r)).rejects.toMatchObject({ code: 'EXPIRED' });
  });
  it('is spent once, even by two approvals at the same moment', async () => {
    const r = await startPairing(kv, (await request()).body, kv.t);
    const both = await Promise.allSettled([OWNER, OTHER].map((o) => answerPairing(kv, store, o, { code: r.code, approve: true }, PEPPER, kv.t)));
    expect(both.filter((x) => x.status === 'fulfilled')).toHaveLength(1);
  });
  it('the code alone does not give the key: the answer needs the secret, comes once, and opens only on that computer', async () => {
    const q = await request();
    const r = await startPairing(kv, q.body, kv.t);
    await answerPairing(kv, store, OWNER, { code: r.code, approve: true }, PEPPER, kv.t);
    expect(kv.dump()).not.toContain('lca_');
    await expect(pollPairing(kv, { id: r.id, secret: 'x'.repeat(43) })).rejects.toMatchObject({ code: 'EXPIRED' });
    const a = await pollPairing(kv, r) as { status: string; epk: string; iv: string; ct: string };
    expect(a.status).toBe('approved');
    await expect(pollPairing(kv, r)).rejects.toMatchObject({ code: 'EXPIRED' });
    expect(() => agent.openSealed((createECDH('prime256v1').generateKeys(), createThief()), r.id, a)).toThrow();
    expect(() => agent.openSealed(q.ecdh, 'ap1-' + '0'.repeat(32), a)).toThrow();
    expect(agent.openSealed(q.ecdh, r.id, a)).toMatchObject({ owner: OWNER });
  });
  it('refusing links nothing and tells the computer', async () => {
    const r = await startPairing(kv, (await request()).body, kv.t);
    expect(await answerPairing(kv, store, OWNER, { code: r.code, approve: false }, PEPPER, kv.t)).toEqual({ agent: null });
    expect(await pollPairing(kv, r)).toEqual({ status: 'denied' });
    expect(await listAgents(store, OWNER)).toEqual([]);
    await expect(answerPairing(kv, store, OWNER, { code: r.code }, PEPPER)).rejects.toMatchObject({ code: 'BAD_REQUEST' });
  });
  it('linking the same agent again replaces its key; the old one stops working', async () => {
    const q = await request();
    const first = await linkAgent(store, OWNER, { address: q.address, name: 'Old' }, PEPPER);
    const r = await startPairing(kv, q.body, kv.t);
    expect((await lookupPairing(kv, store, OWNER, r.code)).relink).toBe(true);
    await answerPairing(kv, store, OWNER, { code: r.code, approve: true }, PEPPER, kv.t);
    const { authenticateAgent } = await import('@/lib/agents/service');
    await expect(authenticateAgent(store, `Bearer ${first.agentKey}`, PEPPER)).rejects.toMatchObject({ code: 'AGENT_REVOKED' });
    expect((await listAgents(store, OWNER)).filter((a) => !a.revokedAt)).toHaveLength(1);
  });
  it('with five agents already, it says so and the code still works after revoking one', async () => {
    const links = [];
    for (let i = 1; i <= 5; i++) links.push(await linkAgent(store, OWNER, { address: '0x' + String(i).repeat(40), name: `a${i}` }, PEPPER));
    const r = await startPairing(kv, (await request()).body, kv.t);
    await expect(answerPairing(kv, store, OWNER, { code: r.code, approve: true }, PEPPER, kv.t)).rejects.toMatchObject({ code: 'TOO_MANY_AGENTS' });
    const { revokeAgent } = await import('@/lib/agents/service');
    await revokeAgent(store, OWNER, links[0].link.id);
    expect((await answerPairing(kv, store, OWNER, { code: r.code, approve: true }, PEPPER, kv.t)).agent?.name).toBe('Claude Code');
  });
  it('codes have no look-alike characters and accept any case, spaces or a dash', async () => {
    expect(CODE_ALPHABET).not.toMatch(/[01ILOU]/);
    expect(new Set(CODE_ALPHABET).size).toBe(30);
    expect(normalizeCode(' abcd-2345 ')).toBe('ABCD2345');
    for (const bad of ['ABCD234', 'ABCD23451', 'ABCO2345', '', null, 5, 'A'.repeat(99)]) expect(normalizeCode(bad)).toBeNull();
    expect(() => sealFor('A'.repeat(87), 'x', {})).toThrow();
  });
});

function createThief() { const e = createECDH('prime256v1'); e.generateKeys(); return e; }

describe('the screens', () => {
  const ui = readFileSync('components/agents/AgentLinkByCode.tsx', 'utf8');
  it('say who asks, what it can and cannot do, where the words go, and when not to approve', () => {
    for (const s of ['Link {name} on {computer}?', 'It cannot read your other chats, send money or act as you.', 'What you write to it is read by the AI service that runs it', 'Approve only if you opened Ledger Chat Agent yourself']) expect(ui).toContain(s);
  });
  it('every new sentence is translated', () => {
    const keys = [...ui.matchAll(/\bt\('([^']+)'/g)].map((m) => m[1]).concat([...ui.matchAll(/: '([A-Z][^']{20,})'/g)].map((m) => m[1]));
    expect(keys.length).toBeGreaterThan(15);
    for (const l of ['es', 'de', 'ru', 'zh'] as const) {
      const d = readDictionary(l);
      for (const k of keys) expect(d[k], `${l}: ${k}`).toBeTruthy();
    }
  });
  it('the QR page needs a session (middleware) and is not sent back to sign-in by the browser gates', async () => {
    const { isPublicPath } = await import('@/middleware');
    expect(isPublicPath('/agent')).toBe(false);
    expect(readFileSync('components/layout/TitaniumGate.tsx', 'utf8')).toMatch(/^\s+'\/agent',$/m);
    expect(readFileSync('components/layout/ClientLayout.tsx', 'utf8')).toMatch(/PUBLIC_PREFIXES = \[[^\]]*'\/agent'/);
  });
  it('the QR page takes the code from the fragment, which servers never see, and clears it', () => {
    const page = readFileSync('components/agents/AgentLinkPage.tsx', 'utf8');
    expect(page).toMatch(/window\.location\.hash\.match/);
    expect(page).toMatch(/history\.replaceState/);
    expect(page).not.toMatch(/searchParams|location\.search/);
  });
});
