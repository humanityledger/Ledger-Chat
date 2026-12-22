/**
 * lib/gifts/catalogue.ts: the gifts of Ledger Chat (docs/gifts/README.md, 22 Dec 2026).
 *
 * A gift is one of five, in a finish, on a backdrop and with a symbol. Its number on chain is exactly that, so two
 * alike cannot exist. Nobody pays for a surprise: whoever gives it chooses all of it and sees it before paying.
 *
 * Prices and quantities here are what the operator would open a series with; once it is open, the contract
 * decides (contracts/gifts/LedgerChatGifts.sol) and the app reads them from it.
 */

export type GiftKind = 'letter' | 'globe' | 'heart' | 'owl' | 'crossing';
export interface GiftFinish { name: string; /** USDC, base units (6 decimals). */ price: bigint; cap: number }
export interface Gift { kind: GiftKind; name: string; line: string; finishes: readonly GiftFinish[] }
export interface GiftBackdrop { name: string; center: string; edge: string; /** Text over it. */ ink: string; /** The symbols around the gift. */ mark: string }
export interface GiftSymbol { name: string; /** One path in a 24 by 24 box. */ path: string }

const usd = (n: number): bigint => BigInt(Math.round(n * 1_000_000));
/** Names in the order of components/gifts/three/finishes.ts, from the most to the least common. */
const finishes = (names: readonly string[], prices: readonly number[], caps: readonly number[]): GiftFinish[] => names.map((name, i) => ({ name, price: usd(prices[i]), cap: caps[i] }));

/** The five gifts. Each is a series of the contract, in this order: the letter is series 1. */
export const GIFTS: readonly Gift[] = [
  { kind: 'letter', name: 'Sealed letter', line: 'Touch the seal and it opens.', finishes: finishes(['Ivory', 'Rose', 'Midnight', 'Forest', 'Lilac', 'Gilded'], [2.99, 3.99, 4.99, 6.99, 12.99, 29.99], [576, 480, 384, 240, 120, 48]) },
  { kind: 'globe', name: 'First snow', line: 'Turn it and it snows.', finishes: finishes(['Walnut', 'Cherry', 'Ink', 'Porcelain', 'Violet', 'Gilded'], [6.99, 7.99, 9.99, 14.99, 24.99, 59.99], [480, 384, 288, 192, 96, 36]) },
  { kind: 'heart', name: 'Secret heart', line: 'Only its key opens it.', finishes: finishes(['Ruby', 'Blush', 'Sapphire', 'Emerald', 'Obsidian', 'Pearl'], [9.99, 11.99, 14.99, 19.99, 39.99, 89.99], [384, 288, 216, 144, 72, 24]) },
  { kind: 'owl', name: 'Night owl', line: 'Awake while you sleep.', finishes: finishes(['Dusk', 'Barn', 'Snow', 'Moss', 'Rose', 'Onyx'], [14.99, 16.99, 19.99, 29.99, 59.99, 129.99], [288, 216, 168, 108, 54, 18]) },
  { kind: 'crossing', name: 'The crossing', line: 'The mark of Ledger Chat, as a jewel.', finishes: finishes(['Classic', 'Coral', 'Lagoon', 'Amethyst', 'Night', 'Solid gold'], [39.99, 44.99, 49.99, 69.99, 129.99, 299.99], [144, 108, 84, 54, 27, 9]) },
];

const STONES = 'Set with stones', LIGHT = 'Light behind it';
/** What the three scarcest finishes have and the others do not. The drawing is in components/gifts/three. */
const MORE: Readonly<Record<GiftKind, readonly (readonly string[])[]>> = {
  letter: [['Gold corners'], ['Gold corners', STONES], ['Gold corners', STONES, LIGHT]],
  globe: [[STONES], [STONES, 'Gold leaves hold the glass'], [STONES, 'Gold leaves hold the glass', 'Golden snow', LIGHT]],
  heart: [[STONES], [STONES, 'Stones on its branches'], [STONES, 'Stones on its branches', LIGHT]],
  owl: [[STONES], [STONES, LIGHT], [STONES, LIGHT]],
  crossing: [[STONES], [STONES, 'Stones circle it'], [STONES, 'Stones circle it', LIGHT]],
};
export const extras = (gift: number, finish: number): readonly string[] => MORE[GIFTS[gift].kind][finish - 3] ?? [];

