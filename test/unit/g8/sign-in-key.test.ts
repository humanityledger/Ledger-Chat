/**
 * The second signature to enter an account (lib/g8/signInKey.ts, lib/auth/signInKeyServer.ts), through the real routes:
 * attacks A32 to A35, and that nobody is locked out by turning it on, off, or by using an old app.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { hkdfSync, randomBytes } from 'node:crypto';
import { NextRequest } from 'next/server';
import { SiweMessage } from 'siwe';
import { ml_dsa65 } from '@noble/post-quantum/ml-dsa.js';
import type { PrivateKeyAccount } from 'viem/accounts';
import { PersonhoodDb } from '@/test/helpers/personhood-db';

const mem = new PersonhoodDb();
(globalThis as any).prisma = { ...mem.client(), user: { upsert: async () => ({ tier: 'FREE' }) } };
const pushed: string[] = [];
vi.mock('@/lib/push/notifyOwnDevices', () => ({ notifyOwnDevices: async (w: string) => { pushed.push(w); return true; } }));
vi.mock('@/lib/security/signInLimit', () => ({ signInLimited: async () => 0 }));
vi.mock('@/lib/redis', () => ({ getRedisClient: async () => ({ set: async () => 'OK' }) }));
const { GET: nonceRoute } = await import('@/app/api/siwe/nonce/route');
const { POST: verifyRoute } = await import('@/app/api/siwe/verify/route');
const { accountFromPrf, siweWithAccount, deriveAccountKeys } = await import('@/lib/g8/passkeyAccount');
const K = await import('@/lib/g8/signInKey');
const { signInMode, checkSignIn } = await import('@/lib/auth/signInKeyServer');

const HOST = 'ledgerchat.org', ORIGIN = `https://${HOST}`;
const build = (f: any) => new SiweMessage({ ...f, statement: 'Sign in to Ledger Chat.', version: '1', chainId: 1 }).prepareMessage();

/** The browser: keeps the nonce cookie and lets a test change what is sent. */
function browser(change: (body: any) => any = (b) => b, headers: (h: Headers) => void = () => {}) {
  let cookie = '';
  const sent: any[] = [];
  const f = (async (url: string, init?: any) => {
    if (url.includes('nonce')) {
      const res = await nonceRoute(new NextRequest(ORIGIN + url));
      cookie = (res.headers.get('set-cookie') ?? '').split(';')[0];
      const h = new Headers(res.headers);
      headers(h);
      return new Response(await res.text(), { status: res.status, headers: h });
    }
    const body = change(JSON.parse(init.body));
    sent.push(body);
    return verifyRoute(new NextRequest(ORIGIN + url, { method: 'POST', headers: { 'content-type': 'application/json', cookie, host: HOST }, body: JSON.stringify(body) }));
  }) as unknown as typeof fetch;
  return { f, sent, cookie: () => cookie };
}
type Opt = { root?: Uint8Array; b?: ReturnType<typeof browser>; build?: (f: any) => string };
const enter = async (account: PrivateKeyAccount, o: Opt = {}) => siweWithAccount(account, { fetch: (o.b ?? browser()).f, domain: HOST, origin: ORIGIN, buildMessage: o.build ?? build, root: o.root });

let root: Uint8Array, account: PrivateKeyAccount, wallet: string;
beforeEach(async () => {
  mem.reset();
  pushed.length = 0;
  root = new Uint8Array(randomBytes(32));
  account = await accountFromPrf(root);
  wallet = account.address.toLowerCase();
  vi.stubEnv('JWT_SECRET', 'b'.repeat(48));
  vi.stubEnv('PQ_SIGNIN', 'require');
});
afterEach(() => vi.unstubAllEnvs());

