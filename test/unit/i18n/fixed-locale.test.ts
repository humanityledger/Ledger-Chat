/** /lab is in English for everybody, and no other page is touched. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { FIXED_LOCALE_HEADER, fixedLocale } from '@/lib/i18n/locales';

const { seen } = vi.hoisted(() => ({ seen: { cookie: undefined as string | undefined, headers: {} as Record<string, string> } }));
vi.mock('react', async (real) => ({ ...(await real<typeof import('react')>()), cache: (f: unknown) => f }));
vi.mock('next/headers', () => ({
  cookies: async () => ({ get: () => (seen.cookie ? { value: seen.cookie } : undefined) }),
  headers: async () => new Headers(seen.headers),
}));
import { getServerLocale } from '@/lib/i18n/server';
import { middleware } from '@/middleware';

beforeEach(() => { seen.cookie = undefined; seen.headers = {}; });
const passedOn = async (path: string, headers: Record<string, string> = {}) => (await middleware(new NextRequest(`https://ledger.example${path}`, { headers }))).headers.get(`x-middleware-request-${FIXED_LOCALE_HEADER}`);

describe('a page with one language', () => {
  it('only /lab has one', () => {
    expect(fixedLocale('/lab')).toBe('en');
    for (const p of ['/', '/play', '/docs', '/laboratory', '/lab/x']) expect(fixedLocale(p), p).toBeNull();
  });

  it('it goes before the cookie and the browser; without it the visitor decides as always', async () => {
    seen.cookie = 'es'; seen.headers = { 'accept-language': 'de', [FIXED_LOCALE_HEADER]: 'en' };
    expect(await getServerLocale()).toBe('en');
    seen.headers = { 'accept-language': 'de' };
    expect(await getServerLocale()).toBe('es');
    seen.cookie = undefined;
    expect(await getServerLocale()).toBe('de');
  });

  it('middleware sets it on /lab, and drops the one a visitor sends to another public page', async () => {
    expect(await passedOn('/lab', { 'accept-language': 'es', cookie: 'hl_locale=es' })).toBe('en');
    expect(await passedOn('/lab', { [FIXED_LOCALE_HEADER]: 'ru' })).toBe('en');
    expect(await passedOn('/play', { [FIXED_LOCALE_HEADER]: 'ru' })).toBeNull();
  });
});
