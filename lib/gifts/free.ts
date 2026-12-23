/**
 * lib/gifts/free.ts (server): the first edition of the gifts (23 Dec 2026). It is free, and Ledger Chat keeps it in
 * its database until the contract is open. The rules are the ones of the contract: two alike cannot exist, each
 * finish has a fixed quantity, only its owner passes it on, and its whole history stays.
 *
 * What makes them hold is the database, not this code: the number is the primary key, and the serials are unique, so
 * two people giving the same one at once end with one gift and one refusal.
 */
import { GIFTS, giftParts, readGiftId, seriesCap } from './catalogue';
import type { GiftErrorCode } from './errors';

export const FREE_A_DAY = 3;
const DAY = 86_400_000, NOBODY = `0x${'0'.repeat(40)}`;
/** Somebody has it, and that is all a stranger is told until its owner shows it. */
export const SOMEBODY = `0x${'0'.repeat(39)}1`;

export interface FreeGiftRow { id: string; series: number; finish: number; serial: number; finishNo: number; giverAddress: string; ownerAddress: string; turn: number; opened: boolean; shown: boolean; givenAt: Date; gotAt: Date }
interface HandRow { giftId: string; n: number; walletAddress: string; at: Date }
type Args = Record<string, unknown>;
interface Table<T> { findUnique(a: Args): Promise<T | null>; findFirst(a: Args): Promise<T | null>; findMany(a: Args): Promise<T[]>; count(a?: Args): Promise<number>; create(a: Args): Promise<T>; updateMany(a: Args): Promise<{ count: number }>; groupBy(a: Args): Promise<unknown[]> }
interface Tables { freeGift: Table<FreeGiftRow>; freeGiftHand: Table<HandRow>; $executeRaw?(q: TemplateStringsArray, ...v: unknown[]): Promise<number> }
/** The part of Prisma this uses, so the rules are tested without a database and again with one (scripts/gifts/free-db.ts). */
export interface FreeDb extends Tables { $transaction<T>(f: (tx: Tables) => Promise<T>): Promise<T> }

export class FreeGiftError extends Error { constructor(readonly code: GiftErrorCode) { super(code); this.name = 'FreeGiftError'; } }
const no = (code: GiftErrorCode): never => { throw new FreeGiftError(code); };
const unique = (e: unknown): boolean => (e as { code?: string } | null)?.code === 'P2002';
const person = (a: string): string => (/^0x[0-9a-f]{40}$/.test(a) ? a : NOBODY);
type Blocked = (a: string, b: string) => Promise<boolean>;

export interface FreeView { id: string; owner: string; giver: string; serial: number; turn: number; modelCap: number; modelIssued: number; seriesCap: number; seriesIssued: number; opened: boolean; shown: boolean; at: number }

