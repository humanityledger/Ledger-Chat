/**
 * lib/aztec/oxide/split.ts — amounts above an Oxide note's cap (prompt F2.2).
 *
 * Oxide caps every note (DAI: 5,166 per note and per transaction leg). A larger payment becomes
 * several transfers in ONE Aztec transaction, so it lands whole or not at all. Above `maxParts` it is
 * refused before anything is simulated: we never send a payment in pieces across transactions.
 */
export type SplitError = 'not-positive' | 'too-large';

export class AmountError extends Error {
  /** `max`: the most one payment can carry, in base units, for the wallet to show in the asset's units. */
  constructor(readonly reason: SplitError, message: string, readonly max?: bigint) {
    super(message);
    this.name = 'AmountError';
  }
}

/** Default number of transfers one transaction may carry; lower it if the simulation says so. */
export const MAX_PARTS_PER_TX = 4;

export function planTransfers(amount: bigint, maxNoteAmount: bigint, maxParts = MAX_PARTS_PER_TX): bigint[] {
  if (amount <= 0n) throw new AmountError('not-positive', 'The amount must be more than zero.');
  if (maxNoteAmount <= 0n || maxParts < 1) throw new AmountError('too-large', 'This asset has no usable cap.');
  const max = maxNoteAmount * BigInt(maxParts);
  if (amount > max) throw new AmountError('too-large', 'This amount is more than one payment through Oxide can carry.', max);
  const parts: bigint[] = [];
  for (let left = amount; left > 0n; left -= parts[parts.length - 1]) parts.push(left > maxNoteAmount ? maxNoteAmount : left);
  return parts;
}
