/**
 * lib/gifts/client.ts (browser): reads gifts from the chain and sends what the person signs. What is shown always
 * comes from the contract; the server only carries signed orders (app/api/gifts/relay).
 */
import { createPublicClient, http, toHex, type Address, type Hex, type PublicClient, type TypedDataDomain } from 'viem';
import { base, baseSepolia } from 'viem/chains';
import { BASE, LOCAL, giftsConfig, type GiftsConfig } from './config';
import { GIFTS_ABI, USDC_ABI, buyNonce, giveNonce, passOnOrder, payment, priceOrder, type GiftHand, type GiftView } from './contract';
import { GiftError, type GiftErrorCode, GIFT_ERRORS } from './errors';
import * as free from './free-client';
import type { GiftOrder } from './orders';

export interface TypedData { domain: TypedDataDomain; types: Record<string, readonly { name: string; type: string }[]>; primaryType: string; message: Record<string, unknown> }
/** Who signs: the account itself (its passkey) or the Ethereum wallet it uses. */
export interface GiftSigner { address: Address; sign: (td: TypedData) => Promise<Hex> }

/** The first edition does not touch any chain. */
const isFree = (): boolean => giftsConfig()?.free === true;
const need = (): GiftsConfig => { const c = giftsConfig(); if (!c) throw new GiftError('OFF'); return c; };
let kept: { url: string; client: PublicClient } | null = null;
export function giftsChain(): PublicClient {
  const c = need(); if (kept?.url !== c.rpc) kept = { url: c.rpc, client: createPublicClient({ chain: c.chainId === BASE ? base : c.chainId === LOCAL ? { ...baseSepolia, id: LOCAL, name: 'Local', contracts: undefined } : baseSepolia, transport: http(c.rpc, { timeout: 12_000, batch: true }), pollingInterval: 1_500 }) as PublicClient };
  return kept.client;
}
const read = async <T>(functionName: string, args: readonly unknown[] = []): Promise<T> => { const c = need(); try { return await giftsChain().readContract({ address: c.contract, abi: GIFTS_ABI, functionName, args } as Parameters<PublicClient['readContract']>[0]) as T; } catch (e) { if (e instanceof GiftError) throw e; throw new GiftError('NETWORK'); } };

export const look = (ids: readonly bigint[]): Promise<GiftView[]> => (isFree() ? free.look(ids) : ids.length ? read('look', [ids]) : Promise.resolve([]));
export async function giftHistory(id: bigint): Promise<GiftHand[]> { if (isFree()) return free.history(id); return (await read<[GiftHand[], bigint]>('history', [id, 0n, 200n]))[0]; }
export const giftsOf = async (who: Address, from = 0, count = 60): Promise<{ ids: bigint[]; total: number; /** First edition only: the ones still wrapped. */ sealed?: bigint[] }> => { if (isFree()) return free.giftsOf(who, from, count); const [ids, total] = await read<[bigint[], bigint]>('giftsOf', [who, BigInt(from), BigInt(count)]); return { ids: [...ids].reverse(), total: Number(total) }; };
export const giftsForSale = async (from = 0, count = 60): Promise<{ ids: bigint[]; total: number }> => { if (isFree()) return { ids: [], total: 0 }; const [ids, total] = await read<[bigint[], bigint]>('forSale', [BigInt(from), BigInt(count)]); return { ids: [...ids], total: Number(total) }; };
export const salesAreOpen = (): Promise<boolean> => (isFree() ? Promise.resolve(false) : read('salesOpen'));
/** What the whole economy of the gifts has moved, from the contract. */
export async function giftNumbers(): Promise<{ given: number; paidForGifts: bigint; paidBetweenPeople: bigint; forSale: number }> { if (isFree()) return { given: (await free.freeToday()).given, paidForGifts: 0n, paidBetweenPeople: 0n, forSale: 0 }; const [given, paidForGifts, paidBetweenPeople, sale] = await Promise.all([read<bigint>('totalSupply'), read<bigint>('paidForGifts'), read<bigint>('paidBetweenPeople'), giftsForSale(0, 0)]); return { given: Number(given), paidForGifts, paidBetweenPeople, forSale: sale.total }; }
export async function usdcOf(who: Address): Promise<bigint> { if (isFree()) return 0n; const c = need(); try { return await giftsChain().readContract({ address: c.usdc, abi: USDC_ABI, functionName: 'balanceOf', args: [who] }); } catch { throw new GiftError('NETWORK'); } }