/** Gives a new one. Asking twice for the same gift to the same person gives it once and answers the same. */
export async function giveFree(db: FreeDb, o: { me: string; to: string; gift: string; blocked: Blocked; now?: Date }): Promise<FreeGiftRow> {
  const id = readGiftId(o.gift), g = id === null ? null : giftParts(id), now = o.now ?? new Date(); if (!g || o.me === o.to) return no('CHANGED');
  const again = (r: FreeGiftRow): FreeGiftRow => (r.giverAddress === o.me && r.ownerAddress === o.to && r.turn === 0 ? r : no('TAKEN'));
  const there = await db.freeGift.findUnique({ where: { id: o.gift } }); if (there) return again(there);
  if (await o.blocked(o.me, o.to)) no('BLOCKED');
  const today = { where: { giverAddress: o.me, givenAt: { gt: new Date(now.getTime() - DAY) } } };
  if ((await db.freeGift.count(today)) >= FREE_A_DAY) no('DAILY');
  const cap = GIFTS[g.gift].finishes[g.finish].cap, series = g.gift + 1, { finish } = g;
  for (let tries = 0; tries < 8; tries++) {
    try {
      return await db.$transaction(async (tx) => {
        // One at a time for each giver, and counted again behind that lock: requests sent together all read the count
        // above before any of them wrote, so one person could give far more than the day allows and corner a small
        // edition (AT-006, 24 Dec 2026). Always giver first and series second, so two transactions cannot deadlock.
        if (tx.$executeRaw) await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`free-gift:${o.me}`}, 0))`;
        if ((await tx.freeGift.count(today)) >= FREE_A_DAY) no('DAILY');
        // One at a time in each series, so many people giving at once wait their turn instead of failing
        if (tx.$executeRaw) await tx.$executeRaw`SELECT pg_advisory_xact_lock(${73_100_000 + series}::bigint)`;
        const [last, lastOf] = await Promise.all([tx.freeGift.findFirst({ where: { series }, orderBy: { serial: 'desc' } }), tx.freeGift.findFirst({ where: { series, finish }, orderBy: { finishNo: 'desc' } })]);
        if ((lastOf?.finishNo ?? 0) >= cap) no('SOLD_OUT');
        const row = await tx.freeGift.create({ data: { id: o.gift, series, finish, serial: (last?.serial ?? 0) + 1, finishNo: (lastOf?.finishNo ?? 0) + 1, giverAddress: o.me, ownerAddress: o.to, givenAt: now, gotAt: now } });
        await tx.freeGiftHand.create({ data: { giftId: o.gift, n: 0, walletAddress: o.to, at: now } }); return row;
      });
    } catch (e) {
      if (!unique(e)) throw e;
      // Somebody was faster: with this same gift, or only with its place in the line
      const now2 = await db.freeGift.findUnique({ where: { id: o.gift } }); if (now2) return again(now2);
    }
  }
  return no('BUSY');
}

/** Its owner gives it to somebody else. It leaves the profile, and whoever gets it opens it again. */
export async function passFree(db: FreeDb, o: { me: string; to: string; gift: string; blocked: Blocked; now?: Date }): Promise<void> {
  const at = o.now ?? new Date(); if (readGiftId(o.gift) === null || o.me === o.to) no('CHANGED');
  const row = await db.freeGift.findUnique({ where: { id: o.gift } }); if (!row || row.ownerAddress !== o.me) return no('CHANGED');
  if (await o.blocked(o.me, o.to)) no('BLOCKED');
  await db.$transaction(async (tx) => {
    const { count } = await tx.freeGift.updateMany({ where: { id: o.gift, ownerAddress: o.me, turn: row.turn }, data: { ownerAddress: o.to, turn: row.turn + 1, opened: false, shown: false, gotAt: at } }); if (count !== 1) no('CHANGED');
    await tx.freeGiftHand.create({ data: { giftId: o.gift, n: row.turn + 1, walletAddress: o.to, at } });
  });
}
/** Its owner opens it, which shows it on their profile, or takes it off. */
export async function showFree(db: FreeDb, o: { me: string; gift: string; shown: boolean }): Promise<void> { const { count } = await db.freeGift.updateMany({ where: { id: o.gift, ownerAddress: o.me }, data: { opened: true, shown: o.shown } }); if (count !== 1) no('CHANGED'); }

/** What `me` can know of each gift: everything if it is or was theirs, or if its owner shows it; if not, only that it is taken. */
export async function lookFree(db: FreeDb, me: string, gifts: readonly string[]): Promise<FreeView[]> {
  const ids = gifts.filter((x) => readGiftId(x) !== null).slice(0, 200); if (!ids.length) return [];
  const [rows, mine, counts] = await Promise.all([db.freeGift.findMany({ where: { id: { in: ids } } }), db.freeGiftHand.findMany({ where: { giftId: { in: ids }, walletAddress: me } }), db.freeGift.groupBy({ by: ['series', 'finish'], _count: { _all: true } }) as Promise<{ series: number; finish: number; _count: { _all: number } }[]>]);
  const had = new Set(mine.map((h) => h.giftId));
  return ids.map((id) => {
    const g = giftParts(BigInt(id))!, r = rows.find((x) => x.id === id), series = counts.filter((c) => c.series === g.gift + 1), sees = !!r && (r.shown || r.ownerAddress === me || r.giverAddress === me || had.has(id));
    return { id, owner: r ? (sees ? person(r.ownerAddress) : SOMEBODY) : NOBODY, giver: sees ? person(r!.giverAddress) : NOBODY, serial: sees ? r!.serial : 0, turn: sees ? r!.turn : 0, opened: sees ? r!.opened : false, shown: sees ? r!.shown : false, at: sees ? Math.floor(r!.gotAt.getTime() / 1000) : 0,
      modelCap: GIFTS[g.gift].finishes[g.finish].cap, modelIssued: series.find((c) => c.finish === g.finish)?._count._all ?? 0, seriesCap: seriesCap(g.gift), seriesIssued: series.reduce((n, c) => n + c._count._all, 0) };
  });
}
/**
 * The gifts of a person, the last one first. Its owner sees all of them, and which are still wrapped. Other people see the
 * ones the owner shows, and whoever gave one also sees it while it is still wrapped (they know it exists: they sent it).
 * Once the owner opens it, its owner decides: if they keep it off their profile, the giver stops seeing it there too.
 */
export async function freeOf(db: FreeDb, me: string, of: string, from = 0, count = 60): Promise<{ ids: string[]; total: number; sealed: string[] }> {
  const where = of === me ? { ownerAddress: of } : { ownerAddress: of, OR: [{ shown: true }, { giverAddress: me, turn: 0, opened: false }] };
  const [rows, total] = await Promise.all([db.freeGift.findMany({ where, orderBy: { gotAt: 'desc' }, skip: Math.max(0, from), take: Math.min(60, Math.max(1, count)) }), db.freeGift.count({ where })]); return { ids: rows.map((r) => r.id), total, sealed: of === me ? rows.filter((r) => !r.opened).map((r) => r.id) : [] };
}
export async function historyOfFree(db: FreeDb, me: string, gift: string): Promise<{ who: string; at: number }[]> {
  const [v] = await lookFree(db, me, [gift]); if (!v || v.owner === NOBODY || v.owner === SOMEBODY) return [];
  return (await db.freeGiftHand.findMany({ where: { giftId: gift }, orderBy: { n: 'asc' }, take: 200 })).map((h) => ({ who: person(h.walletAddress), at: Math.floor(h.at.getTime() / 1000) }));
}
export async function freeNumbers(db: FreeDb, me: string, now = new Date()): Promise<{ given: number; left: number }> { const [given, today] = await Promise.all([db.freeGift.count(), db.freeGift.count({ where: { giverAddress: me, givenAt: { gt: new Date(now.getTime() - DAY) } } })]); return { given, left: Math.max(0, FREE_A_DAY - today) }; }
