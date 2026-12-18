/**
 * D29 (18 Dec 2026): read and delivery receipts held while a conversation's messages wait for the
 * network. They used to be dropped, and the contact saw our reads as pending for good. They are
 * sent, in order, once the conversation publishes again (lib/xmtp/client.ts). Typing indicators
 * are still dropped: they mean nothing later.
 */

export const MAX_HELD_RECEIPTS = 50;
export type HeldReceipt = { client: unknown; to: string; from?: string; content: string };

const held = new Map<string, HeldReceipt[]>();

/** Keeps a read or delivery receipt for later. False for anything else (it is not kept). */
export function holdReceipt(cacheKey: string, r: HeldReceipt): boolean {
  if (!/^__(READ|DELIVERED)__/.test(r.content)) return false;
  const list = held.get(cacheKey) ?? [];
  if (!list.some((x) => x.content === r.content)) list.push(r);
  held.set(cacheKey, list.slice(-MAX_HELD_RECEIPTS));
  return true;
}

/** The receipts held for a conversation, oldest first; they are no longer held. */
export function takeHeldReceipts(cacheKey: string): HeldReceipt[] {
  const list = held.get(cacheKey) ?? [];
  held.delete(cacheKey);
  return list;
}
