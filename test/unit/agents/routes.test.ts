/**
 * /api/agents and /api/agents/xmtp-token with the real service, an in-memory store, and the real
 * backend credential issuer (ES256). Sessions and rate limits are stubbed.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { exportJWK, generateKeyPair, decodeJwt } from 'jose';
import { memoryAgentStore } from '@/lib/agents/store';
import { subjectFor } from '@/lib/xmtp/backend-token';

const h = vi.hoisted(() => ({ caller: null as string | null, store: null as any, limited: false }));
vi.mock('@/lib/security/requireWallet', () => ({
  requireWallet: async () => (h.caller ? { walletAddress: h.caller } : { errorResponse: new Response(JSON.stringify({ error: 'UNAUTHORIZED' }), { status: 401 }) }),
}));
vi.mock('@/lib/security/rateLimiter', () => ({
  checkRateLimit: async () => ({ allowed: !h.limited }),
  getClientIP: () => '203.0.113.7',
}));
vi.mock('@/lib/agents/store', async (orig) => ({ ...(await orig<typeof import('@/lib/agents/store')>()), prismaAgentStore: async () => h.store }));

const OWNER = '0x' + 'ab'.repeat(20);
const AGENT = '0x' + 'cd'.repeat(20);
const PEPPER = 'p'.repeat(40);
const SUB_PEPPER = 's'.repeat(40);

async function configure() {
  const { privateKey } = await generateKeyPair('ES256', { extractable: true });
  process.env.XMTP_BACKEND_JWT_PRIVATE_JWK = JSON.stringify({ ...(await exportJWK(privateKey)), kid: 'hl-test' });
  process.env.XMTP_BACKEND_SUB_PEPPER = SUB_PEPPER;
  process.env.AGENT_KEY_PEPPER = PEPPER;
}

const req = (url: string, init: RequestInit = {}) => new NextRequest(new URL(url, 'https://ledgerchat.org'), init as any);

beforeEach(async () => {
  h.caller = OWNER;
  h.store = memoryAgentStore();
  h.limited = false;
  await configure();
});

async function link(name = 'Claude Code') {
  const { POST } = await import('@/app/api/agents/route');
  const res = await POST(req('/api/agents', { method: 'POST', body: JSON.stringify({ address: AGENT, name }) }));
  return { res, body: await res.json() };
}

describe('/api/agents', () => {
  it('is off without AGENT_KEY_PEPPER', async () => {
    delete process.env.AGENT_KEY_PEPPER;
    const { GET } = await import('@/app/api/agents/route');
    expect((await GET(req('/api/agents'))).status).toBe(503);
  });

  it('needs a session', async () => {
    h.caller = null;
    const { GET } = await import('@/app/api/agents/route');
    expect((await GET(req('/api/agents'))).status).toBe(401);
  });

  it('links, lists without hashes, and never shows the key again', async () => {
    const { res, body } = await link();
    expect(res.status).toBe(201);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(body.agentKey).toMatch(/^lca_/);
    const { GET } = await import('@/app/api/agents/route');
    const list = await (await GET(req('/api/agents'))).json();
    expect(list.agents).toHaveLength(1);
    const text = JSON.stringify(list);
    expect(text).not.toContain(body.agentKey);
    expect(text).not.toContain('keyHash');
  });

  it('maps service errors to statuses and rate-limits linking', async () => {
    const { POST } = await import('@/app/api/agents/route');
    expect((await POST(req('/api/agents', { method: 'POST', body: '{' }))).status).toBe(400);
    expect((await POST(req('/api/agents', { method: 'POST', body: JSON.stringify({ address: OWNER, name: 'me' }) }))).status).toBe(400);
    await link();
    const dup = await link('again');
    expect(dup.res.status).toBe(409);
    expect(dup.body.error).toBe('ALREADY_LINKED');
    h.limited = true;
    expect((await link('x')).res.status).toBe(429);
  });

  it('revokes only the caller\'s own agent', async () => {
    const { body } = await link();
    const { DELETE } = await import('@/app/api/agents/[id]/route');
    const ctx = { params: Promise.resolve({ id: body.agent.id }) };
    h.caller = '0x' + '11'.repeat(20);
    expect((await DELETE(req(`/api/agents/${body.agent.id}`, { method: 'DELETE' }), ctx)).status).toBe(404);
    h.caller = OWNER;
    expect((await DELETE(req(`/api/agents/${body.agent.id}`, { method: 'DELETE' }), ctx)).status).toBe(200);
  });
});

describe('/api/agents/xmtp-token', () => {
  it('issues a 10-minute backend credential to a linked agent, with a subject that is not the owner\'s', async () => {
    const { body } = await link();
    h.caller = null; // no session at all: the agent key is the only credential
    const { POST } = await import('@/app/api/agents/xmtp-token/route');
    const res = await POST(req('/api/agents/xmtp-token', { method: 'POST', headers: { authorization: `Bearer ${body.agentKey}` } }));
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    const cred = await res.json();
    expect(cred.headerValue).toMatch(/^Bearer [\w-]+\.[\w-]+\.[\w-]+$/);
    const claims = decodeJwt(cred.headerValue.slice(7));
    expect(claims.sub).toBe(await subjectFor(`agent:${AGENT}`, SUB_PEPPER));
    expect(claims.sub).not.toBe(await subjectFor(OWNER, SUB_PEPPER));
    expect(claims.sub).not.toBe(await subjectFor(AGENT, SUB_PEPPER));
    expect(Number(claims.exp) - Number(claims.iat)).toBe(600);
  });

  it('refuses no key, a cookie instead of a key, an unknown key, and a revoked key', async () => {
    const { body } = await link();
    const { POST } = await import('@/app/api/agents/xmtp-token/route');
    const call = (headers: Record<string, string>) => POST(req('/api/agents/xmtp-token', { method: 'POST', headers }));
    expect((await call({})).status).toBe(401);
    expect((await call({ cookie: 'hl_session=abc' })).status).toBe(401);
    expect((await call({ authorization: 'Bearer lca_' + 'A'.repeat(43) })).status).toBe(401);
    const { DELETE } = await import('@/app/api/agents/[id]/route');
    await DELETE(req(`/api/agents/${body.agent.id}`, { method: 'DELETE' }), { params: Promise.resolve({ id: body.agent.id }) });
    const revoked = await call({ authorization: `Bearer ${body.agentKey}` });
    expect(revoked.status).toBe(403);
    expect((await revoked.json()).error).toBe('AGENT_REVOKED');
  });

  it('is off until both the backend keys and the agent pepper are configured', async () => {
    delete process.env.XMTP_BACKEND_JWT_PRIVATE_JWK;
    const { POST } = await import('@/app/api/agents/xmtp-token/route');
    expect((await POST(req('/api/agents/xmtp-token', { method: 'POST' }))).status).toBe(503);
  });
});
