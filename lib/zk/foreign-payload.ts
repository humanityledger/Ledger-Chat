/**
 * lib/zk/foreign-payload.ts — reads the JSON of a card that another person wrote.
 *
 * The older cards (`__ZK_INVOICE__:`, `__ZK_TIP__:`, `__ZK_STREAM__:`…) carry plain JSON, and any XMTP
 * client can send any text. `JSON.parse(x) as Type` is a promise to the compiler, not a check: every
 * field is checked here for its type, length and range before a component sees it. What does not fit
 * is null, and the caller draws the card as "not readable".
 *
 * Pure: no storage, no network.
 */

/** Longer than any card this app ever wrote. */
export const MAX_FOREIGN_JSON = 32_000;
const TOKENS = ['DAI', 'USDC', 'ETH'] as const;
export type ForeignToken = (typeof TOKENS)[number];
export type ForeignObject = Record<string, unknown>;

/** The object after `prefix`, or null: another prefix, too long, not JSON, or not a plain object. */
export function foreignObject(content: unknown, prefix: string): ForeignObject | null {
  if (typeof content !== 'string' || !content.startsWith(prefix) || content.length > MAX_FOREIGN_JSON) return null;
  try {
    // Invoices were written with one or more colons after the prefix.
    const v: unknown = JSON.parse(content.slice(prefix.length).replace(/^:+/, ''));
    return v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as ForeignObject) : null;
  } catch {
    return null; // not JSON
  }
}

/** Text up to `max` characters; undefined for anything else. */
export const text = (v: unknown, max = 200): string | undefined => (typeof v === 'string' && v.length <= max ? v : undefined);

/** A finite number inside [min, max]; undefined for anything else. */
export const num = (v: unknown, min: number, max: number): number | undefined =>
  typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? v : undefined;

/** A moment a Date can hold and print, in milliseconds. */
export const moment = (v: unknown): number | undefined => num(v, 0, 8_000_000_000_000);

/** A plain decimal amount, as the app writes them: digits and at most one point. */
export const amount = (v: unknown): string | undefined => {
  const s = text(v, 40);
  return s !== undefined && /^\d{1,24}(\.\d{1,18})?$/.test(s) ? s : undefined;
};

export const token = (v: unknown): ForeignToken | undefined => TOKENS.find((t) => t === v);

export function oneOf<T extends string>(v: unknown, allowed: readonly T[]): T | undefined {
  return allowed.find((a) => a === v);
}

