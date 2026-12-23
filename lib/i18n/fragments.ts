/**
 * lib/i18n/fragments.ts: translations in fragments (23 Dec 2026, X-01 of
 * docs/plan/PROMPT_MEJORAS_Y_ESCALA_2026-12-23.md).
 *
 * Every pull request that added a text used to append it to the end of the same four files
 * (lib/i18n/messages/{es,de,ru,zh}.json), so any two open pull requests clashed there. Now a pull
 * request may bring its texts in its own files instead:
 *
 *   lib/i18n/messages/es.d/<name>.json   lib/i18n/messages/de.d/<name>.json
 *   lib/i18n/messages/ru.d/<name>.json   lib/i18n/messages/zh.d/<name>.json
 *
 * The same <name> and the same keys in the four languages (test/unit/i18n/fragments.test.ts).
 * The base file always wins: a fragment never replaces a text that is already translated, and a
 * clash fails the tests. `node scripts/i18n/fold.mjs --write` moves the fragments into the base
 * files when the operator wants one file again.
 *
 * Server and Node only (node:fs). The browser gets the merged dictionary from app/layout.tsx.
 */
import fs from 'node:fs';
import path from 'node:path';
import type { Messages } from './runtime';

export const FRAGMENT_LOCALES = ['es', 'de', 'ru', 'zh'] as const;
export type FragmentLocale = (typeof FRAGMENT_LOCALES)[number];

/** Lower-case letters, digits, dots, dashes and underscores: a branch name with "/" turned into "-". */
export const FRAGMENT_NAME_RE = /^[a-z0-9][a-z0-9._-]{0,120}\.json$/;

export interface Fragment {
  /** "es.d/<name>.json", for messages. */
  file: string;
  messages: Messages;
}

export interface MergeResult {
  messages: Messages;
  /** "<file>: <key>" for every text a fragment tried to give twice. Empty when all is well. */
  duplicates: string[];
}

export function messagesDir(root: string = process.cwd()): string {
  return path.join(root, 'lib', 'i18n', 'messages');
}

function readJson(file: string): unknown {
  return JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
}

/** A fragment must be one flat object of non-empty keys to text. Anything else is refused with its place. */
function flatStrings(raw: unknown, where: string): Messages {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error(`i18n fragment ${where}: must be a JSON object of "English text": "translation"`);
  }
  const out: Messages = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!k.trim()) throw new Error(`i18n fragment ${where}: an empty key`);
    if (typeof v !== 'string') throw new Error(`i18n fragment ${where}: the value of "${k}" is not text`);
    Object.defineProperty(out, k, { value: v, enumerable: true, writable: true, configurable: true });
  }
  return out;
}

/** The fragments of one language, sorted by file name. No folder means no fragments. */
export function readFragments(locale: FragmentLocale, root: string = process.cwd()): Fragment[] {
  const dir = path.join(messagesDir(root), `${locale}.d`);
  let names: string[];
  try {
    names = fs.readdirSync(dir);
  } catch {
    return [];
  }
  return names
    .filter((n) => n.endsWith('.json'))
    .sort()
    .map((n) => {
      const file = `${locale}.d/${n}`;
      if (!FRAGMENT_NAME_RE.test(n)) {
        throw new Error(`i18n fragment ${file}: the name may use only lower-case letters, digits, ".", "-" and "_"`);
      }
      return { file, messages: flatStrings(readJson(path.join(dir, n)), file) };
    });
}

/** The base dictionary first; each fragment adds only texts that are not there yet. */
export function mergeMessages(base: Messages, fragments: readonly Fragment[]): MergeResult {
  const messages: Messages = {};
  for (const [k, v] of Object.entries(base)) {
    Object.defineProperty(messages, k, { value: v, enumerable: true, writable: true, configurable: true });
  }
  const duplicates: string[] = [];
  for (const f of fragments) {
    for (const [k, v] of Object.entries(f.messages)) {
      if (Object.prototype.hasOwnProperty.call(messages, k)) {
        duplicates.push(`${f.file}: ${k}`);
        continue;
      }
      Object.defineProperty(messages, k, { value: v, enumerable: true, writable: true, configurable: true });
    }
  }
  return { messages, duplicates };
}

/** The whole dictionary of a language, as the app sees it. For tests and scripts: the app uses loadMessages. */
export function readDictionary(locale: FragmentLocale, root: string = process.cwd()): Messages {
  const base = flatStrings(readJson(path.join(messagesDir(root), `${locale}.json`)), `${locale}.json`);
  return mergeMessages(base, readFragments(locale, root)).messages;
}
