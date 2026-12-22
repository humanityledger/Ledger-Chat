/**
 * lib/gifts/message.ts: the message that brings a gift to a chat.
 *
 *   hl.gift  { type, version: 1, id, chainId, contract, gift, txHash?, note? }
 *
 * The message only points at the chain: the card shows what the contract says, never what the message says. The
 * note stays in the encrypted chat; nothing written by a person goes on chain.
 */
import { readGiftId } from './catalogue';
import type { GiftsConfig } from './config';

export const GIFT_TYPE = 'hl.gift';
export const MAX_NOTE = 140;
export interface GiftMessage { type: typeof GIFT_TYPE; version: 1; id: string; chainId: number; contract: string; /** Its number on chain, in decimal digits. */ gift: string; /** Missing when the answer of the network was lost: the gift is looked up by its number. */ txHash?: string; note?: string }

const clean = (s: string): string => s.replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2060-\u2069]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, MAX_NOTE);

export function buildGiftMessage(o: { config: Pick<GiftsConfig, 'chainId' | 'contract'>; gift: bigint; txHash?: string; note?: string }): string {
  const note = clean(o.note ?? '');
  const m: GiftMessage = { type: GIFT_TYPE, version: 1, id: crypto.randomUUID(), chainId: o.config.chainId, contract: o.config.contract, gift: o.gift.toString(), ...(o.txHash ? { txHash: o.txHash } : {}), ...(note ? { note } : {}) };
  const text = JSON.stringify(m);
  if (!parseGiftMessage(text)) throw new Error('The gift message could not be built.');
  return text;
}
/** The gift in a message, or null if it is not one or this app does not know it. Never throws. */
export function parseGiftMessage(text: unknown): (GiftMessage & { giftId: bigint }) | null {
  if (typeof text !== 'string' || text.length > 2048 || !text.trimStart().startsWith('{"type":"hl.gift"')) return null;
  try {
    const m = JSON.parse(text) as GiftMessage, giftId = readGiftId(m.gift);
    if (m.type !== GIFT_TYPE || m.version !== 1 || giftId === null || typeof m.id !== 'string' || !/^[\w-]{8,64}$/.test(m.id) || !Number.isSafeInteger(m.chainId) || !/^0x[0-9a-fA-F]{40}$/.test(m.contract) || (m.txHash !== undefined && !/^0x[0-9a-fA-F]{64}$/.test(m.txHash))) return null;
    return { type: GIFT_TYPE, version: 1, id: m.id, chainId: m.chainId, contract: m.contract, gift: m.gift, ...(m.txHash ? { txHash: m.txHash } : {}), giftId, ...(typeof m.note === 'string' && clean(m.note) ? { note: clean(m.note) } : {}) };
  } catch { return null; }
}
/** It points at the contract this app uses. Any other could be a copy that shows whatever it wants. */
export const isOurs = (m: Pick<GiftMessage, 'chainId' | 'contract'>, c: GiftsConfig | null): boolean => !!c && m.chainId === c.chainId && m.contract.toLowerCase() === c.contract.toLowerCase();
