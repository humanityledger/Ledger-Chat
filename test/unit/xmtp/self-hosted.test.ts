import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { createPublicKey } from 'node:crypto';
import { acceptedKids, pemFor } from '../../../scripts/xmtp/jwks-to-pem.mjs';
import { exportJWK, generateKeyPair, jwtVerify, createLocalJWKSet, decodeJwt } from 'jose';
import { parseBackendUrl, xmtpNetwork, XmtpBackendConfigError } from '@/lib/xmtp/backend';
import {
  backendTokenKeys, issueBackendCredential, publicJwks, subjectFor,
  TOKEN_AUDIENCE, TOKEN_ISSUER, TOKEN_SCOPE, TOKEN_TTL_S,
} from '@/lib/xmtp/backend-token';

const WALLET = '0x' + 'ab'.repeat(20);
const PEPPER = 'p'.repeat(40);

async function keys() {
  const { privateKey } = await generateKeyPair('ES256', { extractable: true });
  const jwk = { ...(await exportJWK(privateKey)), kid: 'hl-test' };
  return backendTokenKeys({ XMTP_BACKEND_JWT_PRIVATE_JWK: JSON.stringify(jwk), XMTP_BACKEND_SUB_PEPPER: PEPPER })!;
}

describe('which XMTP network', () => {
  it('stays on the Labs network unless the operator turns the self-hosted one on with a URL', () => {
    expect(xmtpNetwork({})).toEqual({ kind: 'labs', env: 'production' });
    expect(xmtpNetwork({ NEXT_PUBLIC_XMTP_ENV: 'dev' })).toEqual({ kind: 'labs', env: 'dev' });
    expect(xmtpNetwork({ NEXT_PUBLIC_XMTP_BACKEND_URL: 'https://xmtp.ledgerchat.org' })).toEqual({ kind: 'labs', env: 'production' });
    expect(xmtpNetwork({ NEXT_PUBLIC_XMTP_SELF_HOSTED: 'true', NEXT_PUBLIC_XMTP_BACKEND_URL: 'https://xmtp.ledgerchat.org/' }))
      .toEqual({ kind: 'self-hosted', url: 'https://xmtp.ledgerchat.org', serverId: 'org.ledgerchat.xmtp' });
    expect(() => xmtpNetwork({ NEXT_PUBLIC_XMTP_SELF_HOSTED: 'true' })).toThrow(XmtpBackendConfigError);
  });

  it('accepts only an https origin, or http on this machine', () => {
    expect(parseBackendUrl('http://localhost:5050')).toBe('http://localhost:5050');
    for (const bad of ['http://xmtp.example.com', 'https://u:p@xmtp.example.com', 'https://xmtp.example.com/api', 'https://x.example.com/?a=1', 'ftp://x', 'nope']) {
      expect(() => parseBackendUrl(bad), bad).toThrow(XmtpBackendConfigError);
    }
  });
});

