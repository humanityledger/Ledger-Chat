/**
 * Turns the colours of a source into the brand's: node scripts/brand/apply.mjs [folder...]
 * A branch written before the change can be brought up to date by running it once. Running it again changes nothing.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { hex, rgb, turn } from './palette.mjs';
import { HEX, RGB, isColour, ours } from './files.mjs';

export function applyTo(src) {
  return src
    .replace(HEX, (all, d, at, whole) => { if (!isColour(d, whole[at - 1])) return all; const to = turn(`#${d.length === 8 ? d.slice(0, 6) : d}`) + (d.length === 8 ? d.slice(6) : ''); return /[A-F]/.test(d) && !/[a-f]/.test(d) ? to.toUpperCase() : to; })
    .replace(RGB, (all, fn, r, s1, g, s2, b) => { const c = [r, g, b].map(Number); if (c.some((v) => v > 255)) return all; return `${fn}(${rgb(turn(hex(c))).join(s1)}`; });
}
if (process.argv[1]?.endsWith('apply.mjs')) {
  const roots = process.argv.slice(2); let n = 0;
  for (const f of ours(roots.length ? roots : undefined)) { const a = readFileSync(f, 'utf8'), b = applyTo(a); if (a !== b) { writeFileSync(f, b); n++; } }
  console.log(`${n} files changed`);
}
