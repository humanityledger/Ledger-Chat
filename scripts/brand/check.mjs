/**
 * scripts/brand/check.mjs: keeps the brand whole (docs/design/BRAND.md). Run it with `npm run check:brand`.
 *
 *   1 no colour from the palette that was replaced: what apply.mjs would still change is listed, and the check fails
 *   2 lime never writes on paper: `text-[#c8fa00]` or `color: var(--lime)` needs an ink ground, named on the same line
 *   3 no typeface from outside, and none asked of another company's server
 *   4 no typeface of the device (`ui-monospace`, `-apple-system`): the three faces are ours on every device
 *   5 no pink: apply.mjs has nothing to turn it into, so it has to be chosen by hand
 *   6 Aztec's wordmark is drawn in one place only (components/brand/AztecWordmark.tsx, from lib/brand/aztec.ts), which keeps the rules
 *     Aztec publishes, and its record is in public/brand/README.md
 */
import { existsSync, readFileSync } from 'node:fs';
import { applyTo } from './apply.mjs';
import { HEX, isColour, ours } from './files.mjs';
import { lch } from './palette.mjs';

/** Drawings with a skin or a heart in them. */
const PINK_IS_FINE = /StickerPicker|PhoneShowcase|usernames|wallpapers|themes/;

/** What is wrong in one source. `file` is only used in the message. */
export function problems(file, src) {
  const out = [], now = applyTo(src).split('\n'), lines = src.split('\n');
  lines.forEach((line, i) => {
    const at = `${file}:${i + 1}`;
    if (now[i] !== line) out.push(`${at} a colour from the old palette. Run: node scripts/brand/apply.mjs`);
    if (/(?:\btext-\[#c8fa00\]|(?<![-\w])color:\s*['"]?(?:var\(--(?:lime|hl-lit|ld-lit)\)|#c8fa00))/i.test(line) && !/ink|141900|on-lit|dark|\.lit\b|brand-ok/i.test(line)) out.push(`${at} lime as text: it reads 1.17:1 on paper. Put it on ink, or use it as the ground.`);
    if (/fonts\.(?:googleapis|gstatic)\.com|next\/font\/google/.test(line)) out.push(`${at} a typeface asked of Google. The three faces are in app/fonts (app/fonts.ts).`);
    if (/font(?:-family|Family)['"]?\s*:\s*['"`]?\s*(?:"|')?(?:Inter|Instrument Serif|IBM Plex|JetBrains Mono|Roboto Mono)\b/.test(line)) out.push(`${at} a typeface that is not ours. Use var(--font-text), var(--font-display) or var(--font-code).`);
    if (/font(?:-family|Family)['"]?\s*:\s*['"`]?\s*(?:-apple-system|BlinkMacSystemFont|system-ui|ui-monospace|SFMono|monospace|sans-serif)\b/.test(line)) out.push(`${at} the device's typeface. Use var(--font-text) or var(--font-code).`);
    if (!PINK_IS_FINE.test(file)) for (const m of line.matchAll(HEX)) { if (!isColour(m[1], line[m.index - 1]) || m[1].length < 6) continue; const [, c, h] = lch(`#${m[1].slice(0, 6)}`); if (c > 0.04 && (h > 300 || h < 12)) out.push(`${at} ${m[0]} is a pink: no colour of the brand is near it. Choose one from docs/design/BRAND.md.`); }
  });
  return out;
}
export function run(root = process.cwd()) {
  const bad = ours().filter((f) => existsSync(f)).flatMap((f) => problems(f, readFileSync(f, 'utf8')));
  const mark = readFileSync(`${root}/lib/brand/aztec.ts`, 'utf8'), record = readFileSync(`${root}/public/brand/README.md`, 'utf8');
  for (const [, f] of mark.matchAll(/'(\/brand\/aztec\/[^']+)'/g)) if (!record.includes(`## ${f}`)) bad.push(`lib/brand/aztec.ts shows ${f}, which has no entry in public/brand/README.md`);
  for (const f of ours(['app', 'components', 'lib'])) if (/\/brand\/aztec\//.test(readFileSync(f, 'utf8'))) bad.push(`${f} names a file of Aztec's marks. Use components/brand/AztecWordmark.tsx, which keeps their rules.`);
  return bad;
}
if (process.argv[1]?.endsWith('check.mjs')) {
  const bad = run();
  if (bad.length) { console.error(bad.slice(0, 60).join('\n') + (bad.length > 60 ? `\n… and ${bad.length - 60} more` : '')); console.error(`\nBrand: ${bad.length} to fix.`); process.exit(1); }
  console.log('Brand: whole.');
}
