/**
 * lib/edition/money-messages.ts: messages about money, whatever wrote them. The messaging edition (lib/edition/play.ts)
 * shows that there is a message and nothing of what it says.
 */
import { agreementMessageKind } from '@/lib/aztec/agreement-message';
import { FREE } from '@/lib/gifts/config';
import { parseGiftMessage } from '@/lib/gifts/message';

/** Payments, tips, invoices, streams and escrows of every version of the app. */
const PREFIX = /^__(PAYMENT|TIP|ZK_(MONEY_PAYMENT|INVOICE|TIP|STREAM|ESCROW))__/;

export function isMoneyMessage(content: unknown): boolean {
  if (typeof content !== 'string') return false;
  if (PREFIX.test(content)) return true;
  const kind = agreementMessageKind(content);
  // A gift of the first edition is free and on no chain (lib/gifts/config.ts); any other was bought.
  return kind === 'gift' ? parseGiftMessage(content)?.chainId !== FREE : kind !== null;
}
