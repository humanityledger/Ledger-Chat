// @vitest-environment jsdom
/** The screens of Overlap (/play) and what it leaves ready in the Appearance studio of the chat (22 Dec 2026). */
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Overlap } from '@/components/play/Overlap';
import { ThemePickerSheet } from '@/components/chat/ThemePickerSheet';
import { PLAY_KEY, SAVE_KEY, SKIES, fresh, parseProgress } from '@/lib/play/progress';
import { create } from '@/lib/play/engine';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
const show = (el: React.ReactElement): void => { const box = document.createElement('div'); document.body.append(box); root = createRoot(box); act(() => root!.render(el)); };
const all = (id: string): HTMLElement[] => [...document.querySelectorAll<HTMLElement>(`[data-testid="${id}"]`)];
const click = (el: Element | undefined): void => { if (!el) throw new Error('not on the screen'); act(() => { el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })); }); };
const press = (key: string, on: EventTarget = window): void => act(() => { on.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })); });
const radio = (name: string): HTMLElement | undefined => [...document.querySelectorAll<HTMLElement>('[role="radio"]')].find((r) => (r.getAttribute('aria-label') ?? r.textContent) === name);
const text = (): string => document.body.textContent ?? '';

const paint = new Proxy({}, { get: (_t, k) => (k === 'createRadialGradient' || k === 'createLinearGradient' ? () => ({ addColorStop: () => {} }) : () => {}), set: () => true });

beforeEach(() => {
  localStorage.clear(); window.history.replaceState({}, '', '/play');
  HTMLCanvasElement.prototype.getContext = (() => paint) as never;
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} unobserve() {} });
  vi.stubGlobal('Path2D', class {});
  window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as never;
  vi.stubGlobal('requestAnimationFrame', () => 1); vi.stubGlobal('cancelAnimationFrame', () => {});
  Element.prototype.scrollIntoView = () => {};
});
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ''; vi.unstubAllGlobals(); });

describe('the game', () => {
  it('starts with one tap, and the first sky is yours', () => {
    show(React.createElement(Overlap));
    click(all('play-start')[0]);
    expect(all('play-title')).toHaveLength(0); expect(all('play-score')[0].textContent).toBe('0');
    expect(parseProgress(localStorage.getItem(PLAY_KEY)).stage).toBe(0);
    expect(text()).toContain('Slide and let go');
  });
  it('drops with the keyboard, saves itself, and can be left and gone on with', () => {
    show(React.createElement(Overlap));
    click(all('play-start')[0]);
    press(' ');
    expect(JSON.parse(localStorage.getItem(SAVE_KEY)!).state.drops).toBe(1);
    press('Escape');
    expect(document.querySelector('[role="dialog"]')?.getAttribute('aria-label')).toBe('Paused');
    click(all('play-leave')[0]);
    click(all('play-resume')[0]);
    expect(all('play-title')).toHaveLength(0);
  });
  it('a challenge link says the score to beat', () => {
    window.history.replaceState({}, '', '/play?c=abc.zz');
    show(React.createElement(Overlap));
    expect(text()).toContain('1,295 to beat');
    click(all('play-challenge')[0]); expect(text()).toContain('To beat 1,295');
  });
  it('a broken save does not stop it', () => {
    localStorage.setItem(PLAY_KEY, '{"v":2,"missions":7'); localStorage.setItem(SAVE_KEY, JSON.stringify({ state: { ...create(1), bodies: [{ x: 'a' }] } }));
    show(React.createElement(Overlap)); expect(all('play-start')).toHaveLength(1);
  });
  it('shows what is won and what is not, and lets you wear the bubbles you have', () => {
    localStorage.setItem(PLAY_KEY, JSON.stringify({ ...fresh(), stage: 1, xp: 150 }));
    show(React.createElement(Overlap));
    click(all('play-prizes')[0]);
    expect(text().match(/Yours/g)).toHaveLength(2);
    expect((all('play-skin-gold')[0] as HTMLButtonElement).disabled).toBe(true);
    click(all('play-skin-candy')[0]); expect(parseProgress(localStorage.getItem(PLAY_KEY)).skin).toBe('candy');
  });
});

describe('the Appearance studio of the chat', () => {
  const studio = (over = {}) => { const onSelectWallpaper = vi.fn(), onSelectTheme = vi.fn(); show(React.createElement(ThemePickerSheet, { open: true, initialTab: 'wallpaper', currentThemeId: 'default', currentBubbleStyle: 'default', currentWallpaper: 'default', onSelectTheme, onSelectBubbleStyle: () => {}, onSelectWallpaper, onClose: () => {}, ...over })); return { onSelectWallpaper, onSelectTheme }; };
  it('without playing, the skies are locked and lead to the game', () => {
    const { onSelectWallpaper } = studio();
    const locked = all('play-locked');
    expect(locked).toHaveLength(SKIES.length); expect(locked.every((a) => a.getAttribute('href') === '/play?from=chat')).toBe(true);
    expect(radio('Blue hour')).toBeUndefined(); expect(onSelectWallpaper).not.toHaveBeenCalled();
  });
  it('what was won is picked like any other', () => {
    localStorage.setItem(PLAY_KEY, JSON.stringify({ ...fresh(), stage: 1, xp: 300 }));
    const { onSelectWallpaper } = studio();
    click(radio('Blue hour')); expect(onSelectWallpaper.mock.calls[0][0].id).toBe('play-blue-hour');
    expect(all('play-locked')).toHaveLength(SKIES.length - 2);
  });
  it('one won on another device stays picked here, and the arrows follow the screen', () => {
    const { onSelectWallpaper } = studio({ currentWallpaper: 'play-orbit' });
    const mine = radio('Orbit')!; expect(mine.getAttribute('aria-checked')).toBe('true');
    press('ArrowRight', mine); expect(onSelectWallpaper.mock.calls[0][0].id).toBe('default');
  });
  it('themes too', () => {
    localStorage.setItem(PLAY_KEY, JSON.stringify({ ...fresh(), xp: 300 }));
    const { onSelectTheme } = studio({ initialTab: 'theme' });
    click(radio('Bubblegum')); expect(onSelectTheme.mock.calls[0][0].id).toBe('play-bubblegum');
  });
});
