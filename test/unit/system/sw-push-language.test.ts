/**
 * V12 (prompt «arranque y visibilidad», 18 Dec 2026): notifications the service worker writes itself
 * are in the person's language. public/sw.js is run here in a small fake worker scope.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import vm from 'node:vm';

function worker() {
  const handlers: Record<string, (e: any) => void> = {};
  const store = new Map<string, Map<string, Response>>();
  const shown: Array<{ title: string; body: string }> = [];
  const caches = {
    async open(name: string) {
      if (!store.has(name)) store.set(name, new Map());
      const m = store.get(name)!;
      return {
        async put(k: string, r: Response) { m.set(k, r); },
        async match(k: string) { const r = m.get(k); return r ? r.clone() : undefined; },
        async add() {},
      };
    },
    async keys() { return [...store.keys()]; },
    async delete(k: string) { return store.delete(k); },
    async match() { return undefined; },
  };
  const self: any = {
    location: { hostname: 'ledgerchat.org', origin: 'https://ledgerchat.org' },
    addEventListener: (type: string, fn: (e: any) => void) => { handlers[type] = fn; },
    registration: { showNotification: async (title: string, o: { body: string }) => { shown.push({ title, body: o.body }); } },
    skipWaiting() {}, clients: { claim: async () => {} },
  };
  vm.runInNewContext(fs.readFileSync('public/sw.js', 'utf8'), { self, caches, Response, Headers, URL, Request, fetch, console, setTimeout });
  const run = async (type: string, e: any) => {
    const waits: Promise<unknown>[] = [];
    handlers[type]({ ...e, waitUntil: (p: Promise<unknown>) => waits.push(p) });
    await Promise.all(waits);
  };
  return { run, shown, store };
}

const pushOf = (o: object) => ({ data: { json: () => o, text: () => JSON.stringify(o) } });

describe('push notifications in the person language (V12)', () => {
  it('English until a page sends its words', async () => {
    const w = worker();
    await w.run('push', pushOf({ hideContent: true }));
    expect(w.shown[0]).toEqual({ title: 'New message', body: 'You have a new encrypted message.' });
  });

  it('after the page sends Spanish, a hidden-content push is in Spanish', async () => {
    const w = worker();
    await w.run('message', { data: { type: 'I18N', texts: { newMessage: 'Mensaje nuevo', hidden: 'Tienes un mensaje cifrado nuevo.', open: 'Abre Ledger Chat para leerlo.' } } });
    await w.run('push', pushOf({ hideContent: true }));
    await w.run('push', pushOf({ title: 'Ana' }));
    expect(w.shown[0]).toEqual({ title: 'Mensaje nuevo', body: 'Tienes un mensaje cifrado nuevo.' });
    expect(w.shown[1]).toEqual({ title: 'Ana', body: 'Abre Ledger Chat para leerlo.' });
  });

  it('only short strings are kept; anything else falls back to English', async () => {
    const w = worker();
    await w.run('message', { data: { type: 'I18N', texts: { newMessage: 'x'.repeat(500), hidden: 42 } } });
    await w.run('push', pushOf({ hideContent: true }));
    expect(w.shown[0]).toEqual({ title: 'New message', body: 'You have a new encrypted message.' });
  });

  it('the page sends its words when the worker is ready, and the words are translated', () => {
    const layout = fs.readFileSync('components/layout/ClientLayout.tsx', 'utf8');
    expect(layout).toMatch(/ready\.active\?\.postMessage\(\{ type: 'I18N', texts: \{/);
    for (const l of ['es', 'ru', 'de', 'zh']) {
      const d = JSON.parse(fs.readFileSync(`lib/i18n/messages/${l}.json`, 'utf8'));
      for (const k of ['New message', 'You have a new encrypted message.', 'Open Ledger Chat to read it.']) expect(d[k], `${l}: ${k}`).toBeTruthy();
    }
  });
});
