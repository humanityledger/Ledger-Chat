#!/usr/bin/env node
/**
 * scripts/page-strings.mjs
 *
 * The texts that each light page can show (lib/i18n/page-strings.json), so that it carries only those and not the dictionary
 * of the language, which weighs over 700 KB. It starts at the page's file, follows its imports, and keeps every string written
 * in them that is a key of the dictionaries: more than the page needs, never less. A light page gets no other text, so one
 * that is missing would show in English: test/unit/i18n/page-strings.test.ts fails when the list is out of date.
 *
 *   node scripts/page-strings.mjs          # rewrite the lists
 *   node scripts/page-strings.mjs --check  # exit 1 if they are out of date
 */
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';
import ts from 'typescript';

const OUT = 'lib/i18n/page-strings.json';
/** Drawn around any page: errors, not found, the transition. */
const COMMON = ['app/template.tsx', 'app/error.tsx', 'app/not-found.tsx'];
/** The trees of app/layout.tsx that have no app shell (middleware.ts). /lab is always in English and needs none. */
const PAGES = {
  agent: ['app/agent/chat/page.tsx'],
  mobile: ['app/page.tsx'],
  bare: ['app/play/page.tsx'],
};
/** What the Android app 1.0 says instead of a text about money. Every page loads the file; only the page the app opens needs the texts, and only those of its own. */
const EDITION = 'lib/edition/copy.ts';
const IN_THE_APP = ['agent'];

const keys = new Set();
for (const l of ['es', 'de', 'ru', 'zh']) {
  const dir = join('lib/i18n/messages', `${l}.d`);
  for (const f of [join('lib/i18n/messages', `${l}.json`), ...(existsSync(dir) ? readdirSync(dir).map((x) => join(dir, x)) : [])]) if (f.endsWith('.json')) for (const k of Object.keys(JSON.parse(readFileSync(f, 'utf8')))) keys.add(k);
}

const find = (p) => [p, `${p}.tsx`, `${p}.ts`, `${p}.jsx`, `${p}.js`, `${p}/index.tsx`, `${p}/index.ts`].find((x) => existsSync(x) && statSync(x).isFile());
const read = new Map();
/** The strings and the imports of a file, read by the compiler and not by eye: a quote in a comment changes nothing. */
function look(file) {
  if (read.has(file)) return read.get(file);
  const out = { texts: new Set(), imports: [] };
  const src = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, false, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const go = (from) => { const p = from.startsWith('@/') ? from.slice(2) : from.startsWith('.') ? normalize(join(dirname(file), from)) : null; const f = p && find(p); if (f && /\.(jsx?|tsx?)$/.test(f)) out.imports.push(f); };
  const walk = (n) => {
    if (ts.isStringLiteralLike(n)) { if (keys.has(n.text)) out.texts.add(n.text); }
    else if (ts.isJsxText(n)) { const s = n.text.trim(); if (keys.has(s)) out.texts.add(s); }
    if ((ts.isImportDeclaration(n) || ts.isExportDeclaration(n)) && n.moduleSpecifier && !(ts.isImportDeclaration(n) && n.importClause?.isTypeOnly)) go(n.moduleSpecifier.text);
    if (ts.isCallExpression(n) && n.expression.kind === ts.SyntaxKind.ImportKeyword && n.arguments[0] && ts.isStringLiteralLike(n.arguments[0])) go(n.arguments[0].text);
    ts.forEachChild(n, walk);
  };
  walk(src);
  read.set(file, out);
  return out;
}

const instead = [];
ts.forEachChild(ts.createSourceFile(EDITION, readFileSync(EDITION, 'utf8'), ts.ScriptTarget.Latest, false), function walk(n) {
  if (ts.isPropertyAssignment(n) && ts.isStringLiteral(n.name) && ts.isStringLiteral(n.initializer)) instead.push([n.name.text, n.initializer.text]);
  ts.forEachChild(n, walk);
});
const lists = {}; const say = [];
for (const [name, entries] of Object.entries(PAGES)) {
  const seen = new Set(); const todo = [...entries, ...COMMON]; const used = new Set();
  while (todo.length) {
    const f = todo.pop();
    if (seen.has(f) || f === EDITION) continue;
    seen.add(f);
    const { texts, imports } = look(f);
    for (const x of texts) used.add(x);
    todo.push(...imports);
  }
  if (IN_THE_APP.includes(name)) for (const [from, to] of instead) if (used.has(from)) used.add(to);
  lists[name] = [...used].sort();
  say.push(`${name}: ${used.size} texts in ${seen.size} files`);
}
const text = `${JSON.stringify(lists, null, 1)}\n`;
if (process.argv.includes('--check')) {
  if (!existsSync(OUT) || readFileSync(OUT, 'utf8') !== text) { console.error(`${OUT} is out of date: run node scripts/page-strings.mjs`); process.exit(1); }
  console.log(`${OUT} up to date. ${say.join('; ')}.`);
} else { writeFileSync(OUT, text); console.log(`${OUT} written. ${say.join('; ')}.`); }
