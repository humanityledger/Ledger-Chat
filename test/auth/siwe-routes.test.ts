/**
 * test/auth/siwe-routes.test.ts
 *
 * Sign-in at /connect, end to end on the server: the real /api/siwe/nonce and
 * /api/siwe/verify handlers, a real secp256k1 signature, and the message built
 * exactly as components/landing/ConnectPage.tsx builds it.
 *
 * Regressions covered (4 Nov 2026):
 * - wallets on chains the wallet modal offers (BNB 56, Linea, zkSync...) were
 *   rejected with "Unsupported chain";
 * - visitors on www.<domain> were rejected with "Sign-in domain is not
 *   authorized";
 * - verify required the nonce to have been stored in Redis when it was
 *   issued, so a failed write made every sign-in fail; single use is now a
 *   SET NX marker written when the nonce is used.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import { SiweMessage } from 'siwe';
import { Wallet } from 'ethers';

vi.mock('@/lib/prisma', () => ({
  prisma: { user: { upsert: vi.fn(async () => ({ tier: 'FREE' })) } },
}));
const contractWallet = vi.hoisted(() => ({ ok: false, calls: 0 }));
vi.mock('@/lib/security/siweContractWallet', () => ({
  verifyContractWalletSiwe: vi.fn(async () => {
    contractWallet.calls++;
    return contractWallet.ok;
  }),
}));

import { GET as nonceGET } from '../../app/api/siwe/nonce/route';
import { POST as verifyPOST } from '../../app/api/siwe/verify/route';
import { getRedisClient } from '../../lib/redis';

const wallet = Wallet.createRandom();

async function issueNonce(host = 'ledgerchat.org') {
  const res = await nonceGET(new NextRequest(`https://${host}/api/siwe/nonce`, { headers: { 'x-forwarded-for': '203.0.113.7' } }));
  expect(res.status).toBe(200);
  const nonce = (await res.text()).trim();
  const cookie = res.cookies.get('siwe-nonce')?.value;
  expect(cookie).toBeTruthy();
  return { nonce, cookie: cookie! };
}

/** Same fields as ConnectPage.tsx. */
async function signConnectMessage(opts: { nonce: string; domain?: string; chainId?: number; signer?: Wallet }) {
  const domain = opts.domain ?? 'ledgerchat.org';
  const message = new SiweMessage({
    domain,
    address: wallet.address,
    statement: 'Sign in to Ledger Chat.',
    uri: `https://${domain}`,
    version: '1',
    chainId: opts.chainId ?? 1,
    nonce: opts.nonce,
    issuedAt: new Date().toISOString(),
  }).prepareMessage();
  const signature = await (opts.signer ?? wallet).signMessage(message);
  return { message, signature };
}

function verify(body: object, cookie: string, host = 'ledgerchat.org') {
  return verifyPOST(
    new NextRequest(`https://${host}/api/siwe/verify`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: `siwe-nonce=${cookie}`, host },
      body: JSON.stringify(body),
    }),
  );
}

describe('SIWE sign-in routes (/connect)', () => {
  beforeEach(() => {
    process.env.NEXT_PUBLIC_APP_URL = 'https://ledgerchat.org';
    delete process.env.NEXT_PUBLIC_DOMAIN;
    delete process.env.SIWE_ALLOWED_DOMAINS;
    contractWallet.ok = false;
    contractWallet.calls = 0;
  });

  it('signs in with the message /connect builds and sets the session cookies', async () => {
    const { nonce, cookie } = await issueNonce();
    const res = await verify(await signConnectMessage({ nonce }), cookie);
    const body = await res.json();
    expect(res.status, JSON.stringify(body)).toBe(200);
    expect(body.ok).toBe(true);
    expect(body.address).toBe(wallet.address);
    expect(res.cookies.get('hl_session')?.value).toBeTruthy();
  });

  it.each([56, 59144, 324, 43114, 480])('accepts a wallet on chain %i offered by the wallet modal', async (chainId) => {
    const { nonce, cookie } = await issueNonce();
    const res = await verify(await signConnectMessage({ nonce, chainId }), cookie);
    expect(res.status, JSON.stringify(await res.clone().json())).toBe(200);
  });

  it('accepts the www variant of the configured domain', async () => {
    const { nonce, cookie } = await issueNonce('www.ledgerchat.org');
    const res = await verify(await signConnectMessage({ nonce, domain: 'www.ledgerchat.org' }), cookie, 'www.ledgerchat.org');
    expect(res.status, JSON.stringify(await res.clone().json())).toBe(200);
  });

  it('in production, rejects a message signed for another domain even if the Host header matches it', async () => {
    const env = process.env as Record<string, string | undefined>;
    const previous = env.NODE_ENV;
    env.NODE_ENV = 'production';
    try {
      const { nonce, cookie } = await issueNonce();
      const res = await verify(await signConnectMessage({ nonce, domain: 'evil.example' }), cookie, 'evil.example');
      expect(res.status).toBe(401);
      expect((await res.json()).error).toMatch(/domain/i);
    } finally {
      env.NODE_ENV = previous;
    }
  });

  it('works when the nonce was never written to Redis, and still refuses a replay', async () => {
    const { nonce, cookie } = await issueNonce();
    const signed = await signConnectMessage({ nonce });
    expect((await verify(signed, cookie)).status).toBe(200);
    const again = await verify(signed, cookie);
    expect(again.status).toBe(401);
    expect((await again.json()).error).toMatch(/already used/);
  });

  it('refuses a nonce another replica already marked as used in Redis', async () => {
    const { nonce, cookie } = await issueNonce();
    const redis = await getRedisClient();
    await redis.set(`siwe:used:${nonce}`, '1', 'EX', 600, 'NX');
    const res = await verify(await signConnectMessage({ nonce }), cookie);
    expect(res.status).toBe(401);
    expect((await res.json()).error).toMatch(/already used/);
  });

  it('rejects a forged nonce cookie', async () => {
    const { nonce } = await issueNonce();
    const res = await verify(await signConnectMessage({ nonce }), `${nonce}.${Date.now()}.forged`);
    expect(res.status).toBe(400);
  });

  it('rejects a signature from another key unless the address is a contract wallet that accepts it', async () => {
    const other = Wallet.createRandom();
    let { nonce, cookie } = await issueNonce();
    let res = await verify(await signConnectMessage({ nonce, signer: other }), cookie);
    expect(res.status).toBe(401);
    expect((await res.json()).error).toBe('Invalid signature.');
    expect(contractWallet.calls).toBe(1);

    // ERC-1271 / ERC-6492 wallets: the on-chain check decides.
    contractWallet.ok = true;
    ({ nonce, cookie } = await issueNonce());
    res = await verify(await signConnectMessage({ nonce, signer: other }), cookie);
    expect(res.status).toBe(200);
  });
});

