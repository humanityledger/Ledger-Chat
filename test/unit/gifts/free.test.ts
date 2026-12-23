/** The first edition of the gifts: free, kept by Ledger Chat, with the rules of the contract (lib/gifts/free.ts, 23 Dec 2026). */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest, NextResponse } from 'next/server';
import { memoryGifts } from '../../helpers/gifts-db';
import { giftId, GIFTS } from '@/lib/gifts/catalogue';
import { FREE_A_DAY, SOMEBODY, freeNumbers, freeOf, giveFree, historyOfFree, lookFree, passFree, showFree } from '@/lib/gifts/free';

const who = (n: number): string => `0x${n.toString(16).padStart(40, '0')}`, ANA = who(0xa1), BOB = who(0xb2), EVE = who(0xe5), NOBODY = who(0);
const gift = (symbol = 0, finish = 0, series = 0): string => giftId({ gift: series, finish, backdrop: 3, symbol }).toString(), blocked = async (): Promise<boolean> => false;
let db: ReturnType<typeof memoryGifts>; beforeEach(() => { db = memoryGifts(); });
const code = async (p: Promise<unknown>): Promise<string> => p.then(() => 'ok', (e: { code?: string }) => e.code ?? 'error');

describe('giving', () => {
  it('is theirs, with its number and its history', async () => {
    await giveFree(db, { me: ANA, to: BOB, gift: gift(), blocked }); const [v] = await lookFree(db, BOB, [gift()]);
    expect(v).toMatchObject({ owner: BOB, giver: ANA, serial: 1, turn: 0, shown: false, modelIssued: 1, modelCap: GIFTS[0].finishes[0].cap }); expect(await historyOfFree(db, ANA, gift())).toEqual([{ who: BOB, at: expect.any(Number) }]);
  });
  it('asked twice, it is given once: an answer lost on the way costs nothing', async () => { for (let i = 0; i < 3; i++) await giveFree(db, { me: ANA, to: BOB, gift: gift(), blocked }); expect(db.rows).toHaveLength(1); expect((await freeNumbers(db, ANA)).left).toBe(FREE_A_DAY - 1); });
  it('two alike cannot exist, not even at the same time', async () => { const r = await Promise.all([ANA, BOB, EVE].map((me) => code(giveFree(db, { me, to: who(9), gift: gift(), blocked })))); expect(r.sort()).toEqual(['TAKEN', 'TAKEN', 'ok']); });
  it('many at once get different numbers', async () => { await Promise.all(Array.from({ length: 6 }, (_, i) => giveFree(db, { me: who(100 + i), to: BOB, gift: gift(i), blocked }))); expect(db.rows.map((r) => r.serial).sort()).toEqual([1, 2, 3, 4, 5, 6]); });
  it('a finish runs out', async () => { const cap = GIFTS[4].finishes[5].cap; for (let i = 0; i < cap; i++) await giveFree(db, { me: who(200 + i), to: BOB, gift: gift(i, 5, 4), blocked }); expect(await code(giveFree(db, { me: ANA, to: BOB, gift: gift(20, 5, 4), blocked }))).toBe('SOLD_OUT'); expect(db.rows).toHaveLength(cap); });
  it('a few a day', async () => { const now = new Date('2026-12-23T10:00:00Z'); for (let i = 0; i < FREE_A_DAY; i++) await giveFree(db, { me: ANA, to: BOB, gift: gift(i), blocked, now }); expect(await code(giveFree(db, { me: ANA, to: BOB, gift: gift(9), blocked, now }))).toBe('DAILY'); expect(await code(giveFree(db, { me: ANA, to: BOB, gift: gift(9), blocked, now: new Date(now.getTime() + 86_400_001) }))).toBe('ok'); });
  it('a few a day, also when they are all sent at the same moment (AT-006)', async () => {
    // The database lets one giver through at a time (pg_advisory_xact_lock); here a queue does.
    const real = db.$transaction.bind(db), locks: unknown[][] = []; let line: Promise<unknown> = Promise.resolve();
    db.$transaction = ((f: (tx: never) => Promise<unknown>) => { const mine = line.then(() => real(((tx: object) => f({ ...tx, $executeRaw: async (_q: TemplateStringsArray, ...v: unknown[]) => { locks.push(v); return 1; } } as never)) as never)); line = mine.catch(() => {}); return mine; }) as never;
    const r = await Promise.all(Array.from({ length: 12 }, (_, i) => code(giveFree(db, { me: ANA, to: BOB, gift: gift(i % 6, 0, i < 6 ? 0 : 1), blocked }))));
    expect(r.filter((x) => x === 'ok')).toHaveLength(FREE_A_DAY); expect(db.rows).toHaveLength(FREE_A_DAY); expect(locks).toContainEqual([`free-gift:${ANA}`]);
  });
  it('not to yourself, not where there is a block, not one that does not exist', async () => { expect(await code(giveFree(db, { me: ANA, to: ANA, gift: gift(), blocked }))).toBe('CHANGED'); expect(await code(giveFree(db, { me: ANA, to: BOB, gift: gift(), blocked: async () => true }))).toBe('BLOCKED'); for (const bad of ['1', '', '-5', '99999999999999999999']) expect(await code(giveFree(db, { me: ANA, to: BOB, gift: bad, blocked }))).toBe('CHANGED'); expect(db.rows).toHaveLength(0); });
});

