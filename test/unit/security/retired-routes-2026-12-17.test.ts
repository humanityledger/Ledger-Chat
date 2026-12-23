/**
 * 17 Dec 2026 (docs/audit/AUDITORIA_2026-12-17.md §5, the operator: "delete old unused code"):
 * routes nothing in the app called are retired, and Ledger Studio is gone.
 */
import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { isRetiredApiRoute, retiredPageTarget } from '@/lib/security/retiredRoutes';

const RETIRED = [
  // Listed members' names, photos and bios ignoring their privacy settings, with no rate limit.
  '/api/user/search',
  // Listed up to 5,000 member addresses with their last active day.
  '/api/registry/real-users',
  '/api/bots/command',
  '/api/wallet/history',
  '/api/geo',
  '/api/scanner/status',
  '/api/aztec/deploy',
  '/api/auth/siwe/verify',
  '/api/auth/siwe/session',
];

describe('routes retired on 17 Dec 2026', () => {
  it('answer 410 in the middleware and their handlers are gone', () => {
    for (const p of RETIRED) {
      expect(isRetiredApiRoute(p), p).toBe(true);
      expect(existsSync(`app${p}/route.ts`), p).toBe(false);
    }
  });

  it('the open proxy to mempool.space is gone without retiring live /api/network routes', () => {
    expect(existsSync('app/api/network/[...slug]/route.ts')).toBe(false);
    for (const p of ['/api/network/getblock-health', '/api/network/ledger/watch']) {
      expect(isRetiredApiRoute(p), p).toBe(false);
      expect(existsSync(`app${p}/route.ts`), p).toBe(true);
    }
  });

  it('the sign-in routes the app uses stay open', () => {
    for (const p of ['/api/siwe/session', '/api/siwe/verify', '/api/siwe/nonce']) {
      expect(isRetiredApiRoute(p), p).toBe(false);
      expect(existsSync(`app${p}/route.ts`), p).toBe(true);
    }
  });

  it('Ledger Studio: no page or API code; old links go to the chat', () => {
    for (const d of ['app/studio', 'app/api/studio', 'components/studio', 'lib/studio']) expect(existsSync(d), d).toBe(false);
    expect(retiredPageTarget('/studio')).toBe('/chat');
    expect(retiredPageTarget('/studio/anything')).toBe('/chat');
  });
});
