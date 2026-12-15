/**
 * lib/beta/access-summary.ts: what /beta says is open and what needs an invitation (design 009, wave 33).
 *
 * Pure, so the page and its tests read the same answer. Messages, calls and communities are not part of the
 * beta: any signed-in account uses them (lib/access/ethereum-wallet.ts, lib/personhood/config.ts). Only
 * private cUSDC payments need an invitation, with caps (lib/beta/cusdc-beta.ts). Until ETHEREUM_ACCESS_UNTIL
 * an Ethereum wallet also signs in, without the verified-person mark; after that instant the sentence is gone
 * by itself, with no release needed. The board's [FECHA DE FIN DE LA BETA] is not in the code, so it is not said.
 */
import { ETHEREUM_ACCESS_UNTIL, ethereumAccessOpen } from '@/lib/access/ethereum-wallet';

export type BetaAccessRow = { label: string; state: string; kind: 'ok' | 'warn' };

/** The three rows of the board, in its order. Labels are i18n keys. */
export const BETA_ACCESS_ROWS: readonly BetaAccessRow[] = [
  { label: 'Messages and calls', state: 'Open', kind: 'ok' },
  { label: 'Communities', state: 'Open', kind: 'ok' },
  { label: 'Private payments', state: 'By invitation', kind: 'warn' },
];

export const ETHEREUM_ENTRY_NOTE = 'Until {date} you can also sign in with an Ethereum wallet, without the verified-person mark.';
export const PAYMENTS_NOTE = 'Private payments are only for invited people, with limits.';

/** The Ethereum sign-in sentence while that access is open, or null once it has closed (or the date is broken). */
export function ethereumEntryNote(now: number = Date.now(), until: string = ETHEREUM_ACCESS_UNTIL): { key: string; until: Date } | null {
  if (!ethereumAccessOpen(now, until)) return null;
  return { key: ETHEREUM_ENTRY_NOTE, until: new Date(Date.parse(until)) };
}

/** The last day of the access, as people read it: the UTC calendar day, in the page language. */
export function formatAccessDate(until: Date, locale: string): string {
  try {
    return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(until);
  } catch {
    return until.toISOString().slice(0, 10);
  }
}
