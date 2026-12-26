// @vitest-environment jsdom
/** Without a network nobody is taken out of where they are (26 Dec 2026: they were, to the browser's error page, from the chat too). */
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ path: '/docs/calls', push: vi.fn(), disconnect: vi.fn() }));
vi.mock('next/navigation', () => ({ usePathname: () => h.path, useRouter: () => ({ push: h.push, replace: h.push, refresh: h.push }) }));
vi.mock('wagmi', async (all) => ({ ...(await all<object>()), useDisconnect: () => ({ disconnect: h.disconnect }) }));
Object.assign(globalThis, { React, IS_REACT_ACT_ENVIRONMENT: true });

let root: Root, online = true;
const network = (on: boolean) => act(async () => { online = on; window.dispatchEvent(new Event(on ? 'online' : 'offline')); });
const notice = () => document.querySelector('[data-testid="offline-notice"]');
const open = async (path: string) => { h.path = path; const { OfflineDetector } = await import('@/components/ui/OfflineScreen'); root = createRoot(document.body.appendChild(document.createElement('div'))); await act(async () => root.render(React.createElement(OfflineDetector))); };
beforeEach(() => { online = true; vi.spyOn(navigator, 'onLine', 'get').mockImplementation(() => online); h.push.mockClear(); h.disconnect.mockClear(); });
afterEach(async () => { await act(async () => root.unmount()); document.body.innerHTML = ''; vi.restoreAllMocks(); });

describe('the network goes', () => {
  it('a line says it, and leaves when the network is back; the page stays and the wallet stays connected', async () => {
    await open('/docs/calls'); expect(notice()).toBeNull();
    await network(false); expect(notice()?.getAttribute('role')).toBe('status'); expect(notice()?.textContent).toBe('You are offline. Ledger Chat comes back on its own when your connection does.');
    // It is not a screen: nothing under it stops working.
    expect(notice()?.className).toContain('pointer-events-none'); expect(notice()?.className).not.toMatch(/inset-0|h-screen/);
    await network(true); expect(notice()).toBeNull(); expect(h.push).not.toHaveBeenCalled(); expect(h.disconnect).not.toHaveBeenCalled();
  });
  it('a page opened without a network says it from the start', async () => { online = false; await open('/connect'); expect(notice()).not.toBeNull(); expect(h.push).not.toHaveBeenCalled(); });
  it.each(['/chat', '/chat/x'])('%s says it itself', async (path) => { await open(path); await network(false); expect(notice()).toBeNull(); expect(readFileSync('components/terminal/LedgerChatV2.tsx', 'utf8')).toContain('<SyncStatusStrip />'); });
  it.each(['/chatter', '/communities', '/wallet'])('%s does not', async (path) => { await open(path); await network(false); expect(notice()).not.toBeNull(); });
  it('nothing in the app moves to another page because of it', () => {
    const files = spawnSync('git', ['grep', '-l', '-E', "addEventListener\\(['\"]offline['\"]", '--', 'app', 'components', 'hooks', 'lib'], { encoding: 'utf8' }).stdout.split('\n').filter(Boolean);
    expect(files).toContain('components/ui/OfflineScreen.tsx');
    expect(readFileSync('components/ui/OfflineScreen.tsx', 'utf8')).not.toMatch(/useRouter|useDisconnect|window\.location/);
    for (const f of files.filter((x) => x !== 'components/ui/OfflineScreen.tsx')) {
      const s = readFileSync(f, 'utf8');
      for (const m of s.matchAll(/addEventListener\(['"]offline['"], ?(\w+)/g)) {
        const at = s.search(new RegExp(`(const|function) ${m[1]}\\b`)); expect(at, `${f}: ${m[1]}`).toBeGreaterThanOrEqual(0);
        expect(s.slice(at, s.indexOf('\n', at + 1) + 200), `${f}: ${m[1]}`).not.toMatch(/router\.|location\.|disconnect\(/);
      }
    }
  });
});

describe('the app opened without a network', () => {
  const sw = readFileSync('public/sw.js', 'utf8');
  const fallback = sw.slice(sw.indexOf("if (req.mode === 'navigate')"), sw.indexOf('// ── Push notifications'));
  it('is given the page it asked for, or the same page opened another way, before the home page', () => {
    const order = ['caches.match(req))', 'caches.match(req, { ignoreSearch: true })', "caches.match('/')", 'Response.error()'].map((x) => fallback.indexOf(x));
    expect(order.every((x) => x > 0)).toBe(true); expect([...order].sort((a, b) => a - b)).toEqual(order);
  });
});
