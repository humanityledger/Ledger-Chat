/**
 * lib/chat/init-errors.ts: the errors shown when Ledger Chat cannot open the person's messages, and
 * which actions each one offers (V08, V37; prompt «arranque y visibilidad», 18 Dec 2026).
 *
 * V37: PadlockLoader chose its buttons by looking for English words ("Connect your wallet", "limit",
 * "10/10") inside the message, after the message had been translated. In Spanish, Russian, German or
 * Chinese none matched: the device-limit error offered no "Clear this device and retry", and the
 * wallet errors no "Reconnect wallet". The kind is now found by comparing the message with each
 * known text in English and in the reader's language.
 *
 * V08: the texts themselves say in plain words what happened and what to do.
 */

export const INIT_ERROR = {
  signatureDeclined: "You declined the signature in your wallet. Ledger Chat needs it to open your messages on this device. Try again and approve it.",
  limitRevokeFailed: "Your account already has 10 devices, the most XMTP allows, and the oldest could not be signed out automatically. Clear this device and retry, or sign out an old device first.",
  limitFull: "Your account already has 10 devices, the most XMTP allows. Clear this device and retry, or sign out an old device first.",
  moduleFailed: "Part of Ledger Chat did not download. Check your connection and reload the page.",
  notSynced: "Your identity is not synchronized yet. Connect your wallet or keep this browser open while the desktop terminal finishes the handshake.",
  walletLost: "Active wallet connection lost or not detected. Connect your wallet app directly to this browser to proceed.",
  walletLostEarly: "Active wallet connection lost or not detected. Reconnect the wallet you signed in with, or sign out and connect again.",
  engineBlocked: "This browser blocked the encryption engine Ledger Chat needs (WebAssembly). Turn off strict security or Lockdown Mode for this site, or use another browser.",
  openElsewhere: "Ledger Chat is open in another window of this browser, and your messages can be open in only one at a time. Close the other window: this one goes on by itself.",
  notMended: "Your messages are here, but the last one was left half saved and this device could not finish putting it in order. If it is short of space, free some: Ledger Chat tries again by itself.",
  generic: "Ledger Chat could not open your messages ({value}). Try again.",
} as const;

/** 'busy' and 'mending' are tried again by themselves. */
export type InitErrorKind = 'limit' | 'wallet' | 'busy' | 'mending' | 'other';

const LIMIT = [INIT_ERROR.limitRevokeFailed, INIT_ERROR.limitFull];
const WALLET = [INIT_ERROR.notSynced, INIT_ERROR.walletLost, INIT_ERROR.walletLostEarly];

/**
 * The kind of an init error as shown (already translated or not). `translate` is the reader's t():
 * every known text is compared in English and in that language. English words from older messages
 * (a raw SDK error, an earlier build's text) are still recognised.
 */
export function initErrorKind(shown: string, translate: (s: string) => string = (s) => s): InitErrorKind {
  if (!shown) return 'other';
  const is = (list: readonly string[]) => list.some((m) => shown === m || shown === translate(m));
  if (is(LIMIT)) return 'limit';
  if (is(WALLET)) return 'wallet';
  if (is([INIT_ERROR.openElsewhere])) return 'busy';
  if (is([INIT_ERROR.notMended])) return 'mending';
  const lower = shown.toLowerCase();
  if (lower.includes('10/10') || lower.includes('clear this device') || lower.includes('xmtp_limit_reached')) return 'limit';
  if (
    lower.includes('wallet connection lost') || lower.includes('connect your wallet') || lower.includes('unknown signer') ||
    lower.includes('synchronized from desktop') || lower.includes('not yet synchronized') || lower.includes('no active wallet') ||
    lower.includes('connector')
  ) return 'wallet';
  return 'other';
}