describe('the key', () => {
  it('is always the same for a passkey: fixed vector, computed apart with Node and noble', async () => {
    const r = Uint8Array.from({ length: 32 }, (_, i) => i);
    const seed = new Uint8Array(hkdfSync('sha256', r, 'hl/g8/signin-key/v1', 'hl/g8/mldsa65/v1', 32));
    expect(Buffer.from(seed).toString('hex')).toBe('8bf966de3b7bdc53a0c1b3399e4e9122bfb14a16f0f409201dd914865ecdd926');
    const k = await K.signInKeyFromRoot(r);
    expect(Buffer.from(k.publicKey).equals(Buffer.from(ml_dsa65.keygen(seed).publicKey))).toBe(true);
    expect(await K.keyResource(k.publicKey)).toBe('urn:hl:signin:v1:ml-dsa-65:4dcbb97259ec4f9867e3b4d0cbe11e618992cf33b24a26aa4243987acae581fa');
    expect(K.SIGNIN_KEY_INFO).toBe('hl/g8/mldsa65/v1');
  });
  it('did not move the keys that exist: account, wallet and human secret', async () => {
    const r = Uint8Array.from({ length: 32 }, (_, i) => i);
    const d = await deriveAccountKeys(r);
    expect([d.evmKey, d.aztecSecret, '0x' + d.sHuman.toString(16)]).toEqual(['0x3daa5d2d4ce5ddf8974d1bf4255271de44f0898d80a7baaf9db8c081b10e765d', '0x0b201ed18a6164f8562272feb4f03ecc8f9972f3143860cab1bd94144c7996fe', '0x64a1299728101ab289438ab03dbe78a57f3399a9c2149a85d89ac607e4c56d5']);
  });
});

describe('off, as it is delivered', () => {
  it('nothing is offered, sent, read or stored', async () => {
    vi.stubEnv('PQ_SIGNIN', '');
    const b = browser();
    expect(await enter(account, { root, b })).toEqual({ ok: true, address: wallet });
    expect(b.sent[0].pq).toBeUndefined();
    expect(b.sent[0].message).not.toContain('Resources');
    expect(mem.t.signkey).toHaveLength(0);
    expect(['', undefined, 'on', '1', 'true', ' Register ', 'require'].map((v) => signInMode(v ?? ''))).toEqual(['off', 'off', 'off', 'off', 'off', 'register', 'require']);
  });
  it('an app that sends one anyway stores nothing', async () => {
    vi.stubEnv('PQ_SIGNIN', '');
    const b = browser(undefined, (h) => h.set(K.SIGNIN_HEADER, '1'));
    expect((await enter(account, { root, b })).ok).toBe(true);
    expect(b.sent[0].pq).toBeTruthy();
    expect(mem.t.signkey).toHaveLength(0);
  });
  it('turning it off lets in an account that had a key, with the classical signature', async () => {
    await enter(account, { root });
    expect(mem.t.signkey).toHaveLength(1);
    vi.stubEnv('PQ_SIGNIN', 'off');
    expect((await enter(account)).ok).toBe(true);
  });
});

describe('nobody is locked out', () => {
  it('the first sign-in remembers the key and tells the other devices; the next ones, from any device, use it', async () => {
    expect(await enter(account, { root })).toEqual({ ok: true, address: wallet });
    expect(mem.t.signkey).toMatchObject([{ wallet }]);
    expect(pushed).toEqual([wallet]);
    for (let i = 0; i < 3; i++) expect((await enter(await accountFromPrf(root), { root: Uint8Array.from(root) })).ok).toBe(true);
    expect(pushed).toHaveLength(1);
    expect(mem.t.signkey).toHaveLength(1);
  });
  it('an Ethereum wallet, which has no second key, enters as always', async () => {
    expect((await enter(account)).ok).toBe(true);
    expect(mem.t.signkey).toHaveLength(0);
  });
  it('"register" refuses nobody: without the signature, with a broken one, with the database down', async () => {
    vi.stubEnv('PQ_SIGNIN', 'register');
    await enter(account, { root });
    expect((await enter(account)).ok).toBe(true);
    expect((await enter(account, { root, b: browser((x) => ({ ...x, pq: { ...x.pq, sig: 'A' + x.pq.sig.slice(1) } })) })).ok).toBe(true);
    mem.down = true;
    expect((await enter(account, { root })).ok).toBe(true);
  });
});

