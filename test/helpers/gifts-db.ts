/** The two tables of the first edition in memory, with the same unique keys as the migration. For tests only. */
import type { FreeDb, FreeGiftRow } from '@/lib/gifts/free';

type Row = Record<string, unknown>;
const hit = (r: Row, w: Row = {}): boolean => Object.entries(w).every(([k, v]) => { if (k === 'OR') return (v as Row[]).some((o) => hit(r, o)); const x = r[k]; if (v && typeof v === 'object' && !(v instanceof Date)) { const c = v as { in?: unknown[]; gt?: Date }; return c.in ? c.in.includes(x) : (x as Date) > c.gt!; } return x === v; });
function table(keys: string[][], defaults: () => Row): { rows: Row[]; api: Record<string, unknown> } {
  const rows: Row[] = [], sort = (l: Row[], o?: Row): Row[] => { if (!o) return l; const [[k, d]] = Object.entries(o); return [...l].sort((a, b) => (Number(a[k]) - Number(b[k])) * (d === 'desc' ? -1 : 1)); };
  const list = (a: Row = {}): Row[] => sort(rows.filter((r) => hit(r, a.where as Row)), a.orderBy as Row).slice(Number(a.skip ?? 0), Number(a.skip ?? 0) + Number(a.take ?? 1e9)).map((r) => ({ ...r }));
  return { rows, api: {
    findUnique: async (a: Row) => list(a)[0] ?? null, findFirst: async (a: Row) => list(a)[0] ?? null, findMany: async (a: Row) => list(a), count: async (a: Row = {}) => list(a).length,
    create: async (a: Row) => { const r = { ...defaults(), ...(a.data as Row) }; if (keys.some((k) => rows.some((x) => k.every((f) => x[f] === r[f])))) throw Object.assign(new Error('unique'), { code: 'P2002' }); rows.push(r); return { ...r }; },
    updateMany: async (a: Row) => { const l = rows.filter((r) => hit(r, a.where as Row)); l.forEach((r) => Object.assign(r, a.data as Row)); return { count: l.length }; },
    groupBy: async () => { const m = new Map<string, Row>(); for (const r of rows) { const k = `${r.series}|${r.finish}`, g = (m.get(k) ?? { series: r.series, finish: r.finish, _count: { _all: 0 } }) as { _count: { _all: number } }; g._count._all++; m.set(k, g as unknown as Row); } return [...m.values()]; },
  } };
}
export function memoryGifts(): FreeDb & { rows: FreeGiftRow[] } {
  const g = table([['id'], ['series', 'serial'], ['series', 'finish', 'finishNo']], () => ({ turn: 0, opened: false, shown: false })), h = table([['giftId', 'n']], () => ({})), tables = { freeGift: g.api, freeGiftHand: h.api };
  // What fails halfway leaves nothing behind
  return { ...tables, rows: g.rows as unknown as FreeGiftRow[], async $transaction(f: (tx: never) => Promise<unknown>) { const made: [Row[], Row][] = [], watch = (t: typeof g) => ({ ...t.api, create: async (a: Row) => { const r = await (t.api.create as (a: Row) => Promise<Row>)(a); made.push([t.rows, t.rows[t.rows.length - 1]]); return r; } }); try { return await f({ freeGift: watch(g), freeGiftHand: watch(h) } as never); } catch (e) { for (const [l, r] of made) l.splice(l.indexOf(r), 1); throw e; } } } as never;
}
