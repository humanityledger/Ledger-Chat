/** lib/gifts/picture.ts: the still picture of a gift, as an SVG around the image of its finish (public/gifts). */
import { BACKDROPS, GIFTS, SYMBOLS, type GiftParts } from './catalogue';

export const stillOf = (g: Pick<GiftParts, 'gift' | 'finish'>): string => `/gifts/${GIFTS[g.gift].kind}-${g.finish}.webp`;
/** Where the symbols go around the gift, in a box of 400: x, y, size and how faint. */
export const MARKS: readonly (readonly [x: number, y: number, size: number, alpha: number])[] = ([[8, 150, 30, 0.17, 0.2], [11, 204, 26, 0.11, 0], [14, 262, 23, 0.07, 0.26]] as const)
  .flatMap(([n, r, size, alpha, turn]) => Array.from({ length: n }, (_, i) => { const a = turn + (i / n) * Math.PI * 2; return [Math.round((200 + Math.cos(a) * r - size / 2) * 10) / 10, Math.round((200 + Math.sin(a) * r - size / 2) * 10) / 10, size, alpha] as const; }));
/** The backdrop and its symbols, for inside an SVG of 400 by 400. `id` must be different for each on a page. */
export function backdropSvg(g: Pick<GiftParts, 'backdrop' | 'symbol'>, id: string): string {
  const b = BACKDROPS[g.backdrop], s = SYMBOLS[g.symbol];
  return `<defs><radialGradient id="${id}b" cx=".5" cy=".5" r=".72"><stop offset="0" stop-color="${b.center}"/><stop offset="1" stop-color="${b.edge}"/></radialGradient><path id="${id}m" d="${s.path}" fill="${b.mark}" fill-rule="evenodd"/></defs><rect width="400" height="400" fill="url(#${id}b)"/>`
    + MARKS.map(([x, y, size, alpha]) => `<use href="#${id}m" transform="translate(${x} ${y}) scale(${Math.round((size / 24) * 1000) / 1000})" opacity="${alpha}"/>`).join('');
}
