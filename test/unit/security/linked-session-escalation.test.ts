/**
 * AT-002 to AT-004 (24 Dec 2026 audit): what one signed-in browser can turn its session into.
 *
 * A computer linked by QR holds a session that carries `did`. The phone can unlink it, and it can never
 * link another one. These tests keep every route from handing that computer a session without the mark,
 * keep the other signed cookies from working as a session, and end every session of a deleted account.
 */
import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const store = vi.hoisted(() => new Map<string, string>());
vi.mock('@/lib/redis/client', () => ({
  redisClient: null,
  safeRedisGet: async (k: string) => store.get(k) ?? null,
  safeRedisSet: async (k: string, v: string) => { store.set(k, v); },
}));
vi.mock('next-auth', () => ({ getServerSession: async () => null }));
vi.mock('@/lib/auth', () => ({ authOptions: {} }));

process.env.JWT_SECRET = 's'.repeat(48);
const W = `0x${'ab'.repeat(20)}`;
const DID = `dev_${'0'.repeat(24)}`;

import { mintJWT, verifyJWT } from '@/lib/jwt';
import { callerSession } from '@/lib/auth/linkedSession';
import { signPersonhoodPass, verifyPersonhoodPass } from '@/lib/personhood/pass';
import { signBetaPass } from '@/lib/beta/pass';
import { __resetRevocationCacheForTests, isSessionTokenRevoked, revokeFingerprint, revokeWalletSessions, tokenFingerprint } from '@/lib/security/sessionRevocation';
import { GET as heal } from '@/app/api/auth/session-heal/route';

const withCookies = (cookies: Record<string, string>) => new NextRequest('https://ledgerchat.org/api/auth/session-heal', {
  headers: { cookie: Object.entries(cookies).map(([k, v]) => `${k}=${v}`).join('; ') },
});
const linked = () => mintJWT({ sub: W, address: W, source: 'linked-device', did: DID });
const phone = () => mintJWT({ sub: W, address: W, walletAddress: W });

beforeEach(() => { store.clear(); __resetRevocationCacheForTests(); });

describe('AT-002: a linked computer stays a linked computer', () => {
  it('session-heal gives it no new session, so unlinking it from the phone ends its access', async () => {
    const token = await linked();
    const res = await heal(withCookies({ ledger_session: token }));
    expect(await res.json()).toMatchObject({ healed: true });
    const minted = res.cookies.getAll().filter((c) => /_session$/.test(c.name) && c.value);
    expect(minted.map((c) => c.name)).toEqual([]);

    await revokeFingerprint(tokenFingerprint(token), 3600);
    expect(await callerSession(withCookies({ ledger_session: token }))).toBeNull();
    expect(await (await heal(withCookies({ ledger_session: token }))).json()).toMatchObject({ healed: false });
  });

  it('the phone still gets its session renewed', async () => {
    const res = await heal(withCookies({ ledger_session: await phone() }));
    const renewed = res.cookies.get('ledger_session')?.value;
    expect(renewed).toBeTruthy();
    expect(await callerSession(withCookies({ ledger_session: renewed! }))).toMatchObject({ wallet: W });
  });
});

describe('AT-003: only a sign-in is a session', () => {
  it.each([['personhood', signPersonhoodPass], ['beta', signBetaPass]] as const)('the %s pass is refused as a session cookie', async (_n, sign) => {
    const pass = await sign(W, new TextEncoder().encode(process.env.JWT_SECRET!));
    await expect(verifyJWT(pass)).rejects.toThrow();
    expect(await callerSession(withCookies({ hl_session: pass }))).toBeNull();
  });
  it('and the pass still does its own job', async () => {
    const secret = new TextEncoder().encode(process.env.JWT_SECRET!);
    expect(await verifyPersonhoodPass(await signPersonhoodPass(W, secret), W, secret)).toBe(true);
  });
});

describe('AT-004: a deleted account has no session left anywhere', () => {
  it('ends every earlier session of that wallet, linked computers included, and nobody else\'s', async () => {
    const [a, b] = [await phone(), await linked()];
    const other = await mintJWT({ sub: `0x${'cd'.repeat(20)}`, address: `0x${'cd'.repeat(20)}` });
    expect(await isSessionTokenRevoked(a)).toBe(false); // now in this instance's cache
    await revokeWalletSessions(W);
    expect(await isSessionTokenRevoked(a)).toBe(true);
    expect(await isSessionTokenRevoked(b)).toBe(true);
    expect(await isSessionTokenRevoked(other)).toBe(false);
  });
  it('lets the same wallet sign in again afterwards', async () => {
    await revokeWalletSessions(W, Date.now() - 5_000);
    expect(await isSessionTokenRevoked(await phone())).toBe(false);
  });
  it('is what the deletion route calls', () => {
    expect(fs.readFileSync('app/api/user/account/route.ts', 'utf8')).toMatch(/revokeWalletSessions\(auth\.walletAddress\)/);
  });
});

it('no API route accepts a session token without asking whether it was revoked', () => {
  const files = (d: string): string[] => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(path.join(d, e.name)) : /route\.ts$/.test(e.name) ? [path.join(d, e.name)] : []));
  const FRESH = new Set(['app/api/auth/qr-hydrate/route.ts']); // verifies the token our own server minted seconds before
  const loose = files('app/api').filter((f) => {
    const src = fs.readFileSync(f, 'utf8');
    return /\bverifyJWT\(/.test(src) && !/isSessionTokenRevoked\(/.test(src);
  }).map((f) => f.split(path.sep).join('/')).filter((f) => !FRESH.has(f));
  expect(loose).toEqual([]);
});
