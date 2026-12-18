/**
 * V02, V03 (prompt «arranque y visibilidad», 18 Dec 2026): the pages the worker keeps belong to one
 * build. public/sw.js is run in a small fake worker scope.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import vm from 'node:vm';
import { serviceWorkerUrl } from '@/lib/pwa/sw-url';

function worker(scriptUrl: string, existing: string[]) {
  const handlers: Record<string, (e: any) => void> = {};
  const names = new Set(existing);
  const caches = {
    async open(n: string) { names.add(n); return { async add() {}, async put() {}, async match() { return undefined; } }; },
    async keys() { return [...names]; },
    async delete(n: string) { return names.delete(n); },
    async match() { return undefined; },
  };
  const self: any = {
    location: new URL(scriptUrl, 'https://ledgerchat.org'),
    addEventListener: (t: string, fn: (e: any) => void) => { handlers[t] = fn; },
    registration: { navigationPreload: { enable: async () => {} } },
    skipWaiting() {}, clients: { claim: async () => {} },
  };
  class Req extends Request { constructor(u: string, i?: RequestInit) { super(new URL(u, 'https://ledgerchat.org'), i); } }
  vm.runInNewContext(fs.readFileSync('public/sw.js', 'utf8'), { self, caches, Response, Headers, URL, Request: Req, fetch, console, setTimeout });
  const run = async (t: string) => { const w: Promise<unknown>[] = []; handlers[t]({ waitUntil: (p: Promise<unknown>) => w.push(p) }); await Promise.all(w); };
  return { run, names };
}

describe('one build, one set of cached pages (V02, V03)', () => {
  it('the worker URL carries the build, the same for every caller', () => {
    expect(serviceWorkerUrl('1734567890123')).toBe('/sw.js?v=1734567890123');
    expect(serviceWorkerUrl(undefined)).toBe('/sw.js');
    expect(serviceWorkerUrl('abc')).toBe('/sw.js');
    for (const f of ['components/layout/ClientLayout.tsx', 'lib/wallet/NotificationEngine.ts', 'lib/push/usePushNotifications.ts']) {
      const src = fs.readFileSync(f, 'utf8');
      expect(src, f).toMatch(/register\(serviceWorkerUrl\(\), \{ scope: '\/' \}\)/);
      expect(src, f).not.toMatch(/register\('\/sw\.js'/);
    }
  });

  it('a new build drops the pages of older builds and keeps scripts, shares and translations', async () => {
    const w = worker('/sw.js?v=1734567890123', [
      'hl-2026-12-03-logo-shell', 'hl-2026-12-03-logo-static', 'hl-1700000000000-shell',
      'hl-static-v1', 'hl-share', 'hl-i18n',
    ]);
    await w.run('install');
    await w.run('activate');
    expect([...w.names].sort()).toEqual(['hl-1734567890123-shell', 'hl-i18n', 'hl-share', 'hl-static-v1']);
  });
});
