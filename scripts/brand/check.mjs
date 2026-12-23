/**
 * scripts/brand/check.mjs: keeps the brand whole (docs/design/BRAND.md). Run it with `npm run check:brand`.
 *
 *   1 no colour from the palette that was replaced: what apply.mjs would still change is listed, and the check fails
 *   2 lime never writes on paper: `text-[#c8fa00]` or `color: var(--lime)` needs an ink ground, named on the same line
 *   3 no typeface from outside, and none asked of another company's server
 *   4 Aztec's logo stays off until its written permission is recorded (public/brand/README.md)
 */
import { existsSync, readFileSync } from 'node:fs';
import { applyTo } from './apply.mjs';
import { ours } from './files.mjs';

/** What is wrong in one source. `file` is only used in the message. */
export function problems(file, src) {
  const out = [], now = applyTo(src).split('\n'), lines = src.split('\n');
  lines.forEach((line, i) => {
    const at = `${file}:${i + 1}`;
    if (now[i] !== line) out.push(`${at} a colour from the old palette. Run: node scripts/brand/apply.mjs`);
    if (/(?:\btext-\[#c8fa00\]|(?<![-\w])color:\s*['"]?(?:var\(--(?:lime|hl-lit|ld-lit)\)|#c8fa00))/i.test(line) && !/ink|141900|on-lit|dark|\.lit\b|brand-ok/i.test(line)) out.push(`${at} lime as text: it reads 1.17:1 on paper. Put it on ink, or use it as the ground.`);
    if (/fonts\.(?:googleapis|gstatic)\.com|next\/font\/google/.test(line)) out.push(`${at} a typeface asked of Google. The three faces are in app/fonts (app/fonts.ts).`);
    if (/font(?:-family|Family)['"]?\s*:\s*['"`]?\s*(?:"|')?(?:Inter|Instrument Serif|IBM Plex|JetBrains Mono|Roboto Mono)\b/.test(line)) out.push(`${at} a typeface that is not ours. Use var(--font-text), var(--font-display) or var(--font-code).`);
  });
  return out;
}
export function run(root = process.cwd()) {
  const bad = ours().filter((f) => existsSync(f)).flatMap((f) => problems(f, readFileSync(f, 'utf8')));
  if (!/aztec:\s*null/.test(readFileSync(`${root}/lib/landing/content.ts`, 'utf8')) && !/written brand rules for this use[^\n]*recorded/i.test(readFileSync(`${root}/public/brand/README.md`, 'utf8'))) bad.push("lib/landing/content.ts shows Aztec's logo without its written permission in public/brand/README.md");
  return bad;
}
if (process.argv[1]?.endsWith('check.mjs')) {
  const bad = run();
  if (bad.length) { console.error(bad.slice(0, 60).join('\n') + (bad.length > 60 ? `\n… and ${bad.length - 60} more` : '')); console.error(`\nBrand: ${bad.length} to fix.`); process.exit(1); }
  console.log('Brand: whole.');
}
