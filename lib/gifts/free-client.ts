/**
 * lib/gifts/free-client.ts (browser): the first edition of the gifts, which Ledger Chat keeps (lib/gifts/free.ts).
 * It answers with the same shapes as the contract, so every screen works with one and with the other.
 */
import type { Address } from 'viem';
import type { GiftHand, GiftView } from './contract';
import { GiftError, GIFT_ERRORS, type GiftErrorCode } from './errors';
import type { FreeView } from './free';

async function ask<T>(url: string, init?: RequestInit): Promise<T> {
  let r: Response; try { r = await fetch(url, { credentials: 'include', cache: 'no-store', ...init }); } catch { throw new GiftError('NETWORK'); }
  const j = (await r.json().catch(() => null)) as (T & { error?: string }) | null; if (r.ok && j) return j;
  throw new GiftError(j?.error && j.error in GIFT_ERRORS ? (j.error as GiftErrorCode) : r.status === 401 || r.status === 403 ? 'SESSION' : r.status === 429 ? 'BUSY' : 'NETWORK');
}
const get = <T>(q: Record<string, string>): Promise<T> => ask<T>(`/api/gifts/free?${new URLSearchParams(q)}`);
const post = (body: Record<string, unknown>): Promise<unknown> => ask('/api/gifts/free', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

const view = (v: FreeView): GiftView => ({ owner: v.owner as Address, giver: v.giver as Address, serial: v.serial, turn: v.turn, hands: v.turn + 1, salePrice: 0n, price: 0n, modelCap: v.modelCap, modelIssued: v.modelIssued, seriesCap: v.seriesCap, seriesIssued: v.seriesIssued, closed: false, opened: v.opened, shown: v.shown, at: v.at });

/** A chat full of gifts asks once: what is wanted in the same moment goes in one request. */
let waiting: { ids: Set<string>; answer: Promise<Map<string, GiftView>> } | null = null;
export async function look(ids: readonly bigint[]): Promise<GiftView[]> {
  if (!ids.length) return [];
  if (!waiting || waiting.ids.size + ids.length > 180) {
    const mine = new Set<string>();
    waiting = { ids: mine, answer: new Promise((ok, bad) => setTimeout(() => { if (waiting?.ids === mine) waiting = null; get<{ gifts: FreeView[] }>({ ids: [...mine].join(',') }).then((r) => ok(new Map(r.gifts.map((v) => [v.id, view(v)]))), bad); }, 15)) };
  }
  const { ids: all, answer } = waiting; ids.forEach((x) => all.add(x.toString())); const m = await answer;
  return ids.map((x) => { const v = m.get(x.toString()); if (!v) throw new GiftError('NETWORK'); return v; });
}
export const history = async (id: bigint): Promise<GiftHand[]> => (await get<{ hands: { who: Address; at: number }[] }>({ history: id.toString() })).hands.map((h) => ({ ...h, paid: 0n }));
export const giftsOf = async (who: Address, from: number, count: number): Promise<{ ids: bigint[]; total: number; sealed: bigint[] }> => { const r = await get<{ ids: string[]; total: number; sealed?: string[] }>({ of: who.toLowerCase(), from: String(from), count: String(count) }); return { ids: r.ids.map(BigInt), total: r.total, sealed: (r.sealed ?? []).map(BigInt) }; };
/** How many have been given by everybody, and how many this account can still give today. */
export const freeToday = (): Promise<{ given: number; left: number }> => get({});
export const give = (id: bigint, to: Address): Promise<unknown> => post({ kind: 'give', gift: id.toString(), to });
export const pass = (id: bigint, to: Address): Promise<unknown> => post({ kind: 'pass', gift: id.toString(), to });
export const show = (id: bigint, shown: boolean): Promise<unknown> => post({ kind: 'show', gift: id.toString(), shown });
