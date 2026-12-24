/**
 * app/api/personhood/document: off by default, one request for one account and one attempt, and nothing of the
 * document in an answer, a log, the database or Redis.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHash, randomBytes } from 'node:crypto';
import { NextRequest } from 'next/server';
import { ANNA, Chip, Country, dg1Of, ec, rootsOf, rsa, td3, type Holder } from '@/test/helpers/document-maker';
import { PersonhoodDb } from '@/test/helpers/personhood-db';

const mem = new PersonhoodDb();
(globalThis as any).prisma = mem.client();
const session = { wallet: null as string | null };
const redis = { store: [] as unknown[][], get: vi.fn(async () => null as string | null), incr: vi.fn(), expire: vi.fn(), hincrby: vi.fn(), mget: vi.fn(async () => []) };
const trust = { roots: { roots: [], revoked: new Set() } as any };
vi.mock('@/lib/security/resolveCaller', () => ({ resolveVerifiedCaller: async () => session.wallet }));
vi.mock('@/lib/security/signInLimit', () => ({ signInLimited: async () => 0 }));
vi.mock('@/lib/redis/client', () => ({ redisClient: redis }));
vi.mock('@/lib/document/roots', async (real) => ({ ...(await real<object>()), documentRoots: () => trust.roots }));

const { POST: ask } = await import('@/app/api/personhood/document/challenge/route');
const { POST: send } = await import('@/app/api/personhood/document/verify/route');
const { readSealKey } = await import('@/lib/document/seal-key');
const { sealReading } = await import('@/lib/document/reading');
const { chipMode, zkpassportOpenToNew, chipAcceptsLegacy } = await import('@/lib/document/config');
const { consumeChallenge, createChallenge, bindPerson } = await import('@/lib/personhood/store');
const { getXWing } = await import('@/lib/crypto/pq-envelope/runtime');

const A = '0x' + 'a'.repeat(40), B = '0x' + 'b'.repeat(40);
const soon = new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10);
const sealValue = (expires = soon) => { const b = randomBytes(64); b[0] = 1; return `v1.${expires}.${b.toString('base64url')}`; };
const VALUE = sealValue();
const key = (await readSealKey(VALUE, new Date()))!;
const known = [{ id: key.id, pub: Buffer.from(key.pub).toString('base64url'), expires: key.expires }];

const expiry = `${String(new Date().getUTCFullYear() + 5).slice(2)}0101`;
const HOLDER: Holder = { ...ANNA, expiry };
const spain = new Country('ES');
const old = new Country('FR', { key: rsa(4096), hash: 'sha256' }, { key: ec('prime256v1'), hash: 'sha256' });

const request = (path: string, body: unknown, cookie = '') => new NextRequest(`https://ledgerchat.org/api/personhood/document/${path}`, { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body), headers: { cookie } });
async function challenge(wallet = A) {
  session.wallet = wallet;
  const res = await ask(request('challenge', {}));
  return { status: res.status, body: res.status === 404 ? null : await res.json(), cookie: res.headers.get('set-cookie') ?? '' };
}
function document(h: Holder, challengeHex: string, o: { country?: Country; chip?: Chip | null } = {}) {
  const chip = o.chip === undefined ? new Chip() : o.chip;
  const dg1 = dg1Of(td3(h)), dg15 = chip?.dg15() ?? null;
  const sod = (o.country ?? spain).sod({ 1: dg1, 2: randomBytes(64), ...(dg15 ? { 15: dg15 } : {}) });
  return { sod, dg1, dg14: null, dg15, chipSignature: chip ? chip.answer(Buffer.from(challengeHex, 'hex')) : null };
}
async function run(h: Holder, o: { wallet?: string; country?: Country; chip?: Chip | null; sealedFor?: string } = {}) {
  const wallet = o.wallet ?? A;
  const c = await challenge(wallet);
  if (c.status !== 200) return { status: c.status, body: c.body, sealed: null, nonce: '' };
  const sealed = await sealReading(document(h, c.body.challenge, o), { offered: c.body.key, known, nonce: c.body.nonce, wallet: o.sealedFor ?? wallet, now: new Date() });
  const res = await send(request('verify', sealed, `hl_doc_nonce=${c.body.nonce}`));
  return { status: res.status, body: await res.json(), sealed, nonce: c.body.nonce as string, res };
}

const said: string[] = [];
beforeEach(() => {
  mem.reset();
  said.length = 0;
  for (const m of ['log', 'info', 'warn', 'error', 'debug'] as const) vi.spyOn(console, m).mockImplementation((...a: unknown[]) => { said.push(a.map((x) => (x instanceof Error ? `${x.message} ${x.stack}` : JSON.stringify(x))).join(' ')); });
  for (const f of [redis.get, redis.incr, redis.expire, redis.hincrby]) f.mockClear();
  trust.roots = rootsOf(spain, old);
  vi.stubEnv('PERSONHOOD_ID_SECRET', 'test-only-secret-with-32-characters!');
  vi.stubEnv('JWT_SECRET', 'b'.repeat(48));
  vi.stubEnv('DOCUMENT_SEAL_KEY', VALUE);
  vi.stubEnv('PERSONHOOD_CHIP', 'on');
  vi.stubEnv('PERSONHOOD_DAILY_NEW_MAX', '');
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllEnvs(); });

describe('off, as it is delivered', () => {
  it('both routes answer 404 without looking at anything', async () => {
    for (const v of ['', 'off', 'true', '1', 'yes', 'ON!']) {
      vi.stubEnv('PERSONHOOD_CHIP', v);
      session.wallet = A;
      expect((await ask(request('challenge', {}))).status, v).toBe(404);
      expect((await send(request('verify', {}))).status, v).toBe(404);
    }
    expect(mem.t.challenge).toHaveLength(0);
  });
  it('the words that mean something, and what they default to', () => {
    expect(['', 'off', 'shadow', 'recheck', ' ON ', 'open'].map((v) => chipMode(v))).toEqual(['off', 'off', 'shadow', 'recheck', 'on', 'off']);
    expect([chipAcceptsLegacy(''), chipAcceptsLegacy('true'), chipAcceptsLegacy('on')]).toEqual([false, false, true]);
    expect([zkpassportOpenToNew(''), zkpassportOpenToNew('off'), zkpassportOpenToNew('false')]).toEqual([true, false, false]);
  });
  it('the list of countries and the list of server keys are empty in the repository', async () => {
    const roots = (await import('@/deployments/document-roots.json')).default, keys = (await import('@/deployments/document-seal-keys.json')).default;
    expect([roots.roots, keys.keys]).toEqual([[], []]);
    trust.roots = rootsOf();
    expect(await challenge()).toMatchObject({ status: 503, body: { code: 'NOT_CONFIGURED' } });
  });
});

describe('who may ask', () => {
  it('nobody signed out, and in "recheck" only an account that is verified', async () => {
    session.wallet = null;
    expect((await ask(request('challenge', {}))).status).toBe(401);
    vi.stubEnv('PERSONHOOD_CHIP', 'recheck');
    expect(await challenge()).toMatchObject({ status: 403, body: { code: 'NOT_VERIFIED' } });
  });
  it('the request is tied to the browser: HttpOnly, SameSite strict, only for these routes', async () => {
    const c = await challenge();
    expect(c.cookie).toMatch(/hl_doc_nonce=hld1-[0-9a-f]{32}/);
    expect(c.cookie).toMatch(/Path=\/api\/personhood\/document/i);
    expect(c.cookie).toMatch(/HttpOnly/i);
    expect(c.cookie).toMatch(/SameSite=strict/i);
    expect(c.body.challenge).toMatch(/^[0-9a-f]{16}$/);
  });
  it('a server key past its last day is no key, also when it expired after it was read', async () => {
    const past = sealValue('2026-01-01');
    expect(await readSealKey(past, new Date('2025-12-01'))).not.toBeNull();
    expect(await readSealKey(past, new Date('2026-01-01T00:00:00Z'))).toBeNull();
    const { documentSealKey } = await import('@/lib/document/seal-key');
    vi.stubEnv('DOCUMENT_SEAL_KEY', past);
    expect(await documentSealKey(new Date('2025-12-01'))).not.toBeNull();
    expect(await documentSealKey(new Date('2026-01-02'))).toBeNull();
  });
  it('without a server key, or with one past its last day, nothing is read', async () => {
    for (const v of ['', 'v1.2020-01-01.' + 'A'.repeat(86), VALUE.slice(0, -1), sealValue('2026-01-01')]) {
      vi.stubEnv('DOCUMENT_SEAL_KEY', v);
      expect((await challenge()).status, v).toBe(503);
    }
  });
});

describe('a document that is right', () => {
  it('opens one account, without gold tick, and leaves only keyed fingerprints', async () => {
    const r = await run(HOLDER);
    expect(r).toMatchObject({ status: 200, body: { verified: true, already: false, level: 'strong' } });
    expect(mem.t.binding).toMatchObject([{ wallet: A, method: 'chip', facematch: false, displayName: null }]);
    expect(mem.t.chip).toMatchObject([{ wallet: A, level: 'strong', algorithms: 'ec384,rsa3072,chip-rsa1024' }]);
    const { documentKeyV2 } = await import('@/lib/personhood/keys');
    const v2 = documentKeyV2(Buffer.from('test-only-secret-with-32-characters!'), { issuer: 'ESP', kind: 'P', number: HOLDER.number });
    expect(mem.t.document).toMatchObject([{ wallet: A, docKey: v2 }]);
    expect(redis.incr).toHaveBeenCalledTimes(1);
    const again = await run(HOLDER);
    expect(again).toMatchObject({ status: 200, body: { already: true } });
    expect(redis.incr).toHaveBeenCalledTimes(1); // not a new person
    expect(await run(HOLDER, { wallet: B })).toMatchObject({ status: 409, body: { code: expect.stringMatching(/DOCUMENT_TAKEN|PERSON_TAKEN/) } });
  });
  it('"recheck": a verified account keeps its face check and its full pass', async () => {
    vi.stubEnv('PERSONHOOD_CHIP', 'on');
    const first = await run(HOLDER);
    expect(first.status).toBe(200);
    Object.assign(mem.t.binding[0], { method: 'zkpassport', facematch: true });
    vi.stubEnv('PERSONHOOD_CHIP', 'recheck');
    const r = await run(HOLDER);
    expect(r).toMatchObject({ status: 200, body: { verified: true, already: true } });
    expect(mem.t.binding[0]).toMatchObject({ method: 'zkpassport', facematch: true });
    const { verifyPersonhoodPass } = await import('@/lib/personhood/pass');
    const pass = (res: Response) => /hl_person_pass=([^;]+)/.exec(res.headers.get('set-cookie') ?? '')?.[1];
    const secret = new TextEncoder().encode('b'.repeat(48));
    expect(await verifyPersonhoodPass(pass(r.res!), A, secret)).toBe(true);
    expect(await verifyPersonhoodPass(pass(first.res!), A, secret)).toBe(false);
  });
  it('an account with a chip alone can go on to the face check of ZKPassport, instead of being told it is done', async () => {
    const { POST } = await import('@/app/api/personhood/challenge/route');
    const zk = async () => (await POST(new NextRequest('https://ledgerchat.org/api/personhood/challenge', { method: 'POST', body: '{}' }))).json();
    await run(HOLDER);
    expect(await zk()).toMatchObject({ verified: false, nonce: expect.stringMatching(/^hlp1-/) });
    Object.assign(mem.t.binding[0], { method: 'zkpassport', facematch: true });
    expect(await zk()).toMatchObject({ verified: true });
  });
  it('a request made while new accounts were open is no use once they are not', async () => {
    const c = await challenge(A);
    const sealed = await sealReading(document(HOLDER, c.body.challenge), { offered: key.id, known, nonce: c.body.nonce, wallet: A, now: new Date() });
    vi.stubEnv('PERSONHOOD_CHIP', 'recheck');
    expect(await (await send(request('verify', sealed, `hl_doc_nonce=${c.body.nonce}`))).json()).toMatchObject({ verified: false, code: 'NOT_VERIFIED' });
    expect(mem.t.binding).toHaveLength(0);
  });
  it('the brake of an incident stops new people here too, and nobody who is verified', async () => {
    vi.stubEnv('PERSONHOOD_DAILY_NEW_MAX', '0');
    expect(await run(HOLDER)).toMatchObject({ status: 429, body: { code: 'NEW_PAUSED' } });
    expect(mem.t.binding).toHaveLength(0);
    vi.stubEnv('PERSONHOOD_DAILY_NEW_MAX', '');
    await run(HOLDER);
    vi.stubEnv('PERSONHOOD_DAILY_NEW_MAX', '0');
    expect((await run(HOLDER)).status).toBe(200);
  });
});

describe('a document that is not enough', () => {
  it('a copy of its data (no proof of the chip) is refused in every mode', async () => {
    for (const mode of ['recheck', 'on']) {
      vi.stubEnv('PERSONHOOD_CHIP', mode);
      if (mode === 'recheck') await bindPerson(A, 'd'.repeat(64), null, 'X');
      expect(await run(HOLDER, { chip: null })).toMatchObject({ status: 400, body: { code: 'CHIP_UNPROVEN' } });
    }
  });
  it('a 256-bit curve or RSA-2048 only when the operator says so', async () => {
    expect(await run({ ...HOLDER, issuer: 'FRA' }, { country: old })).toMatchObject({ status: 400, body: { code: 'LEVEL_LOW' } });
    vi.stubEnv('PERSONHOOD_CHIP_LEGACY', 'on');
    expect(await run({ ...HOLDER, issuer: 'FRA' }, { country: old })).toMatchObject({ status: 200, body: { level: 'legacy' } });
  });
  it('a country that is not on the list', async () => {
    expect(await run(HOLDER, { country: new Country('ES') })).toMatchObject({ status: 400, body: { code: 'UNTRUSTED_SIGNER' } });
  });
});

describe('A20: an answer is for one request and one account', () => {
  it('sent again, from another browser, or by another account: refused', async () => {
    const r = await run(HOLDER);
    session.wallet = A;
    expect(await (await send(request('verify', r.sealed, `hl_doc_nonce=${r.nonce}`))).json()).toMatchObject({ code: 'REQUEST_EXPIRED' });
    mem.reset();
    const c = await challenge(A);
    const sealed = await sealReading(document(HOLDER, c.body.challenge), { offered: key.id, known, nonce: c.body.nonce, wallet: A, now: new Date() });
    expect(await (await send(request('verify', sealed))).json()).toMatchObject({ code: 'REQUEST_EXPIRED' });
    session.wallet = B;
    expect(await (await send(request('verify', sealed, `hl_doc_nonce=${c.body.nonce}`))).json()).toMatchObject({ code: 'WRONG_ACCOUNT' });
    session.wallet = A; // that attempt used it up
    expect(await (await send(request('verify', sealed, `hl_doc_nonce=${c.body.nonce}`))).json()).toMatchObject({ code: 'REQUEST_EXPIRED' });
    expect(mem.t.binding).toHaveLength(0);
  });
  it('ten at once: one is looked at', async () => {
    const c = await challenge(A);
    const sealed = await sealReading(document(HOLDER, c.body.challenge), { offered: key.id, known, nonce: c.body.nonce, wallet: A, now: new Date() });
    const all = await Promise.all(Array.from({ length: 10 }, async () => (await send(request('verify', sealed, `hl_doc_nonce=${c.body.nonce}`))).status));
    expect(all.filter((s) => s === 200)).toHaveLength(1);
  });
  it('the chip signed the challenge of another request', async () => {
    const first = await challenge(A), second = await challenge(A);
    const sealed = await sealReading(document(HOLDER, first.body.challenge), { offered: key.id, known, nonce: second.body.nonce, wallet: A, now: new Date() });
    expect(await (await send(request('verify', sealed, `hl_doc_nonce=${second.body.nonce}`))).json()).toMatchObject({ code: 'CHIP_SIGNATURE' });
  });
  it('a request for ZKPassport is not one for a document, nor the other way round, and neither cancels the other', async () => {
    const z = await createChallenge(A), d = await createChallenge(A, 'hld1');
    expect(mem.t.challenge.map((r) => r.nonce)).toEqual([z.nonce, d.nonce]);
    expect([await consumeChallenge(z.nonce, 'hld1'), await consumeChallenge(d.nonce)]).toEqual([null, null]);
    expect((await consumeChallenge(z.nonce))?.wallet).toBe(A);
    expect((await consumeChallenge(d.nonce, 'hld1'))?.wallet).toBe(A);
  });
});

describe('the reading, sealed', () => {
  const doc = () => document(HOLDER, '00'.repeat(8));
  const to = (o = {}) => ({ offered: key.id, known, nonce: 'hld1-' + '0'.repeat(32), wallet: A, now: new Date(), ...o });
  it('the app seals only to a key it already had, in date and whole', async () => {
    const other = (await readSealKey(sealValue(), new Date()))!;
    const pub = Buffer.from(other.pub).toString('base64url');
    await expect(sealReading(doc(), to({ offered: other.id }))).rejects.toThrow('UNKNOWN_SERVER_KEY');
    await expect(sealReading(doc(), to({ known: [{ ...known[0], pub }] }))).rejects.toThrow('UNKNOWN_SERVER_KEY');
    await expect(sealReading(doc(), to({ known: [{ ...known[0], expires: '2026-01-01' }] }))).rejects.toThrow('UNKNOWN_SERVER_KEY');
  });
  it('its length does not tell one country from another', async () => {
    const small = await sealReading(doc(), to()), big = await sealReading(document({ ...HOLDER, issuer: 'FRA' }, '00'.repeat(8), { country: old, chip: null }), to());
    expect(small.ct.length).toBe(big.ct.length);
  });
  it('one changed character anywhere, another account, another server key: not opened', async () => {
    const c = await challenge(A);
    const good = await sealReading(document(HOLDER, c.body.challenge), to({ nonce: c.body.nonce }));
    const { openReading } = await import('@/lib/document/reading');
    await expect(openReading(good, key.pair, key.id, A)).resolves.toBeTruthy();
    const flip = (s: string, i: number) => s.slice(0, i) + (s[i] === 'A' ? 'B' : 'A') + s.slice(i + 1);
    for (const k of ['enc', 'iv', 'ct'] as const) for (const i of [2, Math.floor(good[k].length / 2), good[k].length - 3]) {
      await expect(openReading({ ...good, [k]: flip(good[k], i) }, key.pair, key.id, A), `${k} ${i}`).rejects.toThrow('BAD_READING');
    }
    await expect(openReading({ ...good, nonce: 'hld1-' + '1'.repeat(32) }, key.pair, key.id, A)).rejects.toThrow('BAD_READING');
    await expect(openReading(good, key.pair, key.id, B)).rejects.toThrow('BAD_READING');
    const other = (await readSealKey(sealValue(), new Date()))!;
    await expect(openReading(good, other.pair, other.id, A)).rejects.toThrow('BAD_READING');
    await expect(openReading({ ...good, key: other.id }, other.pair, other.id, A)).rejects.toThrow('BAD_READING');
    expect(await run(HOLDER, { sealedFor: B })).toMatchObject({ status: 400, body: { code: 'BAD_READING' } });
  });
  it('the server key is what the variable says, on both halves', async () => {
    const b = Buffer.from(VALUE.split('.')[2], 'base64url');
    expect(Buffer.from(key.pub.subarray(65)).equals(Buffer.from(getXWing().keygen(new Uint8Array(b.subarray(32))).publicKey))).toBe(true);
    expect(key.id).toBe(createHash('sha256').update(key.pub).digest('hex'));
    expect(await readSealKey(`v1.${soon}.${Buffer.alloc(64).toString('base64url')}`, new Date())).toBeNull(); // zero is not a key
  });
  it('a body that is too long, or not one of ours', async () => {
    const c = await challenge(A);
    for (const body of ['', '{}', 'x', '[]', 'null', JSON.stringify({ v: 2, nonce: c.body.nonce, key: '', enc: '', iv: '', ct: '' }), 'a'.repeat(200_000), JSON.stringify({ v: 1, nonce: c.body.nonce, key: '', enc: '', iv: '', ct: 'a'.repeat(200_000) })]) {
      expect((await send(request('verify', body, `hl_doc_nonce=${c.body.nonce}`))).status).toBe(400);
    }
    expect(mem.t.challenge.find((r) => r.nonce === c.body.nonce)?.usedAt).toBeNull(); // none of them spent the request
  });
});

describe('shadow', () => {
  it('says what it would have said, counts it, and grants nothing', async () => {
    vi.stubEnv('PERSONHOOD_CHIP', 'shadow');
    const r = await run(HOLDER);
    expect(r.body).toEqual({ verified: false, shadow: true, code: 'OK', level: 'strong', known: 'no' });
    expect(r.res!.headers.get('set-cookie')).not.toContain('hl_person_pass=');
    expect(mem.t.binding.length + mem.t.document.length + mem.t.chip.length).toBe(0);
    expect(await run(HOLDER, { chip: null })).toMatchObject({ body: { verified: false, code: 'CHIP_UNPROVEN' } });
    expect(redis.hincrby.mock.calls.map((c) => c[1])).toEqual(['ok:strong:new', 'CHIP_UNPROVEN']);
    expect(redis.hincrby.mock.calls[0][0]).toMatch(/^doc:shadow:\d{6}$/);
  });
  it('never says that somebody else holds this document, and counts it', async () => {
    await run(HOLDER, { wallet: B });
    vi.stubEnv('PERSONHOOD_CHIP', 'shadow');
    const r = await run(HOLDER, { wallet: A });
    expect(r.body).toMatchObject({ verified: false, known: 'no' });
    expect(redis.hincrby.mock.calls[0][1]).toBe('ok:strong:other');
  });
});

describe('A24: ZKPassport closed to new people', () => {
  it('the switch is asked before anybody new is counted or kept, and nobody verified is stopped', async () => {
    const src = (await import('node:fs')).readFileSync('app/api/personhood/verify/route.ts', 'utf8');
    expect(src).toMatch(/if \(isNew\) \{[^}]*if \(!zkpassportOpenToNew\(\)\) return fail\(429, 'NEW_PAUSED'\);/);
    expect(src.indexOf('zkpassportOpenToNew()')).toBeLessThan(src.indexOf('await markVerified('));
  });
});

describe('T8: nothing of the document comes out', () => {
  it('not in an answer, a log, the database or Redis, when it goes well and when it fails', async () => {
    const answers: unknown[] = [];
    const chip = new Chip();
    for (const mode of ['on', 'shadow', 'recheck']) {
      vi.stubEnv('PERSONHOOD_CHIP', mode);
      for (const o of [{}, { chip: null }, { chip }, { country: old }, { country: new Country('ES') }, { sealedFor: B }]) answers.push((await run(HOLDER, o)).body);
      answers.push((await run({ ...HOLDER, expiry: '200101' })).body);
    }
    // The database stops half way.
    vi.stubEnv('PERSONHOOD_CHIP', 'on');
    const c = await challenge(A);
    const sealed = await sealReading(document(HOLDER, c.body.challenge), { offered: key.id, known, nonce: c.body.nonce, wallet: A, now: new Date() });
    const find = (globalThis as any).prisma.personhoodBinding.findUnique;
    (globalThis as any).prisma.personhoodBinding.findUnique = async () => { throw new Error(`could not look up ${HOLDER.surname} ${HOLDER.number}`); };
    const down = await send(request('verify', sealed, `hl_doc_nonce=${c.body.nonce}`));
    (globalThis as any).prisma.personhoodBinding.findUnique = find;
    expect(down.status).toBe(503);
    answers.push(await down.json());
    expect(said.join()).toContain('could not be finished');

    const all = JSON.stringify([answers, said, mem.t, redis.hincrby.mock.calls, redis.incr.mock.calls]);
    const dg1 = dg1Of(td3(HOLDER));
    for (const secret of [HOLDER.surname, 'ANNA', 'MARIA', HOLDER.number, HOLDER.birth, '1974', expiry, 'ESP', dg1.toString('base64').slice(8, 40), dg1.toString('hex').slice(16, 60)]) {
      expect(all.toUpperCase().includes(secret.toUpperCase()), secret).toBe(false);
    }
    expect(answers.length).toBeGreaterThan(20);
  });
});
