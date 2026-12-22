// @vitest-environment jsdom
/** The glass tab bar with real events (components/ui/GlassTabs.tsx, 22 Dec 2026). jsdom has no layout: the boxes are given here. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import React, { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { DRAG_SLOP_PX, GlassTabs, HOLD_MS } from '@/components/ui/GlassTabs';

let root: Root, host: HTMLElement, picked: string[], quiet = false;
const W = 100, H = 40;
function Bar({ refuse, drag }: { refuse?: string; drag?: boolean }) {
  const [on, set] = useState('a');
  return React.createElement(GlassTabs, { role: 'tablist', drag, 'data-testid': 'bar' } as any,
    ['a', 'b', 'c'].map((id) => React.createElement('button', { key: id, id: `t-${id}`, type: 'button', role: 'tab', 'aria-selected': on === id, onClick: () => { picked.push(id); if (id !== refuse) set(id); } }, id)));
}
const rect = (x: number, w: number) => ({ left: x, top: 0, right: x + w, bottom: H, width: w, height: H, x, y: 0, toJSON: () => ({}) }) as DOMRect;
const bar = () => host.querySelector<HTMLElement>('[data-lg-tabs]')!;
const lens = () => host.querySelector<HTMLElement>('.lg-tabs__lens')!;
const tab = (id: string) => host.querySelector<HTMLElement>(`#t-${id}`)!;
const x = () => Number(lens().style.transform.match(/translate3d\(([-\d.]+)px/)?.[1]);
const send = (el: Element, type: string, cx: number, cy = 20) => act(async () => { el.dispatchEvent(Object.assign(new MouseEvent(type, { bubbles: true, cancelable: true, clientX: cx, clientY: cy, button: 0 }), { pointerId: 1, isPrimary: true, pointerType: 'touch' })); });
const wait = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const mount = async (p: object = {}) => { await act(async () => { root.render(React.createElement(Bar, p)); }); await wait(50); };

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance', 'Date'] });
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true; (globalThis as any).React = React;
  picked = []; quiet = false;
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  window.matchMedia = ((q: string) => ({ matches: quiet && q.includes('motion'), addEventListener() {}, removeEventListener() {} })) as any;
  const at = (el: HTMLElement) => (el.id.startsWith('t-') ? 'abc'.indexOf(el.id[2]) : -1);
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (this: HTMLElement) { return at(this) < 0 ? 300 : W; });
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) { const i = at(this); return i < 0 ? rect(0, 300) : rect(i * W, W); });
  HTMLElement.prototype.setPointerCapture ??= () => {};
  host = document.createElement('div'); document.body.append(host); root = createRoot(host);
});
afterEach(async () => { await act(async () => root.unmount()); host.remove(); vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe('one drop under the open tab', () => {
  it('starts on it, and a tap sends it to another on a spring', async () => {
    await mount();
    expect(bar().hasAttribute('data-lg-ready')).toBe(true);
    expect(x()).toBe(0);
    await act(async () => { tab('c').click(); });
    await wait(60);
    expect(x()).toBeGreaterThan(5);
    expect(x()).toBeLessThan(200);
    await wait(1500);
    expect(x()).toBe(200);
    expect(picked).toEqual(['c']);
  });

  it('dragged, it lifts with an enlarged copy and opens the nearest tab once; the copy goes away', async () => {
    await mount();
    await send(tab('a'), 'pointerdown', 50);
    await send(tab('a'), 'pointermove', 50 + DRAG_SLOP_PX + 2);
    expect(bar().hasAttribute('data-lg-held')).toBe(true);
    expect(lens().querySelectorAll('[role="tab"]')).toHaveLength(3);
    expect(lens().querySelectorAll('[id]')).toHaveLength(0);
    await send(tab('a'), 'pointermove', 160);
    await wait(300);
    expect(x()).toBeCloseTo(110, 0);
    await send(tab('a'), 'pointerup', 160);
    await wait(1500);
    expect(picked).toEqual(['b']);
    expect(x()).toBe(100);
    expect(bar().hasAttribute('data-lg-held')).toBe(false);
    expect(lens().querySelectorAll('[role="tab"]')).toHaveLength(0);
  });

  it('a tap that trembles is a tap; a finger that scrolls is not a drag; a finger at rest lifts it', async () => {
    await mount();
    await send(tab('b'), 'pointerdown', 150); await send(tab('b'), 'pointermove', 153); await send(tab('b'), 'pointerup', 153);
    expect(bar().hasAttribute('data-lg-held')).toBe(false);
    await send(tab('b'), 'pointerdown', 150, 20); await send(tab('b'), 'pointermove', 152, 20 + DRAG_SLOP_PX + 4);
    await wait(HOLD_MS + 50);
    expect(bar().hasAttribute('data-lg-held')).toBe(false);
    await send(tab('b'), 'pointerup', 152, 60);
    await send(tab('b'), 'pointerdown', 150); await wait(HOLD_MS + 20);
    expect(bar().hasAttribute('data-lg-held')).toBe(true);
    await send(tab('b'), 'pointerup', 150); await wait(1200);
    expect(picked).toEqual(['b']);
  });

  it('comes back when the page refuses the tab, and when the gesture is taken away', async () => {
    await mount({ refuse: 'c' });
    await send(tab('a'), 'pointerdown', 50); await send(tab('a'), 'pointermove', 280); await send(tab('a'), 'pointerup', 280);
    await wait(2000);
    expect(picked).toEqual(['c']);
    expect(x()).toBe(0);
    await send(tab('a'), 'pointerdown', 50); await send(tab('a'), 'pointermove', 150); await send(tab('a'), 'pointercancel', 150);
    await wait(2000);
    expect(picked).toEqual(['c']);
    expect(x()).toBe(0);
  });

  it('arrow keys, Home and End move and open', async () => {
    await mount();
    const key = async (k: string) => { await act(async () => { document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true })); }); };
    tab('a').focus();
    for (const k of ['ArrowRight', 'End', 'ArrowRight', 'ArrowLeft', 'Home', 'x']) await key(k);
    expect(picked).toEqual(['b', 'c', 'a', 'c', 'a']);
  });

  it('with reduced motion it is there at once and never lifts; without drag it only glides', async () => {
    quiet = true;
    await mount();
    await act(async () => { tab('c').click(); }); await wait(0);
    expect(x()).toBe(200);
    await send(tab('c'), 'pointerdown', 250); await send(tab('c'), 'pointermove', 100);
    expect(bar().hasAttribute('data-lg-held')).toBe(false);
    quiet = false;
    await mount({ drag: false });
    await send(tab('c'), 'pointerdown', 250); await send(tab('c'), 'pointermove', 100);
    expect(bar().hasAttribute('data-lg-held')).toBe(false);
  });
});

describe('every tab bar of the app is this one', () => {
  it('no component draws a tablist of its own, except the three with a reason', () => {
    // Emoji panel: its capsule follows the panes under the finger. Private wallet: a protected design.
    const own = new Set(['components/chat/ExpressionPicker.tsx', 'components/zk/wallet/WalletUI.tsx']);
    const walk = (d: string): string[] => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${d}/${e.name}`) : e.name.endsWith('.tsx') ? [`${d}/${e.name}`] : []));
    const bad = walk('components').filter((f) => !/^components\/(landing|docs|status|dashboard)\//.test(f) && !own.has(f) && /<(div|nav|ul)[^>]*role="tablist"/.test(fs.readFileSync(f, 'utf8')));
    expect(bad).toEqual([]);
  });
});
