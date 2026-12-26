/** The Android app always opens /chat?source=twa. Whoever has no session gets the sign-in page at once, and not the chat page first. */
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { middleware } from '@/middleware';
import { SESSION_TOKEN_COOKIES } from '@/lib/security/sessionCookies';

const go = (path: string, init: { method?: string; headers?: Record<string, string> } = {}) =>
  middleware(new NextRequest(`https://ledgerchat.org${path}`, { method: init.method ?? 'GET', headers: { accept: 'text/html', ...init.headers } }));
beforeEach(() => { vi.stubEnv('JWT_SECRET', 'test_secret_key_minimum_32_characters_long_for_ci'); });
afterEach(() => vi.unstubAllEnvs());

describe('the app opens on the sign-in', () => {
  it('without a session: one redirect, and the edition goes with it', async () => {
    const res = await go('/chat?source=twa');
    expect(res.status).toBe(303);
    const to = new URL(res.headers.get('location')!);
    expect(to.pathname).toBe('/connect');
    expect(Object.fromEntries(to.searchParams)).toEqual({ redirect: '/chat', source: 'twa' });
  });
  it('with a cookie of any session, even one that is no longer good, the page asks the server as always', async () => {
    for (const cookie of ['hl_session=x', 'system_handshake=0x1; other=1']) expect((await go('/chat?source=twa', { headers: { cookie } })).headers.get('location'), cookie).toBeNull();
  });
  it('the web, a link to a conversation, a move inside the page and a made-up source stay as they were', async () => {
    for (const path of ['/chat', '/chat?source=twa&dm=0x1', '/chat?source=web', '/chat?source=twa%2F%2Fevil.example']) {
      expect((await go(path)).headers.get('location'), path).toBeNull();
    }
    expect((await go('/chat?source=twa', { headers: { rsc: '1' } })).headers.get('location')).toBeNull();
    expect((await go('/chat?source=twa', { method: 'POST' })).headers.get('location')).toBeNull();
  });
  it('the names of the cookies are the ones of lib/security/sessionCookies.ts', async () => {
    for (const name of SESSION_TOKEN_COOKIES) {
      expect((await go('/chat?source=twa', { headers: { cookie: `${name}=x` } })).headers.get('location'), name).toBeNull();
    }
  });
});
