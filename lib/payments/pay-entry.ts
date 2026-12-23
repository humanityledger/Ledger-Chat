/**
 * lib/payments/pay-entry.ts: where the "Send a private payment" entry shows in a conversation
 * (PROMPT_PAGOS_SOLVENCIA_Y_POSTCUANTICO A.2, 17 Dec 2026).
 *
 * Found in A.1: the header's Pay button was `hidden lg:flex`, so on any screen under 1024 px the
 * only way to pay was the attach drawer ("+") or the contact sheet. The operator, who uses a phone, saw
 * no way to send money from a chat.
 *
 * This decides visibility only. Whether a payment may go out is decided, as before, by
 * lib/payments/direct-private.ts (G7, caps, acknowledgements, value mode) and explained by
 * payBlocker in lib/payments/address-share.ts: a visible entry is never a permitted payment.
 */

export interface PayEntryContext {
  /** The open conversation is a DM with one person (the same test as the "/" commands). */
  isDm: boolean;
  /** The open conversation is a group or community. */
  isGroup: boolean;
  /** Settings → Payments → "Payments in chats" (lib/settings/schema.ts, default true). */
  paymentsEnabled: boolean;
  /** The person blocked this contact (they cannot message, so no payment card could be posted). */
  peerBlocked: boolean;
}

export interface ComposerState {
  /** The message field holds text: the field needs the width. */
  hasDraft: boolean;
  /** A voice message is being recorded. */
  recording: boolean;
}

/** Same rule as `commandCtx.isDm` in LedgerChatV2: a DM peer is an Ethereum-style address. */
export function isDmPeer(peer: string | null | undefined): boolean {
  return typeof peer === 'string' && /^0x[0-9a-fA-F]{40}$/.test(peer);
}

/** Whether the conversation offers a private payment at all (header, composer, drawer). */
export function offersPayment(c: PayEntryContext): boolean {
  return c.paymentsEnabled && c.isDm && !c.isGroup && !c.peerBlocked;
}

/**
 * The round Pay button beside "+" in the composer, from 375 to 1023 px (the header has its own
 * from 1024 px; under 375 px the field would be too narrow, so the "+" drawer keeps the entry). It steps aside while the person writes or records, so the field keeps
 * its width on a 320 px screen; the "+" drawer still has the entry then.
 */
export function showsComposerPay(c: PayEntryContext, s: ComposerState): boolean {
  return offersPayment(c) && !s.hasDraft && !s.recording;
}
