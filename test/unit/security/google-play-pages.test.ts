/**
 * Google Play opens these addresses from its own countries, the United States included: the child safety
 * standards, how to delete an account, and the file that ties the Android app to this domain. The country
 * check used to answer 451 to all three from the United States. Nothing else opens.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { DEFAULT_RESTRICTED_COUNTRIES, isGeoExemptPath } from '@/lib/security/geoPolicy';
import { middleware } from '@/middleware';

const OPEN = ['/child-safety', '/account/delete', '/docs/contact', '/.well-known/assetlinks.json', '/.well-known/security.txt', '/privacy', '/docs/privacy'];
const CLOSED = ['/chat', '/connect', '/wallet', '/beta', '/account', '/account/delete/x', '/child-safetyx', '/support', '/.well-knownx',
  '/api/user/account', '/api/support/tickets', '/api/moderation/report', '/api/siwe/nonce', '/api/aztec/node'];

describe('pages Google Play requires, by country', () => {
  beforeEach(() => { vi.stubEnv('GEOBLOCK_RESTRICTED_COUNTRIES', ''); vi.stubEnv('JWT_SECRET', 'test_secret_key_minimum_32_characters_long'); });
  afterEach(() => vi.unstubAllEnvs());

  const status = async (path: string, country: string) =>
    (await middleware(new NextRequest(`https://ledgerchat.org${path}`, { headers: { 'cf-ipcountry': country, 'sec-fetch-site': 'none' } }))).status;

  it('the policy names them one by one', () => {
    for (const p of OPEN) expect(isGeoExemptPath(p), p).toBe(true);
    for (const p of CLOSED) expect(isGeoExemptPath(p), p).toBe(false);
  });
  it('they load signed out from every country, restricted ones included', async () => {
    for (const country of [...DEFAULT_RESTRICTED_COUNTRIES, 'ES', 'RO']) {
      for (const p of OPEN) expect(await status(p, country), `${country} ${p}`).toBe(200);
    }
  });
  it('sign-in, the chat, money and every account API stay closed in a restricted country', async () => {
    for (const country of DEFAULT_RESTRICTED_COUNTRIES) {
      for (const p of CLOSED) expect(await status(p, country), `${country} ${p}`).toBe(451);
    }
  });
});
