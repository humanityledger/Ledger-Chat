import { execFile } from 'node:child_process';
import { generateKeyPairSync, type KeyObject } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createLocalJWKSet, decodeJwt, jwtVerify } from 'jose';

/** A backend that checks what config.toml asks for ([auth]), as gRPC-Web answers it; and some that do not. */
const pair = (kid: string) => { const k = generateKeyPairSync('ec', { namedCurve: 'P-256' }); return { pub: { ...k.publicKey.export({ format: 'jwk' }), kid, alg: 'ES256' }, priv: { ...(k.privateKey as KeyObject).export({ format: 'jwk' }), kid } }; };
const prod = pair('hl-prod');
const ci = pair('hl-ci-test');

let server: Server;
let origin: string;
let keys: object[];
let check: (token: string) => Promise<unknown>;
let status: { refused: number; taken: number; inBody: boolean; http?: number };
let asked: string[];

const strict = async (token: string) => {
  const { payload } = await jwtVerify(token, createLocalJWKSet({ keys } as never), { issuer: 'https://ledgerchat.org', audience: 'xmtp-backend', algorithms: ['ES256'], clockTolerance: 60, requiredClaims: ['exp'] });
  if (!String(payload.scope ?? '').split(' ').includes('xmtp')) throw new Error('scope');
};
beforeEach(async () => {
  keys = [prod.pub, ci.pub];
  check = strict;
  status = { refused: 16, taken: 3, inBody: false };
  asked = [];
  server = createServer(async (q, r) => {
    if (q.url === '/jwks') return r.end(JSON.stringify({ keys }));
    asked.push(`${q.method} ${q.url}`);
    const code = await check((q.headers.authorization ?? '').replace(/^Bearer /, '')).then(() => status.taken, () => status.refused);
    r.statusCode = status.http ?? 200;
    r.setHeader('content-type', 'application/grpc-web+proto');
    if (status.inBody) return r.end(Buffer.concat([Buffer.from([0x80, 0, 0, 0, 16]), Buffer.from(`grpc-status: ${code}\r\n`)]));
    r.setHeader('grpc-status', String(code));
    return r.end();
  });
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
  origin = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
});
afterEach(() => new Promise((ok) => server.close(ok)));
const probe = (args: string[] = [], env: Record<string, string> = { XMTP_CI_PRIVATE_JWK: JSON.stringify(ci.priv) }) =>
  new Promise<{ code: number; out: string }>((done) => execFile(process.execPath, ['scripts/xmtp/auth-probe.mjs', origin, `${origin}/jwks`, ...args], { env: { PATH: process.env.PATH!, ...env } }, (e, a, b) => done({ code: e ? Number(e.code) : 0, out: a + b })));

describe('the door of our XMTP backend', () => {
  it('a backend that checks everything passes, with the status in the headers or in the body', async () => {
    for (const inBody of [false, true]) {
      status.inBody = inBody;
      const r = await probe();
      expect(r.out).toContain('15 of 15 as they should');
      expect(r.code).toBe(0);
    }
    expect(new Set(asked)).toEqual(new Set(['POST /xmtp.backend.v1.QueryService/QueryNewest']));
  });

  it('production refuses the key of the tests', async () => {
    expect((await probe(['--production'])).out).toContain('FAIL  refused, the key of the tests');
    keys = [prod.pub];
    expect(await probe(['--production'])).toMatchObject({ code: 0 });
  });

  const claims = (token: string) => decodeJwt(token) as Record<string, any>;
  it.each([
    ['open to everybody', async () => undefined, 14],
    ['that believes what a credential says without checking who signed it', async (t: string) => { const c = claims(t); if (c.aud !== 'xmtp-backend' || c.iss !== 'https://ledgerchat.org' || c.scope !== 'xmtp' || !(c.exp > Date.now() / 1000)) throw new Error('no'); }, 5],
    ['that checks the signature and nothing else', async (t: string) => { await jwtVerify(t, createLocalJWKSet({ keys } as never), { clockTolerance: 1e9 }); }, 6],
  ])('finds a backend %s', async (_name, how, wrong) => {
    check = how;
    const r = await probe();
    expect(r.code).toBe(1);
    expect(r.out).toContain(`${wrong} of 15 are wrong`);
  });

  it('an error for everybody is not a closed door', async () => {
    status = { refused: 14, taken: 14, inBody: false };
    expect((await probe()).out).toContain('15 of 15 are wrong');
    status = { refused: 16, taken: 16, inBody: false };
    const all = await probe();
    expect(all.code).toBe(1);
    expect(all.out).toContain('FAIL  let in, the good credential of the tests');
  });

  it('needs the real public key, and says what it did not try', async () => {
    const r = await probe([], {});
    expect(r.code).toBe(0);
    expect(r.out).toContain('no good credential was tried');
    expect(r.out).toContain('set XMTP_CI_PRIVATE_JWK against staging');
    keys = [];
    expect((await probe()).code).toBe(2);
  });
});