describe('the library of the second signature does not load', () => {
  it('"register" lets the person in as always; "require" does not let in an account that has a key', async () => {
    await enter(account, { root });
    const real = crypto.subtle.importKey.bind(crypto.subtle) as any;
    const sub = vi.spyOn(crypto.subtle, 'importKey').mockImplementation(((...a: any[]) => (a[2] === 'HKDF' ? Promise.reject(new Error('chunk failed')) : real(...a))) as any);
    vi.stubEnv('PQ_SIGNIN', 'register');
    const b = browser();
    expect((await enter(account, { root, b })).ok).toBe(true);
    expect(b.sent[0].pq).toBeUndefined();
    expect(b.sent[0].message).not.toContain('Resources');
    vi.stubEnv('PQ_SIGNIN', 'require');
    expect(await enter(account, { root })).toMatchObject({ ok: false, detail: 'PQ_REQUIRED' });
    sub.mockRestore();
  });
});

describe('A32: the classical signature alone', () => {
  it('does not open an account that has a key, whoever removes the second one', async () => {
    await enter(account, { root });
    const refused = { ok: false, status: 401, detail: 'PQ_REQUIRED', error: expect.any(String) };
    expect(await enter(account)).toMatchObject(refused); // whoever computed the secp256k1 key
    expect(await enter(account, { root, b: browser((x) => { const { pq, ...rest } = x; return rest; }) })).toMatchObject(refused); // taken away on the way
    expect(await enter(account, { root, b: browser(undefined, (h) => h.delete(K.SIGNIN_HEADER)) })).toMatchObject(refused); // the offer, hidden
    expect(await enter(account, { b: browser((x) => ({ ...x, pq: null })) })).toMatchObject(refused);
  });
  it('and not knowing whether it has one is a no', async () => {
    await enter(account, { root });
    mem.down = true;
    expect(await enter(account, { root })).toMatchObject({ ok: false, status: 503, detail: 'CHECK_UNAVAILABLE' });
  });
});

describe('A33: a second signature from somewhere else', () => {
  it('of another account, another request, another site or another purpose', async () => {
    await enter(account, { root });
    const no = { ok: false, status: 401, detail: 'PQ_INVALID' };
    const otherRoot = new Uint8Array(randomBytes(32)), other = await K.signInKeyFromRoot(otherRoot), mine = await K.signInKeyFromRoot(root);
    // Another account's root with this account's classical key.
    expect(await enter(account, { root: otherRoot })).toMatchObject(no);
    // Its own key named in the message, the signature of another.
    const swap = async (f: (body: any) => Promise<any>) => { let next: any; const b = browser((x) => next ?? x); const orig = b.f; const g = (async (u: string, i?: any) => { if (i?.body) next = await f(JSON.parse(i.body)); return orig(u, i); }) as typeof fetch; return enter(account, { root, b: { ...b, f: g } }); };
    expect(await swap(async (x) => ({ ...x, pq: { ...x.pq, sig: (await K.signInProof(other, x.message)).sig } }))).toMatchObject(no);
    // The right key over a message with another nonce, another domain or another address.
    for (const [a, b] of [[/Nonce: \w+/, 'Nonce: aaaaaaaaaaaaaaaaa'], [/^ledgerchat\.org/, 'evil.example'], [account.address, '0x' + '1'.repeat(40)]] as const) {
      expect(await swap(async (x) => ({ ...x, pq: await K.signInProof(mine, x.message.replace(a, b)) }))).toMatchObject(no);
    }
    // The right key and message, signed for another purpose.
    expect(await swap(async (x) => ({ ...x, pq: { ...x.pq, sig: Buffer.from(ml_dsa65.sign(new TextEncoder().encode(x.message), mine.secretKey, { context: new TextEncoder().encode('hl/other/v1') })).toString('base64url') } }))).toMatchObject(no);
    // And what is right still enters.
    expect(await swap(async (x) => ({ ...x, pq: await K.signInProof(mine, x.message) }))).toMatchObject({ ok: true });
  });
  it('one that was used cannot be used again', async () => {
    const b = browser();
    await enter(account, { root, b });
    const res = await verifyRoute(new NextRequest(ORIGIN + '/api/siwe/verify', { method: 'POST', headers: { 'content-type': 'application/json', cookie: b.cookie(), host: HOST }, body: JSON.stringify(b.sent[0]) }));
    expect(res.status).toBe(401);
  });
});