const b = (name: string, center: string, edge: string, ink = '#ffffff', mark = '#000000'): GiftBackdrop => ({ name, center, edge, ink, mark });
export const BACKDROPS: readonly GiftBackdrop[] = [
  b('Ink', '#3a3f4c', '#15171c', '#ffffff', '#ffffff'), b('Porcelain', '#ffffff', '#e4e0d4', '#15171c'), b('First light', '#fdeee0', '#efbfae', '#3a1a10'), b('Blue hour', '#dbe8fb', '#8fb0e2', '#0e2146'),
  b('Golden hour', '#fff0c4', '#f0a65a', '#3d1c02'), b('Rain', '#5b7592', '#24344a'), b('Neon', '#7b2f9d', '#1b0b33', '#ffffff', '#ff8ac4'), b('Aurora', '#1d6b5e', '#07131f', '#ffffff', '#7ff5c8'),
  b('Orbit', '#3f3a9c', '#0b0c22', '#ffffff', '#ffffff'), b('Mint', '#d9f5ea', '#7fcdb2', '#06372a'), b('Moss', '#56732f', '#25360f'), b('Olive', '#716c3a', '#38351a'),
  b('Lagoon', '#1a7681', '#0a3a44'), b('Sky', '#d5ecff', '#79b6ee', '#08264a'), b('Cobalt', '#3b5fd6', '#152a78'), b('Lilac', '#ece0ff', '#b79be8', '#2b1258'),
  b('Plum', '#8a3a86', '#3a1140'), b('Bubblegum', '#ffe0ee', '#f29cc3', '#4a0c2c'), b('Coral', '#ffd9cc', '#f2886c', '#461205'), b('Cherry', '#b3263f', '#52091a'),
  b('Terracotta', '#a8532f', '#4d2010'), b('Cocoa', '#7d5a42', '#37241a'), b('Sand', '#f7ecd3', '#d8bd86', '#3a2a0c'), b('Gold leaf', '#ffe59a', '#c8902a', '#2e1d00'),
];

const s = (name: string, path: string): GiftSymbol => ({ name, path });
export const SYMBOLS: readonly GiftSymbol[] = [
  s('Bubble', 'M5 3h14a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3h-7l-6 5v-5H5a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3z'),
  s('Tick', 'M20 5L9 16 4 11l-2.5 2.5L9 21 22.5 7.5z'),
  s('Heart', 'M12 21C5 16 2 12 2 8.5A5.5 5.5 0 0 1 12 6a5.5 5.5 0 0 1 10 2.5C22 12 19 16 12 21z'),
  s('Lock', 'M7 10V8a5 5 0 0 1 10 0v2h2a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1zM10 10h4V8a2 2 0 0 0-4 0z'),
  s('Key', 'M8 7a5 5 0 1 0 4.6 7H15v3h3v-3h4v-4h-9.4A5 5 0 0 0 8 7zM8 10.5a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3z'),
  s('Star', 'M12 2l3 7 7 .5-5.5 5 2 7.5-6.5-4-6.5 4 2-7.5-5.5-5L9 9z'),
  s('Moon', 'M14 2A10 10 0 1 0 22 16 9 9 0 0 1 14 2z'),
  s('Sun', 'M12 7a5 5 0 1 1 0 10 5 5 0 0 1 0-10zM11 1h2v4h-2zM11 19h2v4h-2zM1 11h4v2H1zM19 11h4v2h-4zM3 5l2-2 3 3-2 2zM16 18l2-2 3 3-2 2zM3 19l3-3 2 2-3 3zM16 6l3-3 2 2-3 3z'),
  s('Bolt', 'M14 1L4 14h6l-1 9 11-14h-7z'),
  s('Drop', 'M12 2c5 6 7 9 7 13a7 7 0 0 1-14 0c0-4 2-7 7-13z'),
  s('Leaf', 'M20 3c1 9-2 16-10 16-1 0-3 0-4-1l-2 3-2-1 3-4C3 9 9 4 20 3zM8 15c3-4 6-6 9-7-5 0-8 3-9 7z'),
  s('Cloud', 'M7 19a5 5 0 0 1-1-9.9A6.5 6.5 0 0 1 18.5 10.5 4.3 4.3 0 0 1 18 19z'),
  s('Note', 'M9 4l11-2v13.5a3.3 3.3 0 1 1-2-3V6l-7 1.5V18a3.3 3.3 0 1 1-2-3z'),
  s('Camera', 'M8 4h8l1.5 2.5H20A1.5 1.5 0 0 1 21.5 8v10.5A1.5 1.5 0 0 1 20 20H4a1.5 1.5 0 0 1-1.5-1.5V8A1.5 1.5 0 0 1 4 6.5h2.5zM12 9a4 4 0 1 0 0 8 4 4 0 0 0 0-8z'),
  s('Handset', 'M6.5 2.5l3.5 5-2 2.5c1 2.5 3.5 5 6 6l2.5-2 5 3.5c-.5 2.5-2 4-4.5 4C9.5 21.5 2.5 14.5 2.5 7c0-2.5 1.5-4 4-4.5z'),
  s('Plane', 'M22 2L1.5 10.5l6 2.5L18 6l-8 8.5V21l3.5-4 5 2z'),
  s('Crown', 'M2 7l5 4 5-7 5 7 5-4-2 12H4z'),
  s('Bell', 'M12 2a6 6 0 0 1 6 6v5l2.5 4h-17L6 13V8a6 6 0 0 1 6-6zM9.5 19h5a2.5 2.5 0 0 1-5 0z'),
  s('Spark', 'M12 1c1 7 4 10 11 11-7 1-10 4-11 11-1-7-4-10-11-11 7-1 10-4 11-11z'),
  s('Flower', 'M12 1.5a4 4 0 0 1 4 4 4 4 0 1 1 3 7.5 4 4 0 1 1-5 6 4 4 0 1 1-6.5-3A4 4 0 1 1 6 8a4 4 0 0 1 2.5-3A4 4 0 0 1 12 1.5z'),
  s('Paw', 'M12 11c3 0 6 3 6 6.5 0 2-1.5 3-3 3-1 0-2-.5-3-.5s-2 .5-3 .5c-1.5 0-3-1-3-3C6 14 9 11 12 11zM5 8a2 3 0 1 1 0 6 2 3 0 0 1 0-6zM9 3a2 3 0 1 1 0 6 2 3 0 0 1 0-6zM15 3a2 3 0 1 1 0 6 2 3 0 0 1 0-6zM19 8a2 3 0 1 1 0 6 2 3 0 0 1 0-6z'),
  s('Cube', 'M12 1.5l9.5 5v11L12 22.5l-9.5-5v-11zM12 4L6 7.5l6 3.5 6-3.5zM5 9.5V16l6 3.5V13z'),
  s('Planet', 'M12 5a7 7 0 0 1 6.5 4.5c2.5-.5 4-.5 4.5.5.5 1.5-3 4-8 5.5-5.5 2-13.5 3.5-14.5 1-.5-1 1-2.5 3.5-4L5 12a7 7 0 0 1 7-7z'),
  s('Overlap', 'M9 3.5a6.5 6.5 0 0 1 6 4 6.5 6.5 0 1 1-6 9 6.5 6.5 0 1 1 0-13zM14.8 10A4 4 0 0 0 9.5 14 6.5 6.5 0 0 0 14.8 10z'),
];

