#!/usr/bin/env node
/**
 * scripts/agent-strings.mjs
 *
 * The texts that /agent/chat uses (lib/assistant/strings.json), so that the page carries only those and not the whole
 * dictionary of the language, which weighs over 700 KB. A text counts when it is written in the page's files and is a key of
 * the dictionaries. test/unit/assistant/strings.test.ts fails when the list is out of date.
 *
 *   node scripts/agent-strings.mjs          # rewrite the list
 *   node scripts/agent-strings.mjs --check  # exit 1 if it is out of date
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const OUT = 'lib/assistant/strings.json';
const keys = new Set();
for (const l of ['es', 'de', 'ru', 'zh']) {
  const dir = join('lib/i18n/messages', `${l}.d`);
  for (const f of [join('lib/i18n/messages', `${l}.json`), ...(existsSync(dir) ? readdirSync(dir).map((x) => join(dir, x)) : [])]) if (f.endsWith('.json')) for (const k of Object.keys(JSON.parse(readFileSync(f, 'utf8')))) keys.add(k);
}
const used = new Set();
for (const dir of ['components/assistant', 'lib/assistant']) {
  for (const f of readdirSync(dir).filter((x) => /\.tsx?$/.test(x) && x !== 'AgentRow.tsx' && x !== 'AskSheet.tsx')) {
    for (const m of readFileSync(join(dir, f), 'utf8').matchAll(/'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"/g)) {
      const s = (m[1] ?? m[2]).replace(/\\(.)/g, '$1');
      if (keys.has(s)) used.add(s);
    }
  }
}
const text = `${JSON.stringify([...used].sort(), null, 1)}\n`;
if (process.argv.includes('--check')) {
  if (!existsSync(OUT) || readFileSync(OUT, 'utf8') !== text) { console.error(`${OUT} is out of date: run node scripts/agent-strings.mjs`); process.exit(1); }
  console.log(`${OUT} up to date (${used.size} texts).`);
} else { writeFileSync(OUT, text); console.log(`${OUT} written: ${used.size} texts.`); }
