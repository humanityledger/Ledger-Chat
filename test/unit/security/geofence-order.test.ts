import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import path from 'path';
import { edgeCountry, isGeoExemptPath, parseRestrictedCountries } from '@/lib/security/geoPolicy';

const read = (p: string) => readFileSync(path.resolve(__dirname, '../../..', p), 'utf8');

describe('SEG-H1: the geofence covers sign-in, the chat and every account API (2 Dec 2026)', () => {
  it('only pages that explain the service and the law, static files, health and webhooks stay open', () => {
    for (const p of ['/', '/legal', '/legal/terms', '/docs', '/docs/communities', '/privacy', '/terms', '/security', '/_next/static/a.js', '/favicon.ico', '/api/webhooks/stripe', '/api/health', '/api/status/alpha', '/api/ping']) {
      expect(isGeoExemptPath(p), p).toBe(true);
    }
    for (const p of ['/chat', '/connect', '/sign-in', '/beta', '/api/siwe/nonce', '/api/siwe/verify', '/api/auth/session', '/api/settings', '/api/user/register', '/api/personhood/verify', '/api/g8/humangate/challenge', '/api/chat/communities', '/api/aztec/balance', '/api/beta/cusdc/apply']) {
      expect(isGeoExemptPath(p), p).toBe(false);
    }
  });
  it('the country comes from the edge header, upper case', () => {
    const h = (o: Record<string, string>) => ({ get: (k: string) => o[k] ?? null });
    expect(edgeCountry(h({ 'cf-ipcountry': 'us' }))).toBe('US');
    // ID-02 (21 Dec 2026): off Vercel (production is Railway, railway.toml) x-vercel-ip-country is whatever the
    // client sends, so it never overrides the CDN's header and is never read on its own.
    expect(edgeCountry(h({ 'x-vercel-ip-country': 'ES', 'cf-ipcountry': 'US' }), false)).toBe('US');
    expect(edgeCountry(h({ 'x-vercel-ip-country': 'ES' }), false)).toBe('');
    // On Vercel its own header is the edge's and comes first.
    expect(edgeCountry(h({ 'x-vercel-ip-country': 'ES', 'cf-ipcountry': 'US' }), true)).toBe('ES');
    expect(edgeCountry(h({}))).toBe('');
    expect(parseRestrictedCountries('off')).toEqual([]);
  });
  it('middleware checks the country before the public-path shortcut, once', () => {
    const m = read('middleware.ts');
    const geo = m.indexOf('const country = edgeCountry(req.headers);');
    expect(geo).toBeGreaterThan(0);
    expect(geo).toBeLessThan(m.indexOf('if (isPublicPath(pathname)) {'));
    expect(m.split('edgeCountry(req.headers)').length).toBe(2);
    expect(m).toMatch(/code: 'GEO_RESTRICTED' \},\s*\{ status: 451 \}/);
  });
  it('SEG-C4 and CON-02 leftovers', () => {
    expect(read('lib/auth.ts')).not.toMatch(/x-forwarded-for'\)\?\.split\(','\)\[0\]/);
    expect(read('lib/auth.ts')).toMatch(/getClientIP\(\{ headers: headersList \}/);
    expect(read('app/layout.tsx')).not.toMatch(/Private payments on the Aztec test network/);
  });
});
