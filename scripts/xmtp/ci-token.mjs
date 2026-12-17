#!/usr/bin/env node
/**
 * Signs a 10-minute credential for the STAGING XMTP backend with the CI key (secret
 * XMTP_CI_PRIVATE_JWK), with the same issuer, audience and scope as lib/xmtp/backend-token.ts.
 * The subject is a random test identity, never a real wallet. Prints only the Authorization value.
 *
 *   XMTP_CI_PRIVATE_JWK=... node scripts/xmtp/ci-token.mjs [subject]
 */
import crypto from 'node:crypto';
import { SignJWT, importJWK } from 'jose';

const raw = process.env.XMTP_CI_PRIVATE_JWK;
if (!raw) {
  console.error('XMTP_CI_PRIVATE_JWK is not set.');
  process.exit(2);
}
const jwk = JSON.parse(raw);
if (jwk.kty !== 'EC' || jwk.crv !== 'P-256' || !jwk.d || !String(jwk.kid || '').startsWith('hl-ci-')) {
  console.error('XMTP_CI_PRIVATE_JWK is not a CI key (ES256, kid hl-ci-…).');
  process.exit(2);
}
const sub = process.argv[2] || 'ci-' + crypto.randomBytes(16).toString('hex');
const now = Math.floor(Date.now() / 1000);
const token = await new SignJWT({ scope: 'xmtp' })
  .setProtectedHeader({ alg: 'ES256', kid: jwk.kid, typ: 'JWT' })
  .setIssuer('https://ledgerchat.org')
  .setAudience('xmtp-backend')
  .setSubject(sub)
  .setIssuedAt(now)
  .setExpirationTime(now + 600)
  .sign(await importJWK(jwk, 'ES256'));
process.stdout.write(`Bearer ${token}`);
