#!/usr/bin/env node
/**
 * scripts/i18n/fold.mjs: move the translation fragments (lib/i18n/messages/<lang>.d/*.json) into
 * the base files (lib/i18n/messages/<lang>.json). See lib/i18n/fragments.ts.
 *
 *   node scripts/i18n/fold.mjs           shows what it would do, changes nothing
 *   node scripts/i18n/fold.mjs --write   does it: appends the texts, keeps the file format
 *                                        (JSON with a one-space indent and a final newline)
 *                                        and deletes the folded fragments
 *
 * It stops without writing anything if a text is given twice or a fragment is malformed.
 * Run it from the repository root, in its own pull request, when no other pull request adds
 * fragments (or they will need a merge of main).
 */
import { existsSync, readdirSync, readFileSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const LOCALES = ['es', 'de', 'ru', 'zh'];
const NAME_RE = /^[a-z0-9][a-z0-9._-]{0,120}\.json$/;
const write = process.argv.includes('--write');
const dir = join(process.cwd(), 'lib', 'i18n', 'messages');

const readJson = (f) => JSON.parse(readFileSync(f, 'utf8').replace(/^\uFEFF/, ''));
const problems = [];
const plan = [];

for (const lang of LOCALES) {
  const basePath = join(dir, `${lang}.json`);
  const base = readJson(basePath);
  const fragDir = join(dir, `${lang}.d`);
  const names = existsSync(fragDir) ? readdirSync(fragDir).filter((n) => n.endsWith('.json')).sort() : [];
  const merged = { ...base };
  let added = 0;
  for (const n of names) {
    const where = `${lang}.d/${n}`;
    if (!NAME_RE.test(n)) { problems.push(`${where}: bad file name`); continue; }
    let frag;
    try { frag = readJson(join(fragDir, n)); } catch (e) { problems.push(`${where}: not JSON (${e.message})`); continue; }
    if (!frag || typeof frag !== 'object' || Array.isArray(frag)) { problems.push(`${where}: not an object`); continue; }
    for (const [k, v] of Object.entries(frag)) {
      if (!k.trim() || typeof v !== 'string') { problems.push(`${where}: "${k}" is not a text entry`); continue; }
      if (Object.prototype.hasOwnProperty.call(merged, k)) { problems.push(`${where}: "${k}" is already translated`); continue; }
      Object.defineProperty(merged, k, { value: v, enumerable: true, writable: true, configurable: true });
      added++;
    }
  }
  plan.push({ lang, basePath, fragDir, names, merged, added });
}

for (const p of plan) console.log(`${p.lang}: ${p.added} text(s) from ${p.names.length} fragment(s)`);
if (problems.length) {
  console.error(`\nNothing written. Fix these first:\n- ${problems.join('\n- ')}`);
  process.exit(1);
}
if (!write) {
  console.log('\nDry run. Add --write to fold them.');
  process.exit(0);
}
for (const p of plan) {
  if (!p.names.length) continue;
  writeFileSync(p.basePath, JSON.stringify(p.merged, null, 1) + '\n');
  for (const n of p.names) unlinkSync(join(p.fragDir, n));
  if (readdirSync(p.fragDir).length === 0) rmdirSync(p.fragDir);
}
console.log('\nFolded.');