describe('A34: another key for an account that has one', () => {
  it('is never written, in either mode, even with both signatures right', async () => {
    await enter(account, { root });
    const before = mem.t.signkey[0].publicKey;
    const thief = new Uint8Array(randomBytes(32));
    expect(await enter(account, { root: thief })).toMatchObject({ ok: false, detail: 'PQ_INVALID' });
    vi.stubEnv('PQ_SIGNIN', 'register');
    await enter(account, { root: thief });
    expect(mem.t.signkey).toMatchObject([{ publicKey: before }]);
  });
  it('two first sign-ins at once with different keys: one is remembered and the other does not enter', async () => {
    const find = (globalThis as any).prisma.accountSignInKey.findUnique;
    let first = 0;
    (globalThis as any).prisma.accountSignInKey.findUnique = (q: any) => (++first <= 2 ? Promise.resolve(null) : find(q));
    const out = await Promise.all([enter(account, { root }), enter(account, { root: new Uint8Array(randomBytes(32)) })]);
    (globalThis as any).prisma.accountSignInKey.findUnique = find;
    expect(out.filter((r) => r.ok)).toHaveLength(1);
    expect(mem.t.signkey).toHaveLength(1);
  });
});

describe('A35: the line with the version and the key', () => {
  it('missing, changed, repeated or of another version: refused', async () => {
    await enter(account, { root });
    const key = await K.signInKeyFromRoot(root), line = await K.keyResource(key.publicKey);
    for (const resources of [undefined, [], [line.replace(':v1:', ':v2:')], [line.replace('65', '44')], [line, line], [line, line.slice(0, -1) + (line.endsWith('0') ? '1' : '0')], ['https://ledgerchat.org']]) {
      expect(await enter(account, { root, build: (f) => build({ ...f, resources }) }), String(resources)).toMatchObject({ ok: false, detail: 'PQ_INVALID' });
    }
    expect((await enter(account, { root, build: (f) => build({ ...f, resources: ['https://ledgerchat.org', line] }) })).ok).toBe(true);
    for (const v of [0, 2, '1', undefined]) expect(await enter(account, { root, b: browser((x) => ({ ...x, pq: { ...x.pq, v } })) })).toMatchObject({ ok: false, detail: 'PQ_INVALID' });
  });
  it('anything that is not a proof is not one', async () => {
    const m = 'x', r = ['urn:hl:signin:v1:ml-dsa-65:00'];
    for (const p of [null, undefined, 1, 'x', [], {}, { v: 1 }, { v: 1, key: 'A'.repeat(2603), sig: 'A'.repeat(4412) }, { v: 1, key: 'A'.repeat(1e6), sig: '' }]) expect(await K.provenKey(p, m, r)).toBeNull();
    const store = { find: async () => null, add: async () => true };
    // A text that is not the one the classical check rebuilt is not what was signed.
    const k = await K.signInKeyFromRoot(root), line = await K.keyResource(k.publicKey), proof = await K.signInProof(k, 'canonical');
    const ask = (message: unknown) => checkSignIn({ mode: 'require', wallet, message, canonical: 'canonical', resources: [line], proof }, store);
    expect(await ask('canonical')).toMatchObject({ ok: true, hybrid: true, remember: proof.key });
    expect(await ask('canonical ')).toEqual({ ok: true, hybrid: false });
  });
});
