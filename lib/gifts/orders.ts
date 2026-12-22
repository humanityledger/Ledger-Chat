/**
 * lib/gifts/orders.ts: the four things a person can ask the relay to send (app/api/gifts/relay). Whoever asks has
 * signed it; the relay only pays the gas. The server builds the call itself, from these fields and no others.
 */
import type { Address, Hex } from 'viem';
import { readGiftId } from './catalogue';

export type GiftOrder =
  | { kind: 'give' | 'buy'; gift: string; to: Address; payer: Address; salt: Hex; validBefore: string; signature: Hex }
  | { kind: 'passOn'; gift: string; to: Address; deadline: string; signature: Hex }
  | { kind: 'price'; gift: string; price: string; deadline: string; signature: Hex };

const address = (v: unknown): v is Address => typeof v === 'string' && /^0x[0-9a-fA-F]{40}$/.test(v) && !/^0x0{40}$/.test(v);
const uint = (v: unknown, max: bigint): v is string => typeof v === 'string' && /^(0|[1-9][0-9]{0,19})$/.test(v) && BigInt(v) <= max;
/** 65 bytes for an account; more for a smart wallet, up to 4 KB. */
const signature = (v: unknown): v is Hex => typeof v === 'string' && v.length % 2 === 0 && /^0x[0-9a-fA-F]{130,8192}$/.test(v);
const TIME = 4_102_444_800n, PRICE = (1n << 56n) - 1n;

export type GiftCall =
  | { functionName: 'giveWithAuthorization' | 'buyWithAuthorization'; args: readonly [bigint, Address, Address, Hex, bigint, Hex] }
  | { functionName: 'passOn'; args: readonly [bigint, Address, bigint, Hex] }
  | { functionName: 'setPrice'; args: readonly [bigint, bigint, bigint, Hex] };

/** The call an order asks for, or null if anything in it is not what it should be. */
export function callOf(body: unknown): GiftCall | null {
  const o = body as Record<string, unknown> | null; if (!o || typeof o !== 'object') return null;
  const id = readGiftId(o.gift); if (id === null || !signature(o.signature)) return null;
  if (o.kind === 'give' || o.kind === 'buy') return address(o.to) && address(o.payer) && typeof o.salt === 'string' && /^0x[0-9a-fA-F]{64}$/.test(o.salt) && uint(o.validBefore, TIME)
    ? { functionName: o.kind === 'give' ? 'giveWithAuthorization' : 'buyWithAuthorization', args: [id, o.to, o.payer, o.salt as Hex, BigInt(o.validBefore), o.signature] } : null;
  if (o.kind === 'passOn') return address(o.to) && uint(o.deadline, TIME) ? { functionName: 'passOn', args: [id, o.to, BigInt(o.deadline), o.signature] } : null;
  if (o.kind === 'price') return uint(o.price, PRICE) && uint(o.deadline, TIME) ? { functionName: 'setPrice', args: [id, BigInt(o.price), BigInt(o.deadline), o.signature] } : null;
  return null;
}
