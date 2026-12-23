/**
 * What the chat's «Scan a code» does with a code (design 049, 23 Dec 2026).
 *
 * It recognises two kinds, and the sheet lists exactly these two:
 *   - a device: the code a computer shows to sign in (`?s=`, `?uuid=`, `session=`, ledgerchat.org/connect);
 *   - a contact: a Ledger Chat profile link or @username, or any wallet's address code
 *     (bare address, EIP-681 URI, wallet or explorer link, reduced to the address).
 * Anything else (a community invite, an Aztec payment request, free text) is not opened.
 * The board also listed communities and payments; the chat's scanner does neither, so they are not shown.
 */
import { walletAddressFromQr } from '@/lib/chat/wallet-qr';
import { looksLikeUsername } from '@/lib/chat/usernames';

export type ChatScanKind = 'device' | 'contact';

export type ChatScan =
  | { kind: 'device' }
  | { kind: 'contact'; peer: string; wallet: string | null }
  | { kind: 'none' };

/** The kinds the sheet says it recognises, in the order it shows them. */
export const CHAT_SCAN_RECOGNISES: readonly ChatScanKind[] = ['contact', 'device'];

/** The sign-in code a computer shows (the same tests the scanner used before 049). */
export function isComputerSignInCode(text: string): boolean {
  return text.includes('?s=') || text.includes('?uuid=') || text.includes('ledgerchat.org/connect') || text.includes('session=');
}

export function classifyChatScan(text: string): ChatScan {
  if (isComputerSignInCode(text)) return { kind: 'device' };
  const trimmed = text.trim();
  // A Ledger Chat link or @username goes through as it is; any other wallet's code is reduced to the address.
  const isLedgerLink = /ledgerchat\.org\/u|^@/i.test(trimmed);
  const wallet = isLedgerLink ? null : walletAddressFromQr(text);
  if (!isLedgerLink && !wallet && !looksLikeUsername(trimmed)) return { kind: 'none' };
  return { kind: 'contact', peer: wallet ?? text, wallet };
}
