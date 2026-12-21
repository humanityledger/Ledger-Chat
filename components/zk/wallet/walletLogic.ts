/**
 * components/zk/wallet/walletLogic.ts — the wallet screen's rules, without React.
 *
 * Kept apart so they are tested directly (test/unit/aztec/wallet-ui-logic.test.ts):
 * what an amount or a recipient may be, how many fees the Fee Juice covers, and
 * how the activity list is filtered and grouped by day.
 */

import type { Activity } from '@/lib/aztec/wallet/history';
import { AZTEC_WALLET_CONFIG } from '@/lib/aztec/wallet/config';
import { amountTextProblem, formatUnits, parseUnits } from '@/lib/aztec/wallet/amounts';

/** Same pattern as lib/aztec/wallet/client.ts: 0x and 64 hex characters. */
export const isAztecAddressText = (v: string) => /^0x[0-9a-fA-F]{64}$/.test(v.trim());

/**
 * What a person typed, kept as typed: digits and separators only (spaces and letters dropped).
 * A single separator becomes a dot, so a decimal keypad that types "1,5" still works. Nothing is
 * reinterpreted or cut (18 Dec 2026, C01/C02): "1,000.50" used to become 1.0005 and "0.1234567" was
 * cut to 0.123456 without a word. Two separators, an ambiguous "1.000" and too many decimals stay as
 * typed, and amountProblem() says why they cannot be used.
 */
export function cleanAmount(raw: string, _decimals?: number): string {
  let s = raw.replace(/[^\d.,]/g, '');
  if ((s.match(/[.,]/g) ?? []).length === 1) s = s.replace(',', '.');
  if (/^0\d/.test(s)) s = s.replace(/^0+(?=\d)/, '');
  return s.slice(0, 40);
}

export { amountTextProblem };

/** The amount text to send: a single comma read as the decimal point. Call after amountProblem() said null. */
export function amountForSend(text: string): string {
  return amountTextProblem(text) ? text : text.trim().replace(',', '.');
}

/**
 * Why an amount cannot be used, in one short sentence, or null when it can.
 * Empty input is not an error (the button is simply disabled).
 */
export function amountProblem(value: string, decimals: number, max: bigint): string | null {
  if (!value) return null;
  const unclear = amountTextProblem(value);
  if (unclear) return unclear;
  let units: bigint;
  try {
    units = parseUnits(amountForSend(value), decimals);
  } catch (e) {
    return e instanceof Error ? e.message : 'Enter an amount such as 10 or 0.5.';
  }
  if (units > max) return 'More than you have';
  return null;
}

/** Why a recipient cannot be paid, or null. */
export function recipientProblem(to: string, own?: string): string | null {
  if (!to) return null;
  if (!isAztecAddressText(to)) return 'An Aztec address is 0x and 64 characters';
  if (own && to.toLowerCase() === own.toLowerCase()) return 'This is your own address';
  return null;
}

/**
 * How many transactions the Fee Juice balance covers at least, using the most a
 * transaction can cost (minForTx). Null when either number is unknown.
 */
export function feeRunway(balance: bigint | undefined, minForTx: bigint | undefined): number | null {
  if (balance === undefined || minForTx === undefined || minForTx <= 0n) return null;
  const n = balance / minForTx;
  return n > 999n ? 999 : Number(n);
}

/** Money that came in to this wallet (shielding moves your own money into private notes). */
export const isInbound = (a: Activity) => a.kind === 'receive' || a.kind === 'faucet' || a.kind === 'issue';
export const isInFlight = (a: Activity) => a.status === 'proving' || a.status === 'pending';


export type ActivityFilter = 'all' | 'in' | 'out' | 'pending';

export function filterActivity(items: Activity[], f: ActivityFilter): Activity[] {
  if (f === 'in') return items.filter((a) => isInbound(a));
  if (f === 'out') return items.filter((a) => a.kind === 'send' || a.kind === 'unshield');
  if (f === 'pending') return items.filter((a) => isInFlight(a) || a.status === 'failed');
  return items;
}

/** "Today", "Yesterday", or "12 Nov 2026", for the day an entry was created (local time). */
export function dayLabel(ms: number, now = Date.now(), locale?: string): string {
  const d = new Date(ms);
  const today = new Date(now);
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return 'Today';
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';
  // C19: the app's language, not the browser's.
  return d.toLocaleDateString(locale, { day: 'numeric', month: 'short', year: d.getFullYear() === today.getFullYear() ? undefined : 'numeric' });
}

/** Entries grouped by day, newest day first, newest entry first within a day. */
export function groupByDay(items: Activity[], now = Date.now(), locale?: string): Array<{ day: string; items: Activity[] }> {
  const sorted = [...items].sort((a, b) => b.createdAt - a.createdAt);
  const out: Array<{ day: string; items: Activity[] }> = [];
  for (const a of sorted) {
    const day = dayLabel(a.createdAt, now, locale);
    const last = out[out.length - 1];
    if (last && last.day === day) last.items.push(a);
    else out.push({ day, items: [a] });
  }
  return out;
}


/** "12.5 HLC" for an activity entry, or '' when it moved no token. */
/** The symbol an activity moved, for its token mark (USDC and cUSDC show the USDC logo). */
export function activitySymbol(a: Activity): string | null {
  if (!a.token) return a.symbol ?? null;
  return AZTEC_WALLET_CONFIG.tokens.find((x) => x.key === a.token)?.symbol ?? a.token;
}

export function activityAmount(a: Activity): string {
  if (!a.amount) return '';
  // An asset outside the configured tokens (Oxide DAI) carries its own symbol and decimals.
  if (!a.token) {
    if (!a.symbol || a.decimals === undefined) return '';
    try {
      return `${formatUnits(BigInt(a.amount), a.decimals)} ${a.symbol}`;
    } catch {
      return '';
    }
  }
  const t = AZTEC_WALLET_CONFIG.tokens.find((x) => x.key === a.token);
  // C20: a token no longer configured (HLC) is shown with the decimals saved in its entry; without
  // them, no amount rather than one guessed with 18 decimals.
  const decimals = t?.decimals ?? a.decimals;
  if (decimals === undefined) return '';
  try {
    return `${formatUnits(BigInt(a.amount), decimals)} ${t?.symbol ?? a.symbol ?? a.token}`;
  } catch {
    return '';
  }
}

/**
 * The token a send, receive, shield or unshield sheet works with. The listed tokens change after
 * the page loads: cUSDC joins for members of the closed beta once their membership is read
 * (setCusdcBetaVisibility), so a choice fixed at module load pointed at a token that is not listed
 * (23 Nov 2026: the Send sheet showed "0 USDC" next to a 4.55 cUSDC private balance, with no way
 * to pick cUSDC). The user's choice wins while it is listed; otherwise the first listed token that
 * holds a balance of `kind`, else the first listed token.
 */
export function effectiveToken<K extends string>(
  chosen: K | null,
  listed: ReadonlyArray<{ key: K }>,
  balances: ReadonlyArray<{ key: K; privateUnits: bigint; publicUnits: bigint }>,
  kind: 'private' | 'public' | 'any',
  fallback: K,
): K {
  if (chosen !== null && listed.some((t) => t.key === chosen)) return chosen;
  const holds = (k: K) => {
    const b = balances.find((x) => x.key === k);
    if (!b) return false;
    return kind === 'private' ? b.privateUnits > 0n : kind === 'public' ? b.publicUnits > 0n : b.privateUnits + b.publicUnits > 0n;
  };
  return listed.find((t) => holds(t.key))?.key ?? listed[0]?.key ?? fallback;
}
