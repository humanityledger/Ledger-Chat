/**
 * R6 cutoff (lib/access/ethereum-wallet.ts): the exact instant the temporary Ethereum wallet access closes, tested
 * through the helpers and through the middleware decision for an unverified, signed-in account.
 *
 * The end is `2026-12-31T23:59:59Z` (= .000) and `ethereumAccessOpen` uses `now <= end`, so 23:59:59.000 is still
 * open and 23:59:59.001 is closed. `ethereumAccessDaysLeft` rounds up (1 on the last day). These tests pin today's
 * semantics; they do not change them.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SignJWT } from 'jose';
import { NextRequest } from 'next/server';
import {
  ETHEREUM_ACCESS_UNTIL,
  ethereumAccessDaysLeft,
  ethereumAccessOpen,
  ethereumExitsOnly,
  isEthereumAccessPath,
} from '@/lib/access/ethereum-wallet';
import { isPersonhoodOpenPath, personhoodEnforced } from '@/lib/personhood/config';
import { middleware } from '@/middleware';

const at = (iso: string) => Date.parse(iso);
const OPEN_INSTANTS = ['2026-12-31T23:59:58.999Z', '2026-12-31T23:59:59.000Z'];
const CLOSED_INSTANTS = ['2026-12-31T23:59:59.001Z', '2027-01-01T00:00:00.000Z'];
const PATHS = ['/wallet', '/wallet/', '/api/aztec/node', '/api/oxide/pilot', '/fees', '/chat'];

describe('R6 cutoff: helpers at the boundary (system clock faked)', () => {
  beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); });
  afterEach(() => { vi.useRealTimers(); });

  it('the end date is the one decided on 7-13 Dec 2026', () => {
    expect(ETHEREUM_ACCESS_UNTIL).toBe('2026-12-31T23:59:59Z');
  });

  for (const iso of OPEN_INSTANTS) {
    it(`${iso} is open (now <= end), not exits-only, 1 day left, every access path reachable`, () => {
      vi.setSystemTime(at(iso));
      expect(ethereumAccessOpen()).toBe(true);
      expect(ethereumExitsOnly()).toBe(false);
      expect(ethereumAccessDaysLeft()).toBe(1);
      const reach = Object.fromEntries(PATHS.map((p) => [p, isEthereumAccessPath(p)]));
      expect(reach).toEqual({ '/wallet': true, '/wallet/': true, '/api/aztec/node': true, '/api/oxide/pilot': true, '/fees': true, '/chat': false });
      expect(personhoodEnforced(Date.now(), '')).toBe(false);
    });
  }

  for (const iso of CLOSED_INSTANTS) {
    it(`${iso} is closed and exits-only, 0 days left, only the wallet and its node relay reachable`, () => {
      vi.setSystemTime(at(iso));
      expect(ethereumAccessOpen()).toBe(false);
      expect(ethereumExitsOnly()).toBe(true);
      expect(ethereumAccessDaysLeft()).toBe(0);
      const reach = Object.fromEntries(PATHS.map((p) => [p, isEthereumAccessPath(p)]));
      expect(reach).toEqual({ '/wallet': true, '/wallet/': true, '/api/aztec/node': true, '/api/oxide/pilot': false, '/fees': false, '/chat': false });
      expect(personhoodEnforced(Date.now(), '')).toBe(true);
      expect(personhoodEnforced(Date.now(), 'off')).toBe(false);
    });
  }

  it('days left round up: 11 at 2026-12-21T08:00Z, 1 at 2026-12-31T12:00Z, 0 after the end', () => {
    expect(ethereumAccessDaysLeft(at('2026-12-21T08:00:00Z'))).toBe(11);
    expect(ethereumAccessDaysLeft(at('2026-12-31T12:00:00Z'))).toBe(1);
    expect(ethereumAccessDaysLeft(at('2027-01-01T00:00:00Z'))).toBe(0);
    expect(ethereumAccessDaysLeft(at('2027-06-01T00:00:00Z'))).toBe(0);
  });

  it('/chat is never an Ethereum access path: before the date it is open only because personhood is not enforced', () => {
    for (const iso of [...OPEN_INSTANTS, ...CLOSED_INSTANTS]) {
      vi.setSystemTime(at(iso));
      expect(isPersonhoodOpenPath('/chat'), iso).toBe(false);
    }
  });
});

describe('R6 cutoff: middleware decision for an unverified signed-in account', () => {
  const ADDR = '0x00000000000000000000000000000000000000b6';
  const SECRET = 'test_secret_key_minimum_32_characters_long';
  const key = new TextEncoder().encode(SECRET);

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.stubEnv('JWT_SECRET', SECRET);
    vi.stubEnv('JWT_EDDSA_PRIVATE_JWK', '');
    vi.stubEnv('JWT_EDDSA_PUBLIC_JWK', '');
    vi.stubEnv('PERSONHOOD_REQUIRED', '');
    vi.stubEnv('NEXT_PUBLIC_CHAT_WITHOUT_DOCUMENT', '');
  });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); });

  const ask = async (path: string, method = 'GET') => {
    const iat = Math.floor(Date.now() / 1000);
    const jwt = await new SignJWT({ address: ADDR }).setProtectedHeader({ alg: 'HS256' }).setSubject(ADDR).setIssuedAt(iat).setExpirationTime(iat + 3600).sign(key);
    const res = await middleware(new NextRequest(`https://ledgerchat.org${path}`, { method, headers: { cookie: `hl_session=${jwt}`, 'sec-fetch-site': 'same-origin' } }));
    const to = res.headers.get('location') ?? '';
    return { passes: res.headers.get('x-middleware-next') === '1', toVerify: to.includes('/connect?verify=1'), status: res.status };
  };

  for (const iso of OPEN_INSTANTS) {
    it(`${iso}: /chat, /wallet and the node relay all pass without the pass`, async () => {
      vi.setSystemTime(at(iso));
      expect((await ask('/chat')).passes).toBe(true);
      expect((await ask('/wallet')).passes).toBe(true);
      expect((await ask('/api/aztec/node', 'POST')).passes).toBe(true);
    });
  }

  for (const iso of CLOSED_INSTANTS) {
    it(`${iso}: /chat goes to ZKPassport; /wallet and the node relay still pass (exits only)`, async () => {
      vi.setSystemTime(at(iso));
      const chat = await ask('/chat');
      expect([chat.passes, chat.toVerify]).toEqual([false, true]);
      expect((await ask('/wallet')).passes).toBe(true);
      expect((await ask('/api/aztec/node', 'POST')).passes).toBe(true);
      expect((await ask('/api/oxide/pilot')).status).toBe(403);
    });
  }
});
