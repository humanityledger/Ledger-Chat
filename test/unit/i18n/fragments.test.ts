/**
 * Translations in fragments (23 Dec 2026, X-01 of docs/plan/PROMPT_MEJORAS_Y_ESCALA_2026-12-23.md):
 * lib/i18n/messages/<lang>.d/<name>.json next to the base files, so that open pull requests stop
 * clashing at the end of the same four files.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { FRAGMENT_LOCALES, mergeMessages, readDictionary, readFragments } from '@/lib/i18n/fragments';

const temps: string[] = [];
afterEach(() => { for (const t of temps.splice(0)) fs.rmSync(t, { recursive: true, force: true }); });

/** A throwaway repository root with the four base files and the given fragments. */
function repo(base: Record<string, Record<string, string>>, frags: Record<string, Record<string, unknown> | string> = {}): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'i18n-frag-'));
  temps.push(root);
  const dir = path.join(root, 'lib', 'i18n', 'messages');
  fs.mkdirSync(dir, { recursive: true });
  for (const l of FRAGMENT_LOCALES) fs.writeFileSync(path.join(dir, `${l}.json`), JSON.stringify(base[l] ?? {}, null, 1) + '\n');
  for (const [rel, body] of Object.entries(frags)) {
    const f = path.join(dir, rel);
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, typeof body === 'string' ? body : JSON.stringify(body, null, 1) + '\n');
  }
  return root;
}

describe('merging', () => {
  it('adds the texts of the fragments, in file-name order, and the base file always wins', () => {
    const r = mergeMessages({ Hello: 'Hola' }, [
      { file: 'es.d/a.json', messages: { Bye: 'Adiós', Hello: 'Buenas' } },
      { file: 'es.d/b.json', messages: { Bye: 'Chao', Later: 'Luego' } },
    ]);
    expect(r.messages).toEqual({ Hello: 'Hola', Bye: 'Adiós', Later: 'Luego' });
    expect(r.duplicates).toEqual(['es.d/a.json: Hello', 'es.d/b.json: Bye']);
  });
  it('a key named like an object property is just a text, never the prototype', () => {
    const frag = JSON.parse('{"__proto__": "x", "constructor": "y"}');
    const r = mergeMessages({}, [{ file: 'es.d/a.json', messages: frag }]);
    expect(Object.getPrototypeOf(r.messages)).toBe(Object.prototype);
    expect(Object.getOwnPropertyDescriptor(r.messages, '__proto__')?.value).toBe('x');
    expect(r.messages.constructor).toBe('y');
  });
});

describe('reading fragments', () => {
  it('no folder means no fragments; files come sorted; a byte-order mark is fine', () => {
    expect(readFragments('es', repo({}))).toEqual([]);
    const root = repo({}, { 'es.d/b.json': { B: 'b' }, 'es.d/a.json': '\uFEFF{"A": "a"}' });
    expect(readFragments('es', root).map((f) => f.file)).toEqual(['es.d/a.json', 'es.d/b.json']);
  });
  it('refuses a bad name, a nested object, a number, an empty key and broken JSON, saying where', () => {
    expect(() => readFragments('es', repo({}, { 'es.d/Bad Name.json': { A: 'a' } }))).toThrow(/es\.d\/Bad Name\.json/);
    expect(() => readFragments('es', repo({}, { 'es.d/a.json': { A: { b: 'c' } } }))).toThrow(/not text/);
    expect(() => readFragments('es', repo({}, { 'es.d/a.json': { A: 1 } }))).toThrow(/not text/);
    expect(() => readFragments('es', repo({}, { 'es.d/a.json': { ' ': 'x' } }))).toThrow(/empty key/);
    expect(() => readFragments('es', repo({}, { 'es.d/a.json': '{"A": ' }))).toThrow();
    expect(() => readFragments('es', repo({}, { 'es.d/a.json': '["A"]' }))).toThrow(/JSON object/);
  });
  it('the whole dictionary is the base file plus its fragments', () => {
    const root = repo({ es: { Hello: 'Hola' } }, { 'es.d/feature-x.json': { Bye: 'Adiós' } });
    expect(readDictionary('es', root)).toEqual({ Hello: 'Hola', Bye: 'Adiós' });
  });
});

