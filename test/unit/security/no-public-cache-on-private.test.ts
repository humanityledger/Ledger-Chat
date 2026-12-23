/**
 * X-27 (23 Dec 2026, docs/plan/PROMPT_MEJORAS_Y_ESCALA_2026-12-23.md): a route that reads who is
 * calling never answers with a public cache header. Cloudflare (or any shared cache) could keep a
 * private answer and serve it to somebody else. The public, cacheable routes are anonymous by design
 * (avatars, gift metadata, JWKS, status, stats, link previews).
 */
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const READS_CALLER = /requireWallet|getVerifiedCaller|callerSession|resolveVerifiedCaller|resolveCaller|getSession\(|x-verified-session-address|cookies\(\)/;
const PUBLIC_CACHE = /['"`]\s*public\s*,|s-maxage/;

describe('shared caches', () => {
  const routes = execSync("git ls-files 'app/api/**/route.ts'", { encoding: 'utf8' }).trim().split('\n').filter(Boolean);
  it('finds the routes', () => expect(routes.length).toBeGreaterThan(100));
  it('would catch a private route with a public cache, and leaves anonymous ones alone', () => {
    const privateCached = "const me = await getVerifiedCaller(req); return NextResponse.json(x, { headers: { 'Cache-Control': 'public, max-age=60' } });";
    const privateNoStore = "const me = await getVerifiedCaller(req); return NextResponse.json(x, { headers: { 'Cache-Control': 'no-store' } });";
    const anonymousCached = "return NextResponse.json(x, { headers: { 'Cache-Control': 'public, s-maxage=60' } });";
    expect(READS_CALLER.test(privateCached) && PUBLIC_CACHE.test(privateCached)).toBe(true);
    expect(READS_CALLER.test(privateNoStore) && PUBLIC_CACHE.test(privateNoStore)).toBe(false);
    expect(READS_CALLER.test(anonymousCached) && PUBLIC_CACHE.test(anonymousCached)).toBe(false);
  });
  it('no route that reads the caller sends a public Cache-Control', () => {
    const bad = routes.filter((f) => {
      const src = readFileSync(f, 'utf8');
      return READS_CALLER.test(src) && PUBLIC_CACHE.test(src);
    });
    expect(bad, bad.join('\n')).toEqual([]);
  });
});
