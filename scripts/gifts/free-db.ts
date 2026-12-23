/**
 * The first edition of the gifts against a real PostgreSQL (23 Dec 2026): what only a database can prove, many people
 * at the same moment. It needs an EMPTY test database with the tables of the schema, and refuses one with gifts in it.
 *
 *   DATABASE_URL=postgresql://... npx tsx scripts/gifts/free-db.ts
 */
import { GIFTS, giftId } from '../../lib/gifts/catalogue';
import { freeOf, giveFree, historyOfFree, passFree, showFree, type FreeDb } from '../../lib/gifts/free';

const who = (n: number): string => `0x${n.toString(16).padStart(40, '0')}`, blocked = async (): Promise<boolean> => false;
const id = (series: number, finish: number, k: number): string => giftId({ gift: series, finish, backdrop: Math.floor(k / 24), symbol: k % 24 }).toString();
const code = (p: Promise<unknown>): Promise<string> => p.then(() => 'ok', (e: { code?: string; message?: string }) => e.code ?? e.message ?? 'error');
const tally = (l: string[]): string => JSON.stringify(Object.fromEntries([...new Set(l)].sort().map((x) => [x, l.filter((y) => y === x).length])));

export async function check(db: FreeDb): Promise<number> {
  let bad = 0; const say = (what: string, got: string, want: string): void => { const ok = got === want; if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}: ${got}${ok ? '' : ` (expected ${want})`}`); };
  if (await db.freeGift.count()) throw new Error('This database already has gifts: use an empty one.');
  say('20 people give the same one at once', tally(await Promise.all(Array.from({ length: 20 }, (_, i) => code(giveFree(db, { me: who(1000 + i), to: who(1), gift: id(0, 0, 0), blocked }))))), '{"TAKEN":19,"ok":1}');
  say('40 people give different ones at once', tally(await Promise.all(Array.from({ length: 40 }, (_, i) => code(giveFree(db, { me: who(2000 + i), to: who(2), gift: id(1, i % 3, i), blocked }))))), '{"ok":40}');
  say('their numbers have no gaps and no repeats', (await db.freeGift.findMany({ where: { series: 2 }, orderBy: { serial: 'asc' } })).map((r) => r.serial).join(), Array.from({ length: 40 }, (_, i) => i + 1).join());
  const cap = GIFTS[4].finishes[5].cap; say(`25 people want the last ${cap}`, tally(await Promise.all(Array.from({ length: 25 }, (_, i) => code(giveFree(db, { me: who(3000 + i), to: who(3), gift: id(4, 5, i), blocked }))))), JSON.stringify({ SOLD_OUT: 25 - cap, ok: cap }));
  say('one person gives 12 at once, in three series', tally(await Promise.all(Array.from({ length: 12 }, (_, i) => code(giveFree(db, { me: who(5000), to: who(5), gift: id(i % 3, 2, 30 + i), blocked }))))), '{"DAILY":9,"ok":3}');
  const g = id(0, 0, 0); say('its owner passes it on to ten people at once', tally(await Promise.all(Array.from({ length: 10 }, (_, i) => code(passFree(db, { me: who(1), to: who(4000 + i), gift: g, blocked }))))), '{"CHANGED":9,"ok":1}');
  const row = (await db.freeGift.findUnique({ where: { id: g } }))!; say('and its history agrees', (await historyOfFree(db, row.ownerAddress, g)).map((h) => h.who).join(), [who(1), row.ownerAddress].join());
  await showFree(db, { me: row.ownerAddress, gift: g, shown: true }); say('its new owner shows it to anybody', JSON.stringify(await freeOf(db, who(9), row.ownerAddress)), JSON.stringify({ ids: [g], total: 1, sealed: [] }));
  return bad;
}
if (process.argv[1]?.endsWith('free-db.ts')) void (async () => { const { PrismaClient } = await import('@prisma/client'), prisma = new PrismaClient(); try { process.exitCode = (await check(prisma as unknown as FreeDb)) ? 1 : 0; } finally { await prisma.$disconnect(); } })().catch((e) => { console.error(e); process.exitCode = 1; });
