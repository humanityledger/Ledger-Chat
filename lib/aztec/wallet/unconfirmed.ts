/** Shown when a transaction was sent but not confirmed in time; it may still be included. */
export const UNCONFIRMED_MESSAGE =
  'Sent, but not confirmed yet after 10 minutes. It may still go through: check your activity and balance before sending again.';

/**
 * The error a send throws when it was handed to the network but not confirmed in time. W29 (18 Dec
 * 2026): it is not a failure; the Send sheet keeps the payment "sending" instead of offering it again.
 */
export function isUnconfirmedError(err: unknown): boolean {
  return String((err as { message?: unknown } | null)?.message ?? err ?? '') === UNCONFIRMED_MESSAGE;
}

/**
 * W24 (18 Dec 2026): the same error, with the hash of the transaction that was handed to the
 * network. A payment from the chat that ends like this is announced (pending, with its hash) and
 * its request is no longer payable, instead of an error that left the contact knowing nothing and
 * the request open to be paid twice.
 */
export class UnconfirmedSendError extends Error {
  readonly txHash: string;
  constructor(txHash: string) {
    super(UNCONFIRMED_MESSAGE);
    this.name = 'UnconfirmedSendError';
    this.txHash = txHash;
  }
}

/** The transaction hash of an unconfirmed send, or null when there is none (or not this error). */
export function unconfirmedTxHash(err: unknown): string | null {
  if (!isUnconfirmedError(err)) return null;
  const h = (err as { txHash?: unknown } | null)?.txHash;
  return typeof h === 'string' && /^0x[0-9a-fA-F]{64}$/.test(h) ? h : null;
}
