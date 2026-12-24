import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, vi } from 'vitest';
import { CHUNK_RELOAD_KEY, isChunkLoadError, reloadForFreshChunks } from '@/lib/errors/chunk-recovery';
import { MAX_AUTO_RELOADS, MIN_RELOAD_GAP_MS, RELOAD_WINDOW_MS } from '@/lib/boot/chunk-recovery';
import { retryImport } from '@/lib/errors/retry-import';
import { crashText } from '@/lib/errors/report-crash';
import { canUseCssZoom } from '@/components/landing/v2/deviceScale';

const root = join(__dirname, '../../..');

describe('chunk load errors', () => {
  it('recognises the errors webpack and Safari raise', () => {
    // The one seen on iPhone, 14 Nov 2026.
    expect(isChunkLoadError(new Error('Loading chunk 72089 failed.\n(error: https://ledgerchat.org/_next/static/chunks/72089-1e68a9e8d5d11dad.js)'))).toBe(true);
    expect(isChunkLoadError({ name: 'ChunkLoadError', message: '' })).toBe(true);
    expect(isChunkLoadError(new TypeError('Importing a module script failed.'))).toBe(true);
    expect(isChunkLoadError(new TypeError('Failed to fetch dynamically imported module: /x.js'))).toBe(true);
    expect(isChunkLoadError(new Error('Cannot read properties of undefined'))).toBe(false);
    expect(isChunkLoadError(null)).toBe(false);
  });

  it('reloads, never twice in a row, and stops after a few: with the same memory as the script in the layout', () => {
    const reload = vi.fn();
    vi.stubGlobal('window', { location: { reload } });
    const mem = new Map<string, string>();
    const kv = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => { mem.set(k, v); } };
    const t = 1_798_000_000_000;
    expect(reloadForFreshChunks(kv, t)).toBe(true);
    expect(reloadForFreshChunks(kv, t + 1_000)).toBe(false);
    expect(JSON.parse(mem.get(CHUNK_RELOAD_KEY)!)).toEqual([t]); // the list the script reads and writes
    expect(reloadForFreshChunks(kv, t + MIN_RELOAD_GAP_MS + 1)).toBe(true);
    expect(MAX_AUTO_RELOADS).toBe(2);
    expect(reloadForFreshChunks(kv, t + 2 * MIN_RELOAD_GAP_MS + 2)).toBe(false); // no loop
    expect(reloadForFreshChunks(kv, t + RELOAD_WINDOW_MS + MIN_RELOAD_GAP_MS + 2)).toBe(true);
    mem.set(CHUNK_RELOAD_KEY, String(t)); // what an earlier version left
    expect(reloadForFreshChunks(kv, t + 1_000)).toBe(false);
    expect(reload).toHaveBeenCalledTimes(3);
  });
  afterEach(() => { vi.unstubAllGlobals(); });

  it('a piece that did not download is asked for again; any other error is passed on at once', async () => {
    let n = 0;
    const chunk = () => Object.assign(new Error('Loading chunk 9 failed.'), { name: 'ChunkLoadError' });
    expect(await retryImport(async () => { if (n++ < 2) throw chunk(); return 'ok'; }, [1, 1])).toBe('ok');
    n = 0;
    await expect(retryImport(async () => { n++; throw chunk(); }, [1, 1])).rejects.toThrow('chunk 9');
    expect(n).toBe(3);
    n = 0;
    await expect(retryImport(async () => { n++; throw new Error('a bug'); }, [1, 1])).rejects.toThrow('a bug');
    expect(n).toBe(1);
  });

  it('the report of a crash carries no words of the person', () => {
    expect(crashText('page', new TypeError("Cannot read properties of undefined (reading 'id')"))).toBe("page: TypeError: Cannot read properties of undefined (reading 'id')");
    const s = crashText('page', new SyntaxError(`Unexpected token 'h', "hola que tal Ana" is not valid JSON`));
    expect(s).not.toMatch(/hola|Ana/);
    expect(crashText('page', new Error('Loading chunk 7 failed. (error: https://ledgerchat.org/_next/static/chunks/7-ab.js)'))).toContain('7-ab.js');
  });

  it('shares its key with the inline recovery script, so the two never reload in turn', () => {
    const layout = readFileSync(join(root, 'app/layout.tsx'), 'utf8');
    expect(layout).toContain(`'${CHUNK_RELOAD_KEY}'`);
  });

  it('never shows a stack trace or the old panic screen in production', () => {
    const globalError = readFileSync(join(root, 'app/global-error.tsx'), 'utf8');
    expect(globalError).not.toMatch(/Kernel Panic|Force Terminal Restart|error\.stack/i);
    expect(globalError).toMatch(/dev && error\?\.message/);
    const chatError = readFileSync(join(root, 'app/chat/error.tsx'), 'utf8');
    expect(chatError).not.toMatch(/error\.stack/);
    expect(chatError).not.toMatch(/__disconnected__/);
  });
});

describe('iPhone mockup scaling', () => {
  const ua = {
    iosSafari: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
    iosChrome: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1',
    macSafari: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15',
    chrome: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    androidChrome: 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
    edge: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0',
    firefox: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:132.0) Gecko/20100101 Firefox/132.0',
  };

  it('uses the transform on WebKit (every iPhone browser, Safari on Mac)', () => {
    expect(canUseCssZoom(ua.iosSafari, true)).toBe(false);
    expect(canUseCssZoom(ua.iosChrome, true)).toBe(false);
    expect(canUseCssZoom(ua.macSafari, true)).toBe(false);
  });

  it('keeps CSS zoom on Blink and Gecko, and never without support', () => {
    expect(canUseCssZoom(ua.chrome, true)).toBe(true);
    expect(canUseCssZoom(ua.androidChrome, true)).toBe(true);
    expect(canUseCssZoom(ua.edge, true)).toBe(true);
    expect(canUseCssZoom(ua.firefox, true)).toBe(true);
    expect(canUseCssZoom(ua.chrome, false)).toBe(false);
  });
});
