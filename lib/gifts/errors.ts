/** What can go wrong with a gift, and how it is said. The English text is the i18n key. */
export const GIFT_ERRORS = {
  TAKEN: 'Somebody already has this exact one. Change the backdrop or the symbol.',
  SOLD_OUT: 'There are no more of this finish.',
  CLOSED: 'This is closed for now.',
  NOT_FOR_SALE: 'It is no longer for sale.',
  NO_MONEY: 'There is not enough USDC in the account that pays.',
  CHANGED: 'Something changed while you were signing. Look at it again and repeat.',
  LATE: 'The signature expired. Try again.',
  CANCELLED: 'You cancelled it. Nothing was paid.',
  WALLET: 'Your wallet could not sign it. Nothing was paid.',
  BUSY: 'Too many at once. Wait a minute.',
  OFF: 'Gifts are not available right now. Nothing was paid.',
  NETWORK: 'The network did not answer. Look at it again in a moment before you repeat it.',
  DAILY: 'You have given your free gifts for today. You can give more tomorrow.',
  BLOCKED: 'You cannot give a gift in this chat.',
  SESSION: 'Sign in again to give a gift.',
  PENDING: 'It was sent, but the network is taking its time. Look at the chain in a moment before you repeat it.',
} as const;
export type GiftErrorCode = keyof typeof GIFT_ERRORS;
export class GiftError extends Error { constructor(readonly code: GiftErrorCode) { super(GIFT_ERRORS[code]); this.name = 'GiftError'; } }
/** From the name of a contract error, or the words of USDC, to ours. */
export function readRevert(text: string): GiftErrorCode {
  if (/Taken/.test(text)) return 'TAKEN'; if (/SoldOut/.test(text)) return 'SOLD_OUT'; if (/NotForSale/.test(text)) return 'NOT_FOR_SALE'; if (/Closed|EnforcedPause/.test(text)) return 'CLOSED';
  if (/Expired|is expired/.test(text)) return 'LATE'; if (/exceeds balance|InsufficientBalance/.test(text)) return 'NO_MONEY';
  if (/BadSignature|invalid signature|used or canceled|NonexistentToken|NoSuchGift|InvalidReceiver/.test(text)) return 'CHANGED'; return 'NETWORK';
}
