/**
 * E-704 (R6): whether /wallet shows the persistent warning to an unverified account before the temporary Ethereum
 * wallet access closes (lib/access/ethereum-wallet.ts).
 *
 * The risk it weighs: the account holds money (private or public, from the wallet state already loaded; balances are
 * never fetched for this) and has no passkey, so its only key is the Ethereum wallet it signed in with. An unknown
 * passkey answer (null) counts as none, because a missed warning costs more than an extra one.
 *
 * It changes no rule: after the date the wallet still opens to move money out (R6, option B).
 */
import { ethereumAccessOpen } from './ethereum-wallet';

export interface R6WalletWarningInput {
  now?: number;
  verified: boolean;
  /** How many passkeys the account has; null when that could not be read. */
  passkeys: number | null;
  balances: ReadonlyArray<{ privateUnits: bigint; publicUnits: bigint }>;
}

export function r6WalletWarning({ now = Date.now(), verified, passkeys, balances }: R6WalletWarningInput): boolean {
  if (verified || !ethereumAccessOpen(now)) return false;
  if (passkeys !== null && passkeys > 0) return false;
  return balances.some((b) => b.privateUnits > 0n || b.publicUnits > 0n);
}