describe('what each person sees', () => {
  beforeEach(async () => { await giveFree(db, { me: ANA, to: BOB, gift: gift(), blocked }); });
  it('a stranger only knows that it is taken, until its owner shows it', async () => {
    expect((await lookFree(db, EVE, [gift()]))[0]).toMatchObject({ owner: SOMEBODY, giver: NOBODY, serial: 0, at: 0 }); expect(await historyOfFree(db, EVE, gift())).toEqual([]); expect(await freeOf(db, EVE, BOB)).toEqual({ ids: [], total: 0, sealed: [] }); expect((await freeOf(db, BOB, BOB)).total).toBe(1);
    await showFree(db, { me: BOB, gift: gift(), shown: true }); expect(await freeOf(db, EVE, BOB)).toEqual({ ids: [gift()], total: 1, sealed: [] }); expect((await lookFree(db, EVE, [gift()]))[0]).toMatchObject({ owner: BOB, giver: ANA, serial: 1 });
    await showFree(db, { me: BOB, gift: gift(), shown: false }); expect((await freeOf(db, EVE, BOB)).total).toBe(0);
  });
  it('whoever gave it sees it on their profile while it is wrapped, every one and not only the first; once opened, its owner decides', async () => {
    await giveFree(db, { me: ANA, to: BOB, gift: gift(1), blocked }); await showFree(db, { me: BOB, gift: gift(), shown: true });
    expect(await freeOf(db, ANA, BOB)).toEqual({ ids: expect.arrayContaining([gift(), gift(1)]), total: 2, sealed: [] }); expect((await freeOf(db, EVE, BOB)).ids).toEqual([gift()]);
    await showFree(db, { me: BOB, gift: gift(1), shown: false }); expect((await freeOf(db, ANA, BOB)).ids).toEqual([gift()]);
    await showFree(db, { me: BOB, gift: gift(), shown: false }); await passFree(db, { me: BOB, to: EVE, gift: gift(), blocked }); expect((await freeOf(db, ANA, EVE)).total).toBe(0);
  });
  it('its owner sees it wrapped until opening it, once, and wrapped again for whoever gets it next', async () => { expect((await freeOf(db, BOB, BOB)).sealed).toEqual([gift()]); await showFree(db, { me: BOB, gift: gift(), shown: true }); await showFree(db, { me: BOB, gift: gift(), shown: false }); expect((await freeOf(db, BOB, BOB)).sealed).toEqual([]); await passFree(db, { me: BOB, to: EVE, gift: gift(), blocked }); expect((await freeOf(db, EVE, EVE)).sealed).toEqual([gift()]); });
  it('only its owner shows it or passes it on', async () => { expect(await code(showFree(db, { me: ANA, gift: gift(), shown: true }))).toBe('CHANGED'); expect(await code(passFree(db, { me: ANA, to: EVE, gift: gift(), blocked }))).toBe('CHANGED'); });
  it('passed on, it leaves the profile, keeps who gave it first and everybody who had it', async () => {
    await showFree(db, { me: BOB, gift: gift(), shown: true }); await passFree(db, { me: BOB, to: EVE, gift: gift(), blocked }); expect((await lookFree(db, EVE, [gift()]))[0]).toMatchObject({ owner: EVE, giver: ANA, turn: 1, shown: false }); expect((await historyOfFree(db, EVE, gift())).map((h) => h.who)).toEqual([BOB, EVE]);
    // Bob still sees where it went: his message to Eve is in his chat
    expect((await lookFree(db, BOB, [gift()]))[0].owner).toBe(EVE); expect(await code(passFree(db, { me: BOB, to: ANA, gift: gift(), blocked }))).toBe('CHANGED');
  });
  it('passed on twice at once, it goes to one', async () => { const r = await Promise.all([code(passFree(db, { me: BOB, to: EVE, gift: gift(), blocked })), code(passFree(db, { me: BOB, to: ANA, gift: gift(), blocked }))]); expect(r.sort()).toEqual(['CHANGED', 'ok']); });
  it('an account that was deleted has no address in it', async () => { db.rows[0].giverAddress = 'deleted-account'; expect((await lookFree(db, BOB, [gift()]))[0].giver).toBe(NOBODY); });
});

