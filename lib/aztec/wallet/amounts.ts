/**
 * Exact conversion between what a person types ("12.5") and token base units
 * (12500000n for 6 decimals). No floating point anywhere: a payment amount is
 * never allowed to drift by a rounding error.
 */

const AMOUNT_RE = /^(\d+)(?:\.(\d+))?$/;

export function parseUnits(input: string, decimals: number): bigint {
  const clean = input.trim();
  // IR-03 (internal security review, 18 Nov 2026): commas used to be stripped as thousand
  // separators, so "1,5" (1.5 in Spanish) became 15, and "1.000,5" left by a field that rewrites
  // only the first comma became 1.0005. A comma means different things in different locales:
  // it is refused, never guessed.
  if (clean.includes(',')) throw new Error('Use a dot for decimals, such as 1.5, without thousand separators.');
  const m = AMOUNT_RE.exec(clean);
  if (!m) throw new Error('Enter an amount such as 10 or 0.5.');
  const whole = m[1];
  const frac = m[2] ?? '';
  if (frac.length > decimals) throw new Error(`This token has ${decimals} decimal places.`);
  const units = BigInt(whole) * 10n ** BigInt(decimals) + BigInt((frac + '0'.repeat(decimals)).slice(0, decimals) || '0');
  if (units <= 0n) throw new Error('The amount must be greater than zero.');
  // Aztec token balances are u128.
  if (units >= 2n ** 128n) throw new Error('That amount is too large.');
  return units;
}

export function formatUnits(units: bigint, decimals: number, maxFraction = 6): string {
  const neg = units < 0n;
  const abs = neg ? -units : units;
  const base = 10n ** BigInt(decimals);
  const whole = abs / base;
  let frac = (abs % base).toString().padStart(decimals, '0').slice(0, Math.min(decimals, maxFraction));
  frac = frac.replace(/0+$/, '');
  // C18: an amount below what is shown is not "0" (0.0000004 ETH read as nothing held).
  if (whole === 0n && !frac && abs > 0n && maxFraction < decimals) {
    return `${neg ? '-' : ''}<0.${'0'.repeat(Math.max(0, maxFraction - 1))}1`;
  }
  const wholeStr = whole.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${neg ? '-' : ''}${wholeStr}${frac ? '.' + frac : ''}`;
}

/**
 * Why typed text is not a clear amount, before its value is read, or null (18 Dec 2026, C01/C27).
 * Two separators ("1,000.50") or a single one followed by exactly three digits after a whole part of
 * 1-999 ("1.000", "1,000": a thousand, or one?) are refused, never guessed. A single comma is the
 * decimal point of a keypad set to a comma locale ("1,5").
 */
export function amountTextProblem(text: string): string | null {
  const t = text.trim();
  if (!t) return null;
  if ((t.match(/[.,]/g) ?? []).length > 1) return AMOUNT_SAYS.separators;
  if (/^[1-9]\d{0,2}[.,]\d{3}$/.test(t)) return AMOUNT_SAYS.thousand;
  return null;
}

/** parseUnits for text a person typed: refuses an unclear amount and reads a single comma as the point. */
export function parseAmountText(text: string, decimals: number): bigint {
  const unclear = amountTextProblem(text);
  if (unclear) throw new Error(unclear);
  return parseUnits(text.trim().replace(',', '.'), decimals);
}

/** Why typed text is not an amount, as the forms say it. test/unit/payments/typed-amount.test.ts checks that each one has its four translations. */
export const AMOUNT_SAYS = {
  separators: 'Use one decimal point and no thousand separators, such as 1000.5.',
  thousand: 'Write a thousand as 1000, and decimals with a point, such as 1.5.',
  form: 'Enter an amount such as 10 or 0.5.',
  decimals: 'Too many decimals: {n} at most.',
  large: 'That amount is too large.',
} as const;

export interface TypedAmount {
  /** Base units to send, or null: there is nothing to send. */
  units: bigint | null;
  /** The same number with a point, for the button, the wallet's text and the message in the chat: never the text as it was typed. */
  text: string;
  /** Why not, to be shown under the field, with its values. Null too when nothing, or still a zero, is typed. */
  problem: { says: string; vars?: { n: number } } | null;
}

/**
 * What a person typed as an amount, read in one way by every form that signs with an Ethereum wallet (26 Dec 2026): the same rule as the
 * private wallet's. Each had its own reader before, and "1,000" or "1.000", a thousand for half of the world, was one; viem's reader also
 * rounds the decimals that a token does not have, so the amount signed was not the one on the screen.
 */
export function typedAmount(text: string, decimals: number): TypedAmount {
  const typed = text.trim().replace(/[.,]$/, ''); // "1." is somebody still typing
  const no = (says: string | null, vars?: { n: number }): TypedAmount => ({ units: null, text: typed, problem: says === null ? null : { says, ...(vars && { vars }) } });
  if (!typed) return no(null);
  const unclear = amountTextProblem(text); // with that last mark: "1,5," has two
  if (unclear) return no(unclear);
  const plain = typed.replace(',', '.');
  if (!AMOUNT_RE.test(plain) || /^0\d/.test(plain)) return no(AMOUNT_SAYS.form);
  if ((plain.split('.')[1] ?? '').length > decimals) return no(AMOUNT_SAYS.decimals, { n: decimals });
  if (/^[0.]+$/.test(plain)) return no(null);
  try { return { units: parseUnits(plain, decimals), text: plain, problem: null }; } catch { return no(AMOUNT_SAYS.large); }
}
