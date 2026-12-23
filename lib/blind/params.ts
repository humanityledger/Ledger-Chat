/**
 * Blind mailboxes: a laboratory (docs/research/BLIND_MAILBOXES.md). NOT connected to the chats of Ledger Chat.
 *
 * Everyone seals an envelope into their own boxes on every round, with something to say or not, and reads boxes in a way
 * that neither of two servers can tell which. This file has the sizes both sides must agree on.
 */
/** A box, in bytes. 12 of nonce, 16 of tag, 12 of header: 216 are left for words. */
export const BOX = 256;
/** Boxes per person, one per conversation at a time. All of them are written and as many are read on every round. */
export const BOXES_PER_PERSON = 4;
/** A leaf of the tree covers 2^7 boxes, so the smallest hall has 128. */
export const LEAF_BITS = 7;
export const MIN_BITS = LEAF_BITS;
/** 65,536 boxes: enough for a laboratory, and a bound on what one request can make a server compute. */
export const MAX_BITS = 16;
export const ROUND_MS = 2000;
/** Rounds a hall is kept after it closes. */
export const KEEP_ROUNDS = 6;
/** Boxes nobody has written for this many rounds (15 minutes) go to someone else. */
export const IDLE_ROUNDS = 450;

export function checkBits(bits: number): number {
  if (!Number.isInteger(bits) || bits < MIN_BITS || bits > MAX_BITS) throw new RangeError(`bits must be ${MIN_BITS} to ${MAX_BITS}`);
  return bits;
}
