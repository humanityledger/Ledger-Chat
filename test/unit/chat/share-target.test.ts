/**
 * Web Share Target (9 Dec 2026): what another app shares stays on the device and is never sent by
 * itself. lib/chat/share-target.ts, public/sw.js, app/manifest.ts, public/manifest.json,
 * app/share-target/route.ts, components/chat/SharedTextBanner.tsx.
 */
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  SHARE_CACHE, SHARE_KEY, SHARE_MAX_CHARS, SHARE_TTL_MS,
  capChars, clearPendingShare, composeShared, isFreshShare, mergeIntoDraft, peekPendingShare,
} from '@/lib/chat/share-target';

const read = (p: string) => readFileSync(p, 'utf8');

/** A Cache Storage with one cache, enough for the helpers. */
function fakeCaches(initial?: unknown) {
  const store = new Map<string, string>();
  if (initial !== undefined) store.set(SHARE_KEY, typeof initial === 'string' ? initial : JSON.stringify(initial));
  const opened: string[] = [];
  const cache = {
    match: async (k: string) => (store.has(k) ? { json: async () => JSON.parse(store.get(k)!) } : undefined),
    delete: async (k: string) => store.delete(k),
  };
  return { store, opened, impl: { open: async (name: string) => { opened.push(name); return cache as unknown as Cache; } } };
}

describe('composeShared', () => {
  it('text first, then the link unless the text holds it; title only without text', () => {
    expect(composeShared({ text: 'Look at this', url: 'https://example.org/a' })).toBe('Look at this\nhttps://example.org/a');
    expect(composeShared({ text: 'Look https://example.org/a', url: 'https://example.org/a' })).toBe('Look https://example.org/a');
    expect(composeShared({ title: 'Page', url: 'https://example.org/a' })).toBe('Page\nhttps://example.org/a');
    expect(composeShared({ title: 'Page', text: 'Words' })).toBe('Words');
    expect(composeShared({ url: 'https://example.org/a' })).toBe('https://example.org/a');
  });
  it('empty, missing or not text gives null', () => {
    expect(composeShared(null)).toBeNull();
    expect(composeShared({})).toBeNull();
    expect(composeShared({ text: '   ', title: '\n' })).toBeNull();
    expect(composeShared({ text: 42, url: {} })).toBeNull();
  });
  it('normalises line ends, folds runs of blank lines, and caps the length', () => {
    expect(composeShared({ text: 'a\r\n\r\n\r\n\r\nb' })).toBe('a\n\nb');
    const long = 'x'.repeat(SHARE_MAX_CHARS + 50);
    expect(Array.from(composeShared({ text: long })!).length).toBe(SHARE_MAX_CHARS);
  });
  it('never splits a character made of two UTF-16 units', () => {
    expect(capChars('ab😀c', 3)).toBe('ab😀');
    expect(capChars('😀😀😀', 2)).toBe('😀😀');
  });
});

describe('isFreshShare', () => {
  const now = 1_800_000_000_000;
  it('accepts a share from the last 30 minutes and refuses the rest', () => {
    expect(isFreshShare({ at: now }, now)).toBe(true);
    expect(isFreshShare({ at: now - SHARE_TTL_MS }, now)).toBe(true);
    expect(isFreshShare({ at: now - SHARE_TTL_MS - 1 }, now)).toBe(false);
    expect(isFreshShare({ at: now + 10 * 60_000 }, now)).toBe(false);
    expect(isFreshShare({ at: String(now) }, now)).toBe(false);
    expect(isFreshShare({}, now)).toBe(false);
    expect(isFreshShare(null, now)).toBe(false);
  });
});

describe('mergeIntoDraft', () => {
  it('the share alone, or after what is already typed on a new line', () => {
    expect(mergeIntoDraft('', 'shared')).toBe('shared');
    expect(mergeIntoDraft('   \n', 'shared')).toBe('shared');
    expect(mergeIntoDraft('hello  \n', 'shared')).toBe('hello\nshared');
  });
});

describe('peekPendingShare and clearPendingShare', () => {
  const now = 1_800_000_000_000;
  it('reads the kept share without removing it, from the cache the worker writes', async () => {
    const c = fakeCaches({ text: 'hi', url: 'https://example.org', at: now });
    expect(await peekPendingShare(c.impl, now)).toBe('hi\nhttps://example.org');
    expect(c.store.has(SHARE_KEY)).toBe(true);
    expect(c.opened.every((n) => n === SHARE_CACHE)).toBe(true);
    await clearPendingShare(c.impl);
    expect(c.store.has(SHARE_KEY)).toBe(false);
    expect(await peekPendingShare(c.impl, now)).toBeNull();
  });
  it('drops a stale, unreadable or empty share', async () => {
    for (const bad of [{ text: 'old', at: now - SHARE_TTL_MS - 1 }, { text: '', at: now }, 'not json']) {
      const c = fakeCaches(bad);
      expect(await peekPendingShare(c.impl, now)).toBeNull();
      expect(c.store.has(SHARE_KEY)).toBe(false);
    }
  });
  it('nothing kept, or no Cache Storage at all: null, no error', async () => {
    expect(await peekPendingShare(fakeCaches().impl, now)).toBeNull();
    const broken = { open: async () => { throw new Error('SecurityError'); } } as unknown as Pick<CacheStorage, 'open'>;
    expect(await peekPendingShare(broken, now)).toBeNull();
    await clearPendingShare(broken);
  });
});