/** 24 Dec 2026: nine sign-ins in two minutes, all 401, from a device whose clock was ahead. */
describe('a device with its clock wrong', () => {
  const minutes = (n: number) => new Date(Date.now() + n * 60_000);
  const enter = async (device: Date) => {
    const { accountFromPrf, siweWithAccount } = await import('@/lib/g8/passkeyAccount');
    let cookie = '';
    const net = (async (url: string, init?: RequestInit) => {
      if (url === '/api/siwe/nonce') {
        const res = await nonceGET(new NextRequest('https://ledgerchat.org/api/siwe/nonce', { headers: { 'x-forwarded-for': '203.0.113.9' } }));
        cookie = res.cookies.get('siwe-nonce')!.value;
        return res;
      }
      return verify(JSON.parse(String(init?.body)), cookie);
    }) as unknown as typeof fetch;
    return siweWithAccount(await accountFromPrf(new Uint8Array(32).fill(9)), {
      fetch: net, domain: 'ledgerchat.org', origin: 'https://ledgerchat.org', now: () => device,
      buildMessage: (f) => new SiweMessage({ ...f, statement: 'Sign in to Ledger Chat.', version: '1', chainId: 1 }).prepareMessage(),
    });
  };
  beforeEach(() => { process.env.NEXT_PUBLIC_APP_URL = 'https://ledgerchat.org'; });

  it.each([-3 * 24 * 60, -45, 0, 2, 45, 3 * 24 * 60])('enters with the clock %i minutes off', async (off) => {
    expect(await enter(minutes(off))).toMatchObject({ ok: true });
  });

  it('the server still refuses a message dated in the future or too old: the check did not move', async () => {
    for (const [off, says] of [[2, /in future/], [-11, /expired/]] as const) {
      const { nonce, cookie } = await issueNonce();
      const message = new SiweMessage({ domain: 'ledgerchat.org', address: wallet.address, uri: 'https://ledgerchat.org', version: '1', chainId: 1, nonce, issuedAt: minutes(off).toISOString() }).prepareMessage();
      const res = await verify({ message, signature: await wallet.signMessage(message) }, cookie);
      expect(res.status).toBe(401);
      expect((await res.json()).error).toMatch(says);
    }
  });

  it('takes the time of the server, then the date of its answer, then the device', async () => {
    const { signInTime, SIGN_IN_TIME_HEADER } = await import('@/lib/auth/signInTime');
    const device = new Date('2030-01-01T00:00:00.000Z');
    const date = 'Fri, 25 Dec 2026 10:00:00 GMT';
    expect(signInTime(new Headers({ [SIGN_IN_TIME_HEADER]: '2026-12-25T10:00:01.234Z', date }), device)).toBe('2026-12-25T10:00:01.234Z');
    expect(signInTime(new Headers({ date }), device)).toBe('2026-12-25T10:00:00.000Z');
    for (const none of [new Headers(), new Headers({ date: 'soon' }), null, undefined]) expect(signInTime(none, device)).toBe(device.toISOString());
  });

  it('the wallet path of /connect uses it too', async () => {
    const { readFileSync } = await import('node:fs');
    const page = readFileSync('components/landing/ConnectPage.tsx', 'utf8');
    expect(page).toContain('issuedAt: signInTime(nonceRes.headers)');
    expect(page).not.toMatch(/issuedAt: new Date\(/);
  });
});