describe('credentials for our own XMTP backend', () => {
  it('are off without a well-formed ES256 key and a long pepper', async () => {
    expect(backendTokenKeys({})).toBeNull();
    expect(backendTokenKeys({ XMTP_BACKEND_JWT_PRIVATE_JWK: '{', XMTP_BACKEND_SUB_PEPPER: PEPPER })).toBeNull();
    const k = await keys();
    expect(backendTokenKeys({ XMTP_BACKEND_JWT_PRIVATE_JWK: JSON.stringify(k.privateJwk), XMTP_BACKEND_SUB_PEPPER: 'short' })).toBeNull();
    const { kid: _kid, ...noKid } = k.privateJwk;
    expect(backendTokenKeys({ XMTP_BACKEND_JWT_PRIVATE_JWK: JSON.stringify(noKid), XMTP_BACKEND_SUB_PEPPER: PEPPER })).toBeNull();
  });

  it('verify against the published JWKS with the issuer, audience and scope the backend requires', async () => {
    const k = await keys();
    const now = Date.now();
    const c = await issueBackendCredential(WALLET, k, now);
    expect(c.headerValue).toMatch(/^Bearer [\w-]+\.[\w-]+\.[\w-]+$/);
    expect(c.expiresAt).toBe(Math.floor(now / 1000) + TOKEN_TTL_S);
    const { payload, protectedHeader } = await jwtVerify(c.headerValue.slice(7), createLocalJWKSet(publicJwks(k) as any), { issuer: TOKEN_ISSUER, audience: TOKEN_AUDIENCE });
    expect(protectedHeader).toMatchObject({ alg: 'ES256', kid: 'hl-test' });
    expect(payload.scope).toBe(TOKEN_SCOPE);
  });

  it('never carry the wallet, and the JWKS never carries the private key', async () => {
    const k = await keys();
    const c = await issueBackendCredential(WALLET, k);
    const claims = decodeJwt(c.headerValue.slice(7));
    expect(JSON.stringify(claims).toLowerCase()).not.toContain(WALLET.slice(2));
    expect(claims.sub).toBe(await subjectFor(WALLET.toUpperCase().replace('0X', '0x'), PEPPER));
    expect(claims.sub).not.toBe(await subjectFor(WALLET, PEPPER + 'x'));
    expect(JSON.stringify(publicJwks(k))).not.toMatch(/"d"/);
  });

  it('the routes are off until configured; only the public key set is public', () => {
    const token = fs.readFileSync('app/api/xmtp/token/route.ts', 'utf8');
    expect(token).toMatch(/if \(!keys\) return NextResponse\.json\(\{ error: 'NOT_CONFIGURED' \}, \{ status: 503/);
    expect(token).toMatch(/const auth = await requireWallet\(req\);/);
    const mw = fs.readFileSync('middleware.ts', 'utf8');
    expect(mw).toContain("'/api/xmtp/jwks',");
    expect(mw).not.toContain("'/api/xmtp/token'");
    expect(mw).not.toMatch(/'\/api\/xmtp\/',/);
  });

  // Both configs: the reference one (Railway staging) and the one fly.io deploys (fly.toml mounts
  // the root config.toml). On 23 Dec 2026 the fly one had authentication off and an audience the
  // app never signs ("xmtp" instead of "xmtp-backend"), so every real token would have been refused.
  it.each(['infra/xmtp-backend/config.toml', 'config.toml'])('%s asks for exactly these tokens, with authentication on', (file) => {
    const cfg = fs.readFileSync(file, 'utf8');
    expect(cfg).toMatch(/\[auth\](?:\n#[^\n]*)*\nenabled = true/);
    expect(cfg).not.toMatch(/^\s*enabled\s*=\s*false/m);
    expect(cfg).toContain(`audiences = ["${TOKEN_AUDIENCE}"]`);
    expect(cfg).toContain(`issuers = ["${TOKEN_ISSUER}"]`);
    expect(cfg).toContain(`required_scopes = ["${TOKEN_SCOPE}"]`);
    // One key source, never both and never none. fly.io holds the public key itself: with jwks_url the
    // backend exits when the web app or Cloudflare does not answer it, and that is how it was opened.
    if (file === 'config.toml') {
      expect(cfg).toMatch(/^\[\[auth\.keys\]\]\nkid = "[^"]+"\nalg = "ES256"\npublic_key = "env:XMTP_AUTH_PUBLIC_KEY"$/m);
      expect(cfg).not.toMatch(/^\s*jwks_url/m);
    } else expect(cfg).toContain('jwks_url = "env:XMTP_JWKS_URL"');
    expect(cfg).toMatch(/identifier = "org\.ledgerchat\.xmtp"/);
  });
  it('the key given to fly.io is the public half of the one the app signs with', async () => {
    const k = await keys();
    const pem = pemFor(publicJwks(k), ['hl-test']);
    const { headerValue } = await issueBackendCredential(WALLET, k);
    await expect(jwtVerify(headerValue.slice(7), createPublicKey(pem), { issuer: TOKEN_ISSUER, audience: TOKEN_AUDIENCE })).resolves.toBeTruthy();
    expect(pem).toMatch(/^-----BEGIN PUBLIC KEY-----/);
    // Another key, or a private one published by mistake, stops the script.
    expect(() => pemFor(publicJwks(k), ['other'])).toThrow(/No key/);
    expect(() => pemFor({ keys: [k.privateJwk] }, ['hl-test'])).toThrow(/private key/);
    expect(acceptedKids(fs.readFileSync('config.toml', 'utf8'))).toHaveLength(1);
  });
  it('fly.io publishes only the gRPC port, never the metrics one', () => {
    const fly = fs.readFileSync('fly.toml', 'utf8');
    expect(fly).toMatch(/internal_port = 5050/);
    expect(fly).not.toMatch(/9464/);
    expect(fly).toMatch(/local_path = "config\.toml"/);
  });
});
