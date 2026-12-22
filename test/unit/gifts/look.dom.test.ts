// @vitest-environment jsdom
/** The gifts before there is a contract, and the More menu that opens over the page (23 Dec 2026). */
import { act, createElement as h, type ReactElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HeaderMenu } from '@/components/chat/conversation/HeaderMenu';
import { GiftLook } from '@/components/gifts/GiftLook';
import { GIFTS } from '@/lib/gifts/catalogue';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
vi.mock('@/components/gifts/GiftStage', () => ({ GiftStage: ({ wrapped, words }: { wrapped?: boolean; words?: string }) => h('div', { 'data-testid': 'stage', 'data-wrapped': String(!!wrapped), 'data-words': words ?? '' }) }));

let root: Root, box: HTMLElement;
const show = (el: ReactElement): void => act(() => root.render(el));
const all = (id: string): HTMLElement[] => [...document.querySelectorAll<HTMLElement>(`[data-testid="${id}"]`)];
const click = (el: Element | null | undefined): void => { if (!el) throw new Error('not on the screen'); act(() => { el.dispatchEvent(new MouseEvent('click', { bubbles: true })); }); };
const write = (el: HTMLElement, v: string): void => act(() => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); });
const text = (): string => document.body.textContent ?? '';
beforeEach(() => { box = document.createElement('div'); document.body.append(box); root = createRoot(box); });
afterEach(() => { act(() => root.unmount()); document.body.innerHTML = ''; });

describe('looking at the gifts', () => {
  it('shows the five, says they cannot be given yet, and puts no price on them', () => {
    show(h(GiftLook, { onClose: () => {} })); for (const g of GIFTS) expect(all(`gift-${g.kind}`)).toHaveLength(1);
    expect(text()).toContain('They cannot be given yet'); expect(text()).not.toMatch(/USDC|\d\.\d\d/);
    click(all('gift-heart')[0]); expect(text()).toContain('nothing is sent, paid or saved'); expect(text()).not.toMatch(/USDC|\d\.\d\d/); expect(all('gift-give')).toHaveLength(0);
  });
  it('wraps one with your words, with one 3D scene at a time', () => {
    show(h(GiftLook, { onClose: () => {} })); click(all('gift-letter')[0]); write(all('gift-note')[0], 'See you in Lisbon'); click(all('gift-wrap')[0]);
    expect(all('stage')).toHaveLength(1); expect(all('stage')[0].dataset).toMatchObject({ wrapped: 'true', words: 'See you in Lisbon' });
    click([...document.querySelectorAll('button')].find((b) => b.textContent === 'Later')); expect(all('gift-wrap')).toHaveLength(1);
  });
});

describe('the More menu', () => {
  it('is on the page, not inside the glass of the header, and a touch outside closes it', () => {
    const close = vi.fn(); show(h('div', { 'data-conversation-header': '' }, h('button', { 'aria-haspopup': 'menu' }, 'More'), h(HeaderMenu, { label: 'More options', onClose: close, children: h('button', { role: 'menuitem' }, 'Contact info') })));
    const menu = document.querySelector('[role="menu"]')!; expect(menu.getAttribute('aria-label')).toBe('More options'); expect(box.contains(menu)).toBe(false);
    click(menu.querySelector('[role="menuitem"]')); expect(close).not.toHaveBeenCalled(); click(all('header-menu-scrim')[0]); expect(close).toHaveBeenCalledTimes(1);
    act(() => { menu.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); }); expect(close).toHaveBeenCalledTimes(2);
  });
});