export interface GiftParts { gift: number; finish: number; backdrop: number; symbol: number }

/** Its number on chain: series (from 1), finish, backdrop and symbol, 16 bits each. */
export const giftId = (g: GiftParts): bigint => (BigInt(g.gift + 1) << 48n) | (BigInt(g.finish) << 32n) | (BigInt(g.backdrop) << 16n) | BigInt(g.symbol);
/** What a number says, or null if this app does not know that gift. */
export function giftParts(id: bigint): GiftParts | null {
  if (id < 0n || id >> 64n) return null;
  const g = { gift: Number(id >> 48n) - 1, finish: Number((id >> 32n) & 0xffffn), backdrop: Number((id >> 16n) & 0xffffn), symbol: Number(id & 0xffffn) };
  return GIFTS[g.gift]?.finishes[g.finish] && g.backdrop < BACKDROPS.length && g.symbol < SYMBOLS.length ? g : null;
}
/** The number as the messages carry it: decimal digits only. */
export function readGiftId(v: unknown): bigint | null { if (typeof v !== 'string' || !/^[1-9][0-9]{0,19}$/.test(v)) return null; const id = BigInt(v); return giftParts(id) ? id : null; }
export const seriesCap = (gift: number): number => GIFTS[gift].finishes.reduce((n, f) => n + f.cap, 0);
/** How rare a finish is: how many of the series can ever be of it. It is a quantity, not a chance. */
export function share(cap: number, of: number): string { const p = (cap / of) * 100; return `${p >= 10 ? Math.round(p) : p >= 1 ? Math.round(p * 10) / 10 : Math.round(p * 100) / 100}%`; }
/** Base units of USDC as people write them. */
export function usdcText(units: bigint): string { const t = units.toString().padStart(7, '0'); return `${t.slice(0, -6)}.${t.slice(-6, -4)}`; }
