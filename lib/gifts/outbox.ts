/**
 * lib/gifts/outbox.ts (browser): gifts that were sent and whose message may not have gone out: the phone went to
 * sleep, the page was closed, the network dropped the answer. The gift is safe on the chain; this keeps, on this
 * device and only until it is sent, what its message said, so nobody pays twice and nobody misses a gift.
 */
import type { Address } from 'viem';
import { readGiftId } from './catalogue';
import { look } from './client';
import { giftsConfig } from './config';
import { buildGiftMessage } from './message';

const KEY = 'hl.gifts.outbox', DAYS = 30 * 86_400_000, LATE = 30 * 60_000;
export interface Owed { kind: 'give' | 'pass'; contract: string; from: Address; to: Address; gift: string; note?: string; txHash?: string; at: number }
const same = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase();
const isOwed = (x: unknown): x is Owed => { const o = x as Owed | null; return !!o && (o.kind === 'give' || o.kind === 'pass') && [o.contract, o.from, o.to].every((a) => typeof a === 'string' && /^0x[0-9a-fA-F]{40}$/.test(a)) && readGiftId(o.gift) !== null && typeof o.at === 'number'; };
const all = (): Owed[] => { try { const v = JSON.parse(localStorage.getItem(KEY) ?? '[]') as unknown; return Array.isArray(v) ? v.filter(isOwed).filter((o) => Date.now() - o.at < DAYS) : []; } catch { return []; } };
const save = (list: readonly Owed[]): void => { try { if (list.length) localStorage.setItem(KEY, JSON.stringify(list.slice(-20))); else localStorage.removeItem(KEY); } catch { /* private mode: it lasts as long as this page */ } window.dispatchEvent(new Event(OUTBOX)); };
/** The list has changed. */
export const OUTBOX = 'hl:gifts-outbox';
const is = (a: Pick<Owed, 'gift' | 'to' | 'contract'>) => (b: Owed): boolean => a.gift === b.gift && same(a.to, b.to) && same(a.contract, b.contract);

export const keepOwed = (o: Omit<Owed, 'at' | 'contract'>): Owed | null => { const c = giftsConfig(); if (!c) return null; const it: Owed = { ...o, contract: c.contract, at: Date.now() }; save([...all().filter((x) => !is(it)(x)), it]); return it; };
export const dropOwed = (o: Owed | null): void => { if (o) save(all().filter((x) => !is(o)(x))); };
export const owedTo = (from: string | null | undefined, to: string): Owed[] => { const c = giftsConfig(); return c && from ? all().filter((o) => same(o.contract, c.contract) && same(o.from, from) && same(o.to, to)) : []; };

/** What the chain says of it: theirs, not yet, or never (the signature is no longer good and they do not have it). Throws without network. */
export async function whereIs(o: Owed): Promise<'theirs' | 'waiting' | 'never'> {
  const [v] = await look([BigInt(o.gift)]);
  if (same(v.owner, o.to) && (o.kind === 'pass' || same(v.giver, o.from))) return 'theirs';
  return Date.now() - o.at < LATE ? 'waiting' : 'never';
}
export const messageOf = (o: Owed): string => buildGiftMessage({ config: giftsConfig()!, gift: BigInt(o.gift), txHash: o.txHash, note: o.note });
