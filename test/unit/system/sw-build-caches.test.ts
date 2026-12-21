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

describe('the shared asset cache does not grow without end (V03)', () => {
  it('activation keeps the newest 600 entries of hl-static-v1', async () => {
    const handlers: Record<string, (e: any) => void> = {};
    const entries = Array.from({ length: 650 }, (_, i) => `https://ledgerchat.org/_next/static/chunks/${i}.js`);
    const stat = {
      async keys() { return entries.map((u) => ({ url: u })); },
      async delete(k: { url: string }) { const i = entries.indexOf(k.url); if (i >= 0) entries.splice(i, 1); return i >= 0; },
      async add() {}, async put() {}, async match() { return undefined; },
    };
    const caches = {
      async open(n: string) { return n === 'hl-static-v1' ? stat : { async add() {}, async put() {}, async match() { return undefined; }, async keys() { return []; }, async delete() { return false; } }; },
      async keys() { return ['hl-static-v1']; },
      async delete() { return true; },
      async match() { return undefined; },
    };
    const self: any = {
      location: new URL('/sw.js?v=1734567890123', 'https://ledgerchat.org'),
      addEventListener: (t: string, fn: (e: any) => void) => { handlers[t] = fn; },
      registration: { navigationPreload: { enable: async () => {} } },
      skipWaiting() {}, clients: { claim: async () => {} },
    };
    vm.runInNewContext(fs.readFileSync('public/sw.js', 'utf8'), { self, caches, Response, Headers, URL, Request, fetch, console, setTimeout });
    const w: Promise<unknown>[] = [];
    handlers.activate({ waitUntil: (p: Promise<unknown>) => w.push(p) });
    await Promise.all(w);
    expect(entries).toHaveLength(600);
    expect(entries[0]).toMatch(/\/50\.js$/); // the oldest 50 went first
  });
});

describe('a chunk that fails again right after a reload shows the panel (V01)', () => {
  it('the inline script treats wait as stop on a page that did not start the reload (source guard)', () => {
    const layout = fs.readFileSync('app/layout.tsx', 'utf8');
    expect(layout).toMatch(/if \(reloading\) return;/);
    expect(layout).toMatch(/if \(d\.action === 'wait' \|\| d\.action === 'stop'\) \{/);
    expect(layout).toMatch(/reloading = true;\n\s+clearAndReload\(\);/);
  });
});