const wallet = vi.fn(), limit = vi.fn(), isBlocked = vi.fn();
vi.mock('@/lib/security/requireWallet', () => ({ requireWallet: (...a: unknown[]) => wallet(...a) }));
vi.mock('@/lib/security/rateLimiter', () => ({ checkRateLimit: (...a: unknown[]) => limit(...a), getClientIP: () => '1.1.1.1' }));
vi.mock('@/lib/chat/blockFirewall', async (real) => ({ ...(await real<object>()), isMutuallyBlocked: (...a: unknown[]) => isBlocked(...a) }));
vi.mock('@/lib/prisma', () => ({ prisma: new Proxy({}, { get: (_t, k) => (db as unknown as Record<string | symbol, unknown>)[k] }) }));
const { GET, POST } = await import('@/app/api/gifts/free/route');
const ask = (q: string) => GET(new NextRequest(`https://ledgerchat.org/api/gifts/free?${q}`)), send = (body: unknown) => POST(new NextRequest('https://ledgerchat.org/api/gifts/free', { method: 'POST', body: JSON.stringify(body) }));

describe('the route', () => {
  beforeEach(() => { vi.resetAllMocks(); wallet.mockResolvedValue({ walletAddress: ANA }); limit.mockResolvedValue({ allowed: true }); isBlocked.mockResolvedValue(false); delete process.env.GIFTS_FREE_OFF; });
  it('gives in the name of the session, whatever the request says', async () => { expect((await send({ kind: 'give', gift: gift(), to: BOB, me: EVE, from: EVE })).status).toBe(200); expect(db.rows[0].giverAddress).toBe(ANA); });
  it('nobody signed out, neither to look nor to give', async () => { wallet.mockResolvedValue({ errorResponse: NextResponse.json({}, { status: 401 }) }); expect((await send({ kind: 'give', gift: gift(), to: BOB })).status).toBe(401); expect((await ask('of=' + BOB)).status).toBe(401); expect(db.rows).toHaveLength(0); });
  it('has limits, a switch, and says what is wrong', async () => {
    limit.mockResolvedValue({ allowed: false }); expect((await send({ kind: 'give', gift: gift(), to: BOB })).status).toBe(429); limit.mockResolvedValue({ allowed: true });
    process.env.GIFTS_FREE_OFF = '1'; expect((await send({ kind: 'give', gift: gift(), to: BOB })).status).toBe(503); expect((await ask('')).status).toBe(200); delete process.env.GIFTS_FREE_OFF;
    for (const bad of [null, {}, { kind: 'give', gift: gift() }, { kind: 'give', gift: gift(), to: 'x' }, { kind: 'show', gift: gift(), shown: 'yes' }, { kind: 'buy', gift: gift(), to: BOB }]) expect((await send(bad)).status).toBe(400);
    isBlocked.mockResolvedValue(true); const r = await send({ kind: 'give', gift: gift(), to: BOB }); expect(r.status).toBe(409); expect(await r.json()).toEqual({ error: 'BLOCKED' });
  });
  it('looks, lists and tells the history', async () => { await send({ kind: 'give', gift: gift(), to: BOB }); expect((await (await ask('ids=' + gift() + ',nonsense')).json()).gifts).toHaveLength(1); expect((await (await ask('history=' + gift())).json()).hands).toHaveLength(1); expect(await (await ask('of=' + BOB)).json()).toEqual({ ids: [gift()], total: 1, sealed: [] }); expect(await (await ask('')).json()).toEqual({ given: 1, left: 2 }); expect((await ask('of=x')).status).toBe(400); });
  it('an error of the database says nothing of the database', async () => { const quiet = vi.spyOn(console, 'error').mockImplementation(() => {}); db.freeGift.findMany = async () => { throw new Error('password=secret'); }; const r = await ask('ids=' + gift()); expect(r.status).toBe(503); expect(await r.text()).not.toContain('secret'); quiet.mockRestore(); });
});