/** USDC's own name and version, from the chain: they are not the same on every network and a wrong one spoils the signature. */
async function usdcDomain(c: GiftsConfig): Promise<TypedDataDomain> {
  try { const at = { address: c.usdc, abi: USDC_ABI } as const, [name, version] = await Promise.all([giftsChain().readContract({ ...at, functionName: 'name' }), giftsChain().readContract({ ...at, functionName: 'version' })]); return { name, version, chainId: c.chainId, verifyingContract: c.usdc }; } catch { throw new GiftError('NETWORK'); }
}
async function signed(signer: GiftSigner, td: TypedData): Promise<Hex> {
  try { return await signer.sign(td); } catch (e) { const t = `${(e as { name?: string })?.name ?? ''} ${(e as Error)?.message ?? ''} ${(e as { code?: number })?.code ?? ''}`; throw new GiftError(/reject|denied|cancel|NotAllowed|4001/i.test(t) ? 'CANCELLED' : 'WALLET'); }
}
async function send(order: GiftOrder): Promise<Hex> {
  let r: Response; try { r = await fetch('/api/gifts/relay', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include', body: JSON.stringify(order) }); } catch { throw new GiftError('NETWORK'); }
  const j = await r.json().catch(() => null) as { txHash?: string; error?: string } | null;
  if (r.ok && /^0x[0-9a-f]{64}$/i.test(j?.txHash ?? '')) return j!.txHash as Hex;
  throw new GiftError(j?.error && j.error in GIFT_ERRORS ? (j.error as GiftErrorCode) : r.status === 429 ? 'BUSY' : 'NETWORK');
}
/** Waits until it is on the chain. A slow network is not a failure: the relay had already tried it without sending. */
async function done(txHash: Hex): Promise<Sent> { let ok: boolean; try { ok = (await giftsChain().waitForTransactionReceipt({ hash: txHash, timeout: 60_000 })).status === 'success'; } catch { return { txHash, pending: true }; } if (!ok) throw new GiftError('CHANGED'); return { txHash }; }
const soon = (minutes: number): bigint => BigInt(Math.floor(Date.now() / 1000) + minutes * 60);
const salt = (): Hex => toHex(crypto.getRandomValues(new Uint8Array(32)));

export interface Step { (s: 'sign' | 'send' | 'wait'): void }
/** `pending`: it was sent, and the network had not said yes yet when we stopped waiting. */
export interface Sent { /** Not for the first edition, which is on no chain. */ txHash?: Hex; pending?: boolean }

async function pay(kind: 'give' | 'buy', o: { id: bigint; to: Address; signer: GiftSigner; expected: bigint; step?: Step }): Promise<Sent> {
  if (isFree()) { if (kind === 'buy') throw new GiftError('NOT_FOR_SALE'); o.step?.('send'); await free.give(o.id, o.to); return {}; }
  const c = need(), [view] = await look([o.id]), price = kind === 'give' ? view.price : view.salePrice;
  if (kind === 'give' ? Number(view.owner) !== 0 : !price) throw new GiftError(kind === 'give' ? 'TAKEN' : 'NOT_FOR_SALE');
  if (kind === 'give' && view.modelIssued >= view.modelCap) throw new GiftError('SOLD_OUT');
  // What the person saw is what the person signs.
  if (price !== o.expected) throw new GiftError('CHANGED');
  if ((await usdcOf(o.signer.address)) < price) throw new GiftError('NO_MONEY');
  const s = salt(), validBefore = soon(20), nonce = kind === 'give' ? giveNonce(o.id, o.to, s) : buyNonce(o.id, o.to, view.owner, view.turn, s);
  const td = payment({ usdc: await usdcDomain(c), gifts: c.contract, payer: o.signer.address, price, validBefore, nonce });
  o.step?.('sign'); const signature = await signed(o.signer, td as unknown as TypedData);
  o.step?.('send'); const txHash = await send({ kind, gift: o.id.toString(), to: o.to, payer: o.signer.address, salt: s, validBefore: validBefore.toString(), signature });
  o.step?.('wait'); return done(txHash);
}
export const giveGift = (o: { id: bigint; to: Address; signer: GiftSigner; expected: bigint; step?: Step }): Promise<Sent> => pay('give', o);
export const buyGift = (o: { id: bigint; to: Address; signer: GiftSigner; expected: bigint; step?: Step }): Promise<Sent> => pay('buy', o);

async function own(o: { id: bigint; signer: GiftSigner }): Promise<{ c: GiftsConfig; turn: number }> { const c = need(), [v] = await look([o.id]); if (v.owner.toLowerCase() !== o.signer.address.toLowerCase()) throw new GiftError('CHANGED'); return { c, turn: v.turn }; }
export async function passGiftOn(o: { id: bigint; to: Address; signer: GiftSigner; step?: Step }): Promise<Sent> {
  if (isFree()) { o.step?.('send'); await free.pass(o.id, o.to); return {}; }
  const { c, turn } = await own(o), deadline = soon(20); o.step?.('sign');
  const signature = await signed(o.signer, passOnOrder({ chainId: c.chainId, gifts: c.contract, id: o.id, to: o.to, turn, deadline }) as unknown as TypedData);
  o.step?.('send'); const txHash = await send({ kind: 'passOn', gift: o.id.toString(), to: o.to, deadline: deadline.toString(), signature }); o.step?.('wait'); return done(txHash);
}
/** Asks a price for a gift, or takes it off sale with 0. */
export async function askPrice(o: { id: bigint; price: bigint; signer: GiftSigner; step?: Step }): Promise<Sent> {
  const { c, turn } = await own(o), deadline = soon(20); o.step?.('sign');
  const signature = await signed(o.signer, priceOrder({ chainId: c.chainId, gifts: c.contract, id: o.id, price: o.price, turn, deadline }) as unknown as TypedData);
  o.step?.('send'); const txHash = await send({ kind: 'price', gift: o.id.toString(), price: o.price.toString(), deadline: deadline.toString(), signature }); o.step?.('wait'); return done(txHash);
}
/** Shows a gift of the first edition on the profile of its owner, or takes it off. On a chain everything is shown. */
export const showGift = async (id: bigint, shown: boolean): Promise<void> => { if (isFree()) await free.show(id, shown); };
/** How many free gifts this account can still give today, or null when they are not free. */
export const freeLeft = async (): Promise<number | null> => (isFree() ? (await free.freeToday()).left : null);
