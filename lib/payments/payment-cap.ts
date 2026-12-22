/**
 * lib/payments/payment-cap.ts: the cap per payment, for every way out of the private wallet.
 *
 * The README and the docs promise a cap per payment and never more than 100 cUSDC on Alpha
 * (ALPHA_MAX_AMOUNT). Until 22 Dec 2026 only payments started from a chat checked it
 * (lib/payments/direct-private.ts); the wallet's own Send did not. PrivateWallet.send and unshield to
 * another person now call this before anything is proven, so no screen can miss it.
 *
 * Same rule as the chat: on the test network there is no cap; on Alpha a token without a configured
 * cap cannot be paid with (fail closed), and the stricter of the configured cap and ALPHA_MAX_AMOUNT
 * wins. Moving your own money to your own public balance is an exit and is never capped.
 */
import { ALPHA_MAX_AMOUNT } from '../protocol/fees';
import { formatUnits } from '../aztec/wallet/amounts';

export const NO_CAP_MESSAGE = 'This token has no cap per payment set on this server, so it cannot be sent. Nothing was sent.';

export interface CapContext {
  network: 'testnet' | 'mainnet';
  caps: Readonly<Record<string, bigint>>;
}

/** The largest single payment in base units; null when there is no limit (test network); 0n when none is allowed. */
export function paymentCap(token: { address: string }, ctx: CapContext): bigint | null {
  if (ctx.network !== 'mainnet') return null;
  const cap = ctx.caps[token.address.toLowerCase()];
  if (typeof cap !== 'bigint' || cap <= 0n) return 0n;
  return cap < ALPHA_MAX_AMOUNT ? cap : ALPHA_MAX_AMOUNT;
}

/** Why a payment of `units` is refused by the cap, or null. */
export function paymentCapProblem(token: { address: string; symbol: string; decimals: number }, units: bigint, ctx: CapContext): string | null {
  const cap = paymentCap(token, ctx);
  if (cap === null) return null;
  if (cap === 0n) return NO_CAP_MESSAGE;
  if (units <= cap) return null;
  return `Above the cap of ${formatUnits(cap, token.decimals, token.decimals)} ${token.symbol} per payment. Nothing was sent.`;
}

/** The two sentences above, so humanError shows them as they are. */
export const isPaymentCapMessage = (msg: string): boolean => msg === NO_CAP_MESSAGE || /^Above the cap of /.test(msg);
