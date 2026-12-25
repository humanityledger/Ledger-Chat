#!/usr/bin/env node
/**
 * scripts/xmtp/auth-probe.mjs: does our XMTP backend refuse everybody who should not be there? (attack S1 of
 * docs/plan/PROMPT_XMTP_PROPIO_2026-12-24.md, and the first task of its phase F1)
 *
 *   node scripts/xmtp/auth-probe.mjs https://ledgerchat-xmtp.fly.dev https://ledgerchat.org/api/xmtp/jwks
 *
 * It asks one read method (QueryService/QueryNewest, with an empty question) with each bad credential, and
 * writes nothing. Refused means UNAUTHENTICATED (gRPC 16, or HTTP 401). Any other answer fails, also a server
 * that is down: that everybody gets an error does not show that the door is closed.
 *
 *   XMTP_CI_PRIVATE_JWK   the key of GitHub CI. On the staging backend its good credential has to pass, and the
 *                         same credential expired, for another audience, issuer or scope has to be refused.
 *   --production          the good credential of the CI key has to be refused too: that key is for staging.
 *   XMTP_PROBE_TOKEN      optional, a good credential of this backend ("Bearer …"): it has to pass.
 */
import { createHmac, createPrivateKey, createPublicKey, generateKeyPairSync, sign } from 'node:crypto';

const args = process.argv.slice(2);
const production = args.includes('--production');
const [backend, jwksUrl] = args.filter((a) => !a.startsWith('--'));
if (!backend || !jwksUrl) { console.error('node scripts/xmtp/auth-probe.mjs <backend origin> <address of its public keys> [--production]'); process.exit(2); }

const b64 = (v) => Buffer.from(typeof v === 'string' ? v : JSON.stringify(v)).toString('base64url');
const now = Math.floor(Date.now() / 1000);
const GOOD = { iss: 'https://ledgerchat.org', aud: 'xmtp-backend', scope: 'xmtp', sub: 'u_probe', iat: now, exp: now + 600 };
const jwt = (header, claims, signer) => { const body = `${b64({ typ: 'JWT', ...header })}.${b64(claims)}`; return `Bearer ${body}.${signer(body)}`; };
const es256 = (key) => (body) => sign('sha256', Buffer.from(body), { key, dsaEncoding: 'ieee-p1363' }).toString('base64url');

/** One question to the backend. gRPC-Web: five bytes of frame (an empty message), and the status in the headers or in the last frame. */
async function ask(authorization) {
  try {
    const r = await fetch(new URL('/xmtp.backend.v1.QueryService/QueryNewest', backend), {
      method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(20_000), body: Buffer.alloc(5),
      headers: { 'content-type': 'application/grpc-web+proto', accept: 'application/grpc-web+proto', 'x-grpc-web': '1', ...(authorization && { authorization }) },
    });
    const text = Buffer.from(await r.arrayBuffer()).toString('latin1');
    const code = r.headers.get('grpc-status') ?? /grpc-status:\s*(\d+)/i.exec(text)?.[1] ?? null;
    return { http: r.status, grpc: code === null ? null : Number(code) };
  } catch (e) {
    return { http: 0, grpc: null, error: String(e?.cause?.code ?? e?.name ?? e) };
  }
}
const said = (a) => a.error ?? `HTTP ${a.http}, gRPC ${a.grpc ?? 'none'}`;
const refused = (a) => a.http === 401 || a.grpc === 16;
/** The credential was taken: the method then did its work (0) or did not like the empty question (3). */
const passed = (a) => a.http === 200 && [0, 3].includes(a.grpc);

const answer = await fetch(jwksUrl, { signal: AbortSignal.timeout(20_000) });
const { keys } = answer.ok ? await answer.json() : { keys: [] };
const real = keys?.[0];
if (!real?.kid || real.kty !== 'EC') { console.error(`FAIL  ${jwksUrl} gives no key: without it the forged credentials would prove nothing`); process.exit(2); }

const mine = generateKeyPairSync('ec', { namedCurve: 'P-256' });
const myJwk = mine.publicKey.export({ format: 'jwk' });
const pem = createPublicKey({ key: real, format: 'jwk' }).export({ type: 'spki', format: 'pem' });
const hmac = (secret) => (body) => createHmac('sha256', secret).update(body).digest('base64url');
const bad = [
  ['no credential', undefined],
  ['an empty one', 'Bearer '],
  ['something that is not a credential', 'Bearer let-me-in'],
  ['not signed (alg none)', jwt({ alg: 'none', kid: real.kid }, GOOD, () => '')],
  ['signed by a stranger with the name of the real key', jwt({ alg: 'ES256', kid: real.kid }, GOOD, es256(mine.privateKey))],
  ['signed by a stranger who brings the key inside', jwt({ alg: 'ES256', kid: 'mine', jwk: myJwk }, GOOD, es256(mine.privateKey))],
  ['the public key used as a password (HS256, PEM)', jwt({ alg: 'HS256', kid: real.kid }, GOOD, hmac(pem))],
  ['the public key used as a password (HS256, JWK)', jwt({ alg: 'HS256', kid: real.kid }, GOOD, hmac(JSON.stringify(real)))],
];
const good = [];
if (process.env.XMTP_CI_PRIVATE_JWK) {
  const jwk = JSON.parse(process.env.XMTP_CI_PRIVATE_JWK);
  const ci = (claims) => jwt({ alg: 'ES256', kid: jwk.kid }, { ...GOOD, ...claims }, es256(createPrivateKey({ key: jwk, format: 'jwk' })));
  (production ? bad : good).push([production ? 'the key of the tests' : 'the good credential of the tests', ci({})]);
  bad.push(
    ['expired an hour ago', ci({ iat: now - 4200, exp: now - 3600 })],
    ['for another audience', ci({ aud: 'somebody-else' })],
    ['from another issuer', ci({ iss: 'https://ledgerchat.example' })],
    ['without the scope', ci({ scope: undefined })],
    ['with another scope', ci({ scope: 'admin' })],
    ['without an end', ci({ exp: undefined })],
  );
}
if (process.env.XMTP_PROBE_TOKEN) good.push(['the credential you gave', process.env.XMTP_PROBE_TOKEN]);

let failures = 0;
const line = (ok, name, a) => { if (!ok) failures++; console.log(`${ok ? 'ok  ' : 'FAIL'}  ${name}: ${said(a)}`); };
for (const [name, credential] of bad) { const a = await ask(credential); line(refused(a), `refused, ${name}`, a); }
for (const [name, credential] of good) { const a = await ask(credential); line(passed(a), `let in, ${name}`, a); }
if (!good.length) console.log('note  no good credential was tried: this shows who stays out, not that anybody can get in');
if (!process.env.XMTP_CI_PRIVATE_JWK) console.log('note  expired, other audience, issuer and scope need a key that signs: set XMTP_CI_PRIVATE_JWK against staging');
console.log(failures ? `${failures} of ${bad.length + good.length} are wrong` : `${bad.length + good.length} of ${bad.length + good.length} as they should`);
process.exit(failures ? 1 : 0);
