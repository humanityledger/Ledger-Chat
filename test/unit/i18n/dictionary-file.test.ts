/** The texts of a language travel once, in a file the browser keeps, and a light page carries only its own. */
import { execFileSync } from 'node:child_process';
import { NextRequest } from 'next/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GET } from '@/app/i18n/[file]/route';
import { dictionaryFile } from '@/lib/i18n/dictionary-file';
import PAGE_STRINGS from '@/lib/i18n/page-strings.json';
import { loadMessages } from '@/lib/i18n/server';
import { pickMessages } from '@/lib/i18n/runtime';
import { isGeoExemptPath } from '@/lib/security/geoPolicy';
import { isPublicPath } from '@/middleware';

const LANGS = ['es', 'de', 'ru', 'zh'] as const;
const get = (file: string) => GET(new NextRequest(`https://ledgerchat.org/i18n/${file}`, { headers: { 'accept-encoding': 'gzip, deflate, br' } }), { params: Promise.resolve({ file }) });
/** Runs the file as a browser does and says what it left. */
const run = (code: string) => { const self: { __HL_I18N?: { l: string; m: Record<string, string> } } = {}; vi.stubGlobal('self', self); (0, eval)(code); return self.__HL_I18N; }; // eslint-disable-line no-eval -- our own file, as the browser reads it
afterEach(() => vi.unstubAllGlobals());

describe('the file of a language', () => {
  it('holds every text exactly, and goes as plain text: Next.js presses it and drops a Content-Encoding of ours', async () => {
    for (const l of LANGS) {
      const all = await loadMessages(l); const f = (await dictionaryFile(l))!;
      expect(f.path).toMatch(new RegExp(`^/i18n/${l}\\.[0-9a-f]{16}\\.js$`));
      const r = await get(f.path.slice(6));
      expect(r.headers.get('content-encoding')).toBeNull();
      expect(r.headers.get('content-type')).toBe('text/javascript; charset=utf-8');
      expect(r.headers.get('cache-control')).toBe('public, max-age=31536000, immutable');
      expect(run(await r.text())).toEqual({ l, m: all });
    }
  }, 60_000);
  it('its name changes with its texts, and a name we do not have is answered with ours but not kept', async () => {
    const f = (await dictionaryFile('es'))!;
    const other = await get(`es.${'0'.repeat(16)}.js`);
    expect([other.status, other.headers.get('cache-control')]).toEqual([200, 'no-store']);
    expect(run(await other.text())!.l).toBe('es');
    expect((await dictionaryFile('es'))!.hash).toBe(f.hash);
    expect((await dictionaryFile('de'))!.hash).not.toBe(f.hash);
  });
  it('there is none in English, and nothing else can be asked for', async () => {
    expect(await dictionaryFile('en')).toBeNull();
    for (const x of ['en.0000000000000000.js', 'fr.0000000000000000.js', 'es.js', 'es.0000000000000000.json', '../es.json', 'es.00000000000000000.js', 'ES.0000000000000000.js']) expect((await get(x)).status, x).toBe(404);
  });
  it('it is a public file, also where the app is not offered: the page that says so needs it', () => {
    expect([isPublicPath('/i18n/es.0000000000000000.js'), isGeoExemptPath('/i18n/es.0000000000000000.js')]).toEqual([true, true]);
  });
});

describe('a light page', () => {
  it('its list is up to date', () => { expect(execFileSync('node', ['scripts/page-strings.mjs', '--check'], { encoding: 'utf8' })).toContain('up to date'); }, 30_000);
  it('carries a small part of the dictionary, in every language', async () => {
    for (const l of LANGS) {
      const all = await loadMessages(l); const whole = JSON.stringify(all).length;
      for (const [page, keys] of Object.entries(PAGE_STRINGS)) {
        const few = pickMessages(all, keys);
        expect(Object.keys(few).length, `${l} ${page}`).toBeGreaterThan(50);
        expect(JSON.stringify(few).length / whole, `${l} ${page}`).toBeLessThan(0.15);
      }
    }
  });
});