describe('the worker, the manifests and the server route agree', () => {
  const sw = read('public/sw.js');
  it('the worker uses the same cache and key, answers the POST itself, and keeps the share across updates', () => {
    expect(sw).toContain(`const SHARE_CACHE = '${SHARE_CACHE}';`);
    expect(sw).toContain(`const SHARE_KEY = '${SHARE_KEY}';`);
    expect(sw).toContain("const SHARE_PATH = '/share-target';");
    expect(sw).toMatch(/target\.pathname === SHARE_PATH\) event\.respondWith\(receiveShare\(req\)\)/);
    // V02/V03 (18 Dec 2026): activation keeps only the current build's pages and the kept caches, the share among them.
    expect(sw).toMatch(/k !== SHELL_CACHE && k !== STATIC_CACHE && k !== SHARE_CACHE/);
    expect(sw).toMatch(/new URL\('\/chat\?shared=1', self\.location\.origin\);[\s\S]*Response\.redirect\(chat\.href, 303\)/);
    // Only text fields, capped; files are not read.
    expect(sw).toMatch(/typeof v === 'string' \? v\.slice\(0, 8000\)/);
    const body = sw.slice(sw.indexOf('async function receiveShare'), sw.indexOf("self.addEventListener('fetch'"));
    expect(body).not.toMatch(/getAll\(|instanceof File|'files'/);
  });
  it('the worker sends nothing anywhere while receiving a share', () => {
    const body = sw.slice(sw.indexOf('async function receiveShare'), sw.indexOf("self.addEventListener('fetch'"));
    expect(body).not.toMatch(/fetch\(/);
  });
  it('both manifests declare the same POST share target', () => {
    const json = JSON.parse(read('public/manifest.json'));
    expect(json.share_target).toEqual({ action: '/share-target', method: 'POST', enctype: 'multipart/form-data', params: { title: 'title', text: 'text', url: 'url' } });
    const ts = read('app/manifest.ts');
    expect(ts).toMatch(/action: '\/share-target'/);
    expect(ts).toMatch(/method: 'POST'/);
    expect(ts).toMatch(/enctype: 'multipart\/form-data'/);
  });
  it('without a worker, the server redirects and never reads what was shared', () => {
    const route = read('app/share-target/route.ts');
    expect(route).not.toMatch(/formData|\.text\(\)|\.json\(\)|req\.body|console\./);
    expect(route).toMatch(/new URL\('\/chat', req\.url\)[\s\S]*NextResponse\.redirect\(chat, 303\)/);
  });
  it('the chat never sends a share by itself: it only goes into the message box', () => {
    const banner = read('components/chat/SharedTextBanner.tsx');
    expect(banner).not.toMatch(/sendMessage|\.send\(|fetch\(/);
    const chat = read('components/terminal/LedgerChatV2.tsx');
    expect(chat).toMatch(/<SharedTextBanner place="composer" onInsert=\{\(text\) => setInputText\(\(cur\) => mergeIntoDraft\(cur, text\)\)\} \/>/);
    expect(chat).toMatch(/<SharedTextBanner place="list" \/>/);
  });
});

describe('the Android app shares into its own edition (lib/edition/play.ts)', () => {
  const sw = read('public/sw.js');
  const body = sw.slice(sw.indexOf('async function receiveShare'), sw.indexOf("self.addEventListener('fetch'"));
  const receive = runInNewContext(`${body}; receiveShare`, {
    URL, Response, self: { location: { origin: 'https://ledgerchat.org' } }, SHARE_CACHE: 'c', SHARE_KEY: 'k',
    caches: { open: async () => ({ put: async () => undefined }) },
  }) as (r: { url: string; formData: () => Promise<FormData> }) => Promise<Response>;
  const shared = async (query: string) => (await receive({ url: `https://ledgerchat.org/share-target${query}`, formData: async () => new FormData() })).headers.get('location');

  it('the worker tells the chat which edition the share came from, and nothing else', async () => {
    expect(await shared('')).toBe('https://ledgerchat.org/chat?shared=1');
    expect(await shared('?source=twa')).toBe('https://ledgerchat.org/chat?shared=1&source=twa');
    expect(await shared('?source=%2F%2Fevil.example&next=/wallet')).toBe('https://ledgerchat.org/chat?shared=1');
  });
  it('so does the server when no worker answers', async () => {
    const { GET, POST } = await import('@/app/share-target/route');
    const to = (r: Response) => r.headers.get('location');
    expect(to(POST(new Request('https://ledgerchat.org/share-target?source=twa', { method: 'POST' })))).toBe('https://ledgerchat.org/chat?source=twa');
    expect(to(GET(new Request('https://ledgerchat.org/share-target?source=x')))).toBe('https://ledgerchat.org/chat');
  });
});
