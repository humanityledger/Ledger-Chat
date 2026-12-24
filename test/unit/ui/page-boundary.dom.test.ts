// @vitest-environment jsdom
/**
 * The boundary around the whole page (24 Dec 2026, the operator, iPhone): the chat did not download and a small
 * notice stayed alone in a corner, with a "Try again" that could never work. Real React, real lazy loading.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import React, { act, lazy, Suspense } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import * as recovery from '@/lib/errors/chunk-recovery';
import { SafeErrorBoundary } from '@/components/ui/SafeErrorBoundary';

let root: Root, host: HTMLElement, sent: string[], clock = Date.now();
const reload = vi.spyOn(recovery, 'reloadForFreshChunks');
const h = React.createElement;
beforeEach(() => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  vi.spyOn(console, 'error').mockImplementation(() => {});
  sent = []; vi.stubGlobal('fetch', async (_u: string, o: RequestInit) => { sent.push(String(o.body)); return new Response(null, { status: 204 }); });
  host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host);
  vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(clock += 60_000); // reports are 10 s apart
});
afterEach(async () => { await act(async () => root.unmount()); host.remove(); vi.useRealTimers(); vi.unstubAllGlobals(); });
const draw = (child: React.ReactNode, props = {}) => act(async () => { root.render(h(SafeErrorBoundary, { zone: 'page', page: true, ...props } as never, h(Suspense, { fallback: null }, child))); await new Promise((r) => setTimeout(r, 5)); });
const Missing = () => lazy(async () => { throw Object.assign(new Error('Loading chunk 72089 failed.'), { name: 'ChunkLoadError' }); });

it('a piece that did not download: the page loads again by itself, with no error on the screen', async () => {
  reload.mockReturnValue(true);
  await draw(h(Missing()));
  expect(reload).toHaveBeenCalledTimes(1);
  expect(host.textContent).not.toContain('Something went wrong');
  expect(JSON.parse(sent[0])).toMatchObject({ kind: 'render_crash', error: 'page: ChunkLoadError: Loading chunk 72089 failed.' });
});

it('if that did not help either: the full screen, with its code', async () => {
  reload.mockReturnValue(false);
  await draw(h(Missing()));
  expect(host.querySelector('[data-testid="zone-error"]')).toBeNull();
  expect(host.textContent).toContain('Your wallet, keys and messages are not affected.');
  expect(host.textContent).toMatch(/e-[0-9a-z]{6}/);
});

it('a failure that happens once is drawn again and nobody sees it; one that stays is shown', async () => {
  // Broken until the boundary has caught it (it reports first), so React's own second try fails too.
  const Once = () => { if (!sent.length) throw new Error('not ready'); return h('p', null, 'the chat'); };
  await draw(h(Once));
  expect(sent).toHaveLength(1);
  expect(host.textContent).toBe('the chat');
  await act(async () => root.unmount()); root = createRoot(host);
  await draw(h(() => { throw new Error('always'); }));
  expect(host.textContent).toContain('Something went wrong');
});

it('a panel keeps its small notice', async () => {
  await draw(h(() => { throw new Error('x'); }), { zone: 'settings', page: undefined });
  expect(host.querySelector('[data-zone="settings"]')).not.toBeNull();
});