describe('the fragments in this repository', () => {
  const real = process.cwd();
  it('are well formed and never give a text twice, in any language', () => {
    for (const l of FRAGMENT_LOCALES) {
      const base = JSON.parse(fs.readFileSync(path.join(real, 'lib/i18n/messages', `${l}.json`), 'utf8'));
      const r = mergeMessages(base, readFragments(l, real));
      expect(r.duplicates, r.duplicates.join('\n')).toEqual([]);
    }
  });
  it('come in all four languages, with the same file names and the same keys', () => {
    const byLocale = Object.fromEntries(FRAGMENT_LOCALES.map((l) => [l, readFragments(l, real)]));
    const names = (l: string) => byLocale[l].map((f) => f.file.slice(l.length + 3));
    for (const l of FRAGMENT_LOCALES) expect(names(l), `${l}.d`).toEqual(names('es'));
    for (const f of byLocale.es) {
      const n = f.file.slice(5);
      const keys = Object.keys(f.messages).sort();
      for (const l of FRAGMENT_LOCALES) {
        const other = byLocale[l].find((x) => x.file === `${l}.d/${n}`)!;
        expect(Object.keys(other.messages).sort(), `${l}.d/${n}`).toEqual(keys);
      }
    }
  });
});

describe('the wiring', () => {
  const read = (p: string) => fs.readFileSync(p, 'utf8');
  it('the app serves the base file plus its fragments, and a broken fragment never breaks a page', () => {
    const server = read('lib/i18n/server.ts');
    expect(server).toContain('mergeMessages(base, readFragments(locale as FragmentLocale))');
    expect(server).toMatch(/catch \(e\) \{[\s\S]*fragments skipped/);
  });
  it('the coverage test counts the fragments', () => {
    expect(read('test/unit/i18n/coverage.test.ts')).toContain("readDictionary(l as 'es' | 'ru' | 'de' | 'zh')");
  });
  it('a standalone build keeps the fragments', () => {
    expect(read('next.config.js')).toContain("'/**': ['./lib/i18n/messages/**/*.json']");
  });
});

describe('folding the fragments back into the base files', () => {
  const script = path.join(process.cwd(), 'scripts/i18n/fold.mjs');
  const run = (root: string, ...args: string[]) => execFileSync(process.execPath, [script, ...args], { cwd: root, encoding: 'utf8' });

  it('a dry run changes nothing; --write appends, keeps the format and deletes the fragments', () => {
    const base = Object.fromEntries(FRAGMENT_LOCALES.map((l) => [l, { Hello: `${l}-hello` }]));
    const frags = Object.fromEntries(FRAGMENT_LOCALES.map((l) => [`${l}.d/x.json`, { Bye: `${l}-bye` }]));
    const root = repo(base, frags);
    const es = path.join(root, 'lib/i18n/messages/es.json');
    const before = fs.readFileSync(es, 'utf8');
    expect(run(root)).toMatch(/es: 1 text\(s\) from 1 fragment\(s\)[\s\S]*Dry run/);
    expect(fs.readFileSync(es, 'utf8')).toBe(before);
    run(root, '--write');
    expect(fs.readFileSync(es, 'utf8')).toBe(JSON.stringify({ Hello: 'es-hello', Bye: 'es-bye' }, null, 1) + '\n');
    expect(fs.existsSync(path.join(root, 'lib/i18n/messages/es.d'))).toBe(false);
  });
  it('writes nothing when a text is given twice', () => {
    const root = repo({ es: { Hello: 'Hola' } }, { 'es.d/x.json': { Hello: 'Buenas' } });
    expect(() => run(root, '--write')).toThrow();
    expect(JSON.parse(fs.readFileSync(path.join(root, 'lib/i18n/messages/es.json'), 'utf8'))).toEqual({ Hello: 'Hola' });
    expect(fs.existsSync(path.join(root, 'lib/i18n/messages/es.d/x.json'))).toBe(true);
  });
});

describe('loadMessages, the function the app uses', () => {
  it('serves a fragment text, and serves the base file when a fragment is broken', async () => {
    const { vi } = await import('vitest');
    vi.resetModules();
    vi.doMock('next/headers', () => ({ cookies: async () => ({ get: () => undefined }), headers: async () => ({ get: () => null }) }));
    const good = repo({}, { 'es.d/feature-x.json': { 'A text only in a fragment': 'Un texto solo en un fragmento' } });
    const cwd = vi.spyOn(process, 'cwd').mockReturnValue(good);
    const { loadMessages } = await import('@/lib/i18n/server');
    const es = await loadMessages('es');
    expect(es['A text only in a fragment']).toBe('Un texto solo en un fragmento');
    expect(Object.keys(es).length).toBeGreaterThan(3000); // the bundled base file is still there

    const broken = repo({}, { 'es.d/feature-x.json': '{"A": ' });
    cwd.mockReturnValue(broken);
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});
    const again = await loadMessages('es');
    expect(again['A text only in a fragment']).toBeUndefined();
    expect(Object.keys(again).length).toBeGreaterThan(3000);
    expect(quiet).toHaveBeenCalledWith(expect.stringContaining('fragments skipped'), expect.any(String));
    quiet.mockRestore();
    cwd.mockRestore();
    expect(await loadMessages('en')).toEqual({});
  });
});
