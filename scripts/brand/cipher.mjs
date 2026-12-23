/**
 * Draws the texture of the brand: what a conversation of Ledger Chat looks like to the network that carries it.
 *
 *   node scripts/brand/cipher.mjs
 *
 * One tile of hexadecimal characters, 960 by 720, that repeats without a seam, in three inks: for Paper, for Ink and for
 * Lime. An SVG with positions for every character, so it is sharp on every screen and weighs a few kilobytes; the letters
 * are the device's own monospaced ones. It is made from a fixed seed: the same command gives the same file.
 */
import { writeFileSync } from 'node:fs';
import { INK, LIME } from './palette.mjs';

const W = 960, H = 720, COL = 16, ROW = 30, HEX = '0123456789abcdef';
let seed = 20261223; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
/** Characters come in runs, as bytes do, with silence between them. */
function row() {
  const xs = [], cs = []; let c = Math.floor(rnd() * 4);
  while (c < W / COL) { const run = 2 + Math.floor(rnd() * 7); for (let i = 0; i < run && c < W / COL; i++, c++) { xs.push(c * COL); cs.push(HEX[Math.floor(rnd() * 16)]); } c += 1 + Math.floor(rnd() * 5); }
  return { xs, cs };
}
const rows = Array.from({ length: H / ROW }, (_, r) => ({ y: r * ROW + 20, o: [1, 0.72, 0.5][Math.floor(rnd() * 3)], ...row() }));
for (const [name, fill, alpha] of [['paper', INK, 0.075], ['ink', LIME, 0.2], ['lime', INK, 0.14]]) {
  const body = rows.map((r) => `<text y="${r.y}" fill-opacity="${r.o}" x="${r.xs.join(' ')}">${r.cs.join('')}</text>`).join('');
  writeFileSync(`public/brand/ledger-chat/cipher-${name}.svg`, `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><g fill="${fill}" opacity="${alpha}" font-family="ui-monospace,Menlo,Consolas,'Liberation Mono',monospace" font-size="17">${body}</g></svg>\n`);
}
console.log('public/brand/ledger-chat/cipher-{paper,ink,lime}.svg');
