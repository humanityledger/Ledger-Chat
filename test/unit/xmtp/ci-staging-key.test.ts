/**
 * M3: GitHub CI reaches the STAGING XMTP backend with its own key. The key set at
 * /api/xmtp/jwks/staging adds the CI public key; /api/xmtp/jwks (production) never does.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { exportJWK, generateKeyPair, jwtVerify, importJWK } from 'jose';
import { ciPublicJwk } from '@/lib/xmtp/backend-token';

async function ecKey(kid: string) {
  const { privateKey } = await generateKeyPair('ES256', { extractable: true });
  const priv = { ...(await exportJWK(privateKey)), kid };
  const { d: _d, ...pub } = priv;
  return { priv, pub };
}

afterEach(() => vi.unstubAllEnvs());

describe('ciPublicJwk', () => {
  it('accepts a public ES256 key with a kid and drops anything else', async () => {
    const { pub } = await ecKey('hl-ci-1');
    expect(ciPublicJwk(JSON.stringify({ ...pub, extra: 'x' }))).toEqual({ kty: 'EC', crv: 'P-256', x: pub.x, y: pub.y, kid: 'hl-ci-1', alg: 'ES256', use: 'sig' });
  });
  it('refuses a private key, another curve, a missing kid and junk', async () => {
    const { priv, pub } = await ecKey('hl-ci-2');
    expect(ciPublicJwk(JSON.stringify(priv))).toBeNull();
    expect(ciPublicJwk(JSON.stringify({ ...pub, crv: 'P-384' }))).toBeNull();
    expect(ciPublicJwk(JSON.stringify({ ...pub, kid: undefined }))).toBeNull();
    expect(ciPublicJwk('not json')).toBeNull();
    expect(ciPublicJwk(undefined)).toBeNull();
  });
});

describe('key set routes', () => {
  async function load(env: Record<string, string>) {
    vi.resetModules();
    for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);
    return {
      prod: (await import('@/app/api/xmtp/jwks/route')).GET,
      staging: (await import('@/app/api/xmtp/jwks/staging/route')).GET,
    };
  }

  it('production never lists the CI key; staging lists both', async () => {
    const app = await ecKey('hl-app-1');
    const ci = await ecKey('hl-ci-3');
    const { prod, staging } = await load({
      XMTP_BACKEND_JWT_PRIVATE_JWK: JSON.stringify(app.priv),
      XMTP_BACKEND_SUB_PEPPER: 'p'.repeat(40),
      XMTP_BACKEND_CI_PUBLIC_JWK: JSON.stringify(ci.pub),
    });
    const p = await (await prod()).json();
    const s = await (await staging()).json();
    expect(p.keys.map((k: { kid: string }) => k.kid)).toEqual(['hl-app-1']);
    expect(s.keys.map((k: { kid: string }) => k.kid)).toEqual(['hl-app-1', 'hl-ci-3']);
    for (const k of [...p.keys, ...s.keys]) expect(k).not.toHaveProperty('d');
  });

  it('staging with only the CI key still answers; with nothing, 404', async () => {
    const ci = await ecKey('hl-ci-4');
    const a = await load({ XMTP_BACKEND_CI_PUBLIC_JWK: JSON.stringify(ci.pub), XMTP_BACKEND_JWT_PRIVATE_JWK: '', XMTP_BACKEND_SUB_PEPPER: '' });
    expect((await a.staging()).status).toBe(200);
    expect((await a.prod()).status).toBe(404);
    const b = await load({ XMTP_BACKEND_CI_PUBLIC_JWK: '', XMTP_BACKEND_JWT_PRIVATE_JWK: '', XMTP_BACKEND_SUB_PEPPER: '' });
    expect((await b.staging()).status).toBe(404);
  });
});

describe('scripts', () => {
  it('ci-token signs what the backend config asks for, with a random test subject', async () => {
    const ci = await ecKey('hl-ci-5');
    const out = execFileSync('node', ['scripts/xmtp/ci-token.mjs'], { env: { ...process.env, XMTP_CI_PRIVATE_JWK: JSON.stringify(ci.priv) }, encoding: 'utf8' });
    expect(out.startsWith('Bearer ')).toBe(true);
    const { payload, protectedHeader } = await jwtVerify(out.slice(7), await importJWK(ci.pub, 'ES256'), { issuer: 'https://ledgerchat.org', audience: 'xmtp-backend' });
    expect(protectedHeader.kid).toBe('hl-ci-5');
    expect(payload.scope).toBe('xmtp');
    expect(String(payload.sub)).toMatch(/^ci-[0-9a-f]{32}$/);
    expect((payload.exp as number) - (payload.iat as number)).toBe(600);
  });
  it('ci-token refuses the app key (only hl-ci- keys)', async () => {
    const app = await ecKey('hl-app-2');
    expect(() => execFileSync('node', ['scripts/xmtp/ci-token.mjs'], { env: { ...process.env, XMTP_CI_PRIVATE_JWK: JSON.stringify(app.priv) }, stdio: 'pipe' })).toThrow();
  });
  it('the backend config audiences and issuers match the CI token', () => {
    const cfg = fs.readFileSync('infra/xmtp-backend/config.toml', 'utf8');
    expect(cfg).toMatch(/audiences = \["xmtp-backend"\]/);
    expect(cfg).toMatch(/issuers = \["https:\/\/ledgerchat\.org"\]/);
  });
});
