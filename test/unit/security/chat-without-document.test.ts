/**
 * Chat first, document later (docs/design/CHAT_WITHOUT_DOCUMENT.md). Off, nothing changes. On, the chat opens
 * to an account that has not verified, and new money does not.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { SignJWT } from 'jose';
import { NextRequest } from 'next/server';
import { chatWithoutDocument, documentNeededFor, visibilityWithoutDocument } from '@/lib/access/chat-without-document';
import { ETHEREUM_ACCESS_UNTIL } from '@/lib/access/ethereum-wallet';
import { humanGateRequiredFor } from '@/lib/g8/humanGate';
import { signPersonhoodPass } from '@/lib/personhood/pass';
import { middleware } from '@/middleware';

const ADDR = '0x00000000000000000000000000000000000000a1';
const SECRET = 'test_secret_key_minimum_32_characters_long';
const key = new TextEncoder().encode(SECRET);

describe('the switch', () => {
  it('is on only with the exact value and the human presence check', () => {
    expect(chatWithoutDocument('on', '1')).toBe(true);
    expect(chatWithoutDocument('on', 'true')).toBe(true);
    for (const [v, g] of [[undefined, '1'], ['', '1'], ['true', '1'], ['ON', '1'], ['on', undefined], ['on', ''], ['on', '0']] as const) {
      expect(chatWithoutDocument(v, g), `${v} ${g}`).toBe(false);
    }
  });
  it('off: every path needs the document, as before', () => {
    for (const p of ['/chat', '/settings', '/beta', '/api/chat/contacts']) expect(documentNeededFor(p, false), p).toBe(true);
  });
  it('on: only new money needs it, matched at a path boundary', () => {
    for (const p of ['/beta', '/beta/x', '/alpha', '/api/beta/cusdc/redeem', '/api/alpha/redeem', '/api/oxide/pilot']) expect(documentNeededFor(p, true), p).toBe(true);
    for (const p of ['/chat', '/settings', '/communities', '/join/abc', '/api/chat/contacts', '/betas']) expect(documentNeededFor(p, true), p).toBe(false);
  });
  it('an account without the document never sends, and its money can still leave', () => {
    expect(visibilityWithoutDocument('send')).toBe('exits');
    expect(visibilityWithoutDocument('exits')).toBe('exits');
    expect(visibilityWithoutDocument('hidden')).toBe('hidden');
    const route = readFileSync('app/api/beta/cusdc/status/route.ts', 'utf8');
    expect(route).toContain('visibility: needsDocument ? visibilityWithoutDocument(visibility) : visibility');
    expect(route).toContain('!(await bindingForWallet(w).catch(() => null))');
    // 18 Dec 2026: sending needs the document from today, even while the temporary Ethereum access is open.
    expect(route).toContain('chatWithoutDocument() && personhoodRequired() && !(await bindingForWallet(w)');
    expect(route).not.toContain('personhoodEnforced');
  });
  it('with it on, the server asks every sign-in for the human presence check', () => {
    vi.stubEnv('HUMAN_GATE_REQUIRED', '');
    vi.stubEnv('NEXT_PUBLIC_HUMAN_GATE', '1');
    vi.stubEnv('NEXT_PUBLIC_CHAT_WITHOUT_DOCUMENT', '');
    expect(humanGateRequiredFor({}, true)).toBe(false);
    vi.stubEnv('NEXT_PUBLIC_CHAT_WITHOUT_DOCUMENT', 'on');
    expect(humanGateRequiredFor({}, true)).toBe(true);
    vi.unstubAllEnvs();
  });
});

describe('the middleware, after the temporary access has ended', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(Date.parse(ETHEREUM_ACCESS_UNTIL) + 1000);
    vi.stubEnv('JWT_SECRET', SECRET);
    vi.stubEnv('JWT_EDDSA_PRIVATE_JWK', '');
    vi.stubEnv('JWT_EDDSA_PUBLIC_JWK', '');
    vi.stubEnv('PERSONHOOD_REQUIRED', '');
    vi.stubEnv('NEXT_PUBLIC_HUMAN_GATE', '1');
  });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); });

  const ask = async (path: string, o: { verified?: boolean; country?: string } = {}) => {
    const iat = Math.floor(Date.now() / 1000);
    const cookies = [`hl_session=${await new SignJWT({ address: ADDR }).setProtectedHeader({ alg: 'HS256' }).setSubject(ADDR).setIssuedAt(iat).setExpirationTime(iat + 3600).sign(key)}`];
    if (o.verified) cookies.push(`hl_person_pass=${await signPersonhoodPass(ADDR, key)}`);
    const headers: Record<string, string> = { cookie: cookies.join('; '), 'sec-fetch-site': 'same-origin' };
    if (o.country) headers['cf-ipcountry'] = o.country;
    const res = await middleware(new NextRequest(`https://ledgerchat.org${path}`, { headers }));
    return { status: res.status, to: res.headers.get('location') ?? '', next: res.headers.get('x-middleware-next') };
  };

  it('off: an unverified account is sent to verify', async () => {
    vi.stubEnv('NEXT_PUBLIC_CHAT_WITHOUT_DOCUMENT', '');
    expect((await ask('/chat')).to).toContain('verify=1');
    expect((await ask('/api/chat/contacts')).status).toBe(403);
  });
  it('on: it chats, and is sent to verify for the beta', async () => {
    vi.stubEnv('NEXT_PUBLIC_CHAT_WITHOUT_DOCUMENT', 'on');
    expect((await ask('/chat')).next).toBe('1');
    expect((await ask('/api/chat/contacts')).next).toBe('1');
    expect((await ask('/beta')).to).toContain('verify=1');
    expect((await ask('/api/beta/cusdc/redeem')).status).toBe(403);
    expect((await ask('/beta', { verified: true })).next).toBe('1');
  });
  it('on: the country rules do not change', async () => {
    vi.stubEnv('NEXT_PUBLIC_CHAT_WITHOUT_DOCUMENT', 'on');
    expect((await ask('/chat', { country: 'KP' })).status).toBe(451);
  });
});
