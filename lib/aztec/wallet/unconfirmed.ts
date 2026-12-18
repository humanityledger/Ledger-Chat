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
