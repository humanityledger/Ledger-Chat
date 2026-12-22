'use client';

/**
 * components/ui/LiquidGlassFx.tsx: the live part of Ledger Chat's liquid glass (app/liquid-glass.css).
 *
 * 5 Dec 2026, after bilalgursen/liquid-glass (MIT): its glass controls are each a WebGL2 lens with
 * spring physics. Browsers allow about sixteen WebGL contexts per page and a chat shows hundreds of
 * controls, so Ledger Chat keeps the look and the behaviour without WebGL:
 *  - a specular light that follows the pointer, and the finger while pressed;
 *  - a gel press that behaves like a native one: on touch it waits a moment (a scroll is not a
 *    press), every tap is visible for at least a short beat, a finger dragged off the control lets
 *    it spring back and back on presses it again, and Space or Enter press it from the keyboard.
 *
 * One delegated listener per event type for the whole page, at most one layout read and one set of
 * style writes per animation frame, only on the control in use. Nothing runs while the page is
 * hidden. Reduced motion or reduced transparency turns it all off.
 */
import { useEffect } from 'react';
import { judge, readTier, startTier, type DeviceHints, type GlassTier } from '@/lib/ui/glass-tier';

/** Interactive glass that answers the pointer (app/liquid-glass.css, sections 2 and 3). */
export const LENS_SELECTOR = [
  '.lg-lens',
  ':is(button, a, [role="button"], [role="tab"], [role="switch"], [role="menuitem"], label):is(.lg-orb, .lg-pill, .lg-tile, .lg-ink, .lg-recessed, .lg-smoke, .lg-swipe-gem, .ld-btn, .ld-icon-btn)',
].join(', ');

/** On touch, how long a finger rests before it is a press, and how far it may move first (iOS-like). */
export const TOUCH_DELAY_MS = 60;
export const TOUCH_SLOP_PX = 10;
/** Every press stays visible at least this long, so a quick tap is seen. */
export const MIN_PRESS_MS = 110;
/** A finger or mouse this far outside a held control lets it spring back (UIKit uses about 70). */
export const RELEASE_MARGIN_PX = 36;

/** Where this visit's glass level is kept, and how long after the last scroll event a scroll is over. */
const TIER_KEY = 'hl.lg.tier';
const SCROLL_END_MS = 140;

/** Sets the glass level (lib/ui/glass-tier.ts) and measures it: frames are counted only while something scrolls. */
function watchFrames(root: HTMLElement): () => void {
  let tier: GlassTier = startTier({ deviceMemory: (navigator as DeviceHints).deviceMemory, hardwareConcurrency: navigator.hardwareConcurrency, saveData: (navigator as { connection?: DeviceHints }).connection?.saveData });
  try { tier = readTier(sessionStorage.getItem(TIER_KEY)) ?? tier; } catch { /* storage blocked */ }
  root.setAttribute('data-lg-tier', tier);
  let bad = 0;
  let frames: number[] = [];
  let raf = 0;
  let last = 0;
  let until = 0;
  const tick = (now: number) => {
    raf = 0;
    if (last && now - last < 1000) frames.push(now - last);
    last = now;
    if (now < until && !document.hidden) { raf = requestAnimationFrame(tick); return; }
    last = 0;
    const r = judge(tier, bad, frames.slice(0, 600));
    frames = [];
    bad = r.bad;
    if (r.tier === tier) return;
    tier = r.tier;
    root.setAttribute('data-lg-tier', tier);
    try { sessionStorage.setItem(TIER_KEY, tier); } catch { /* storage blocked */ }
  };
  const onScroll = () => {
    until = performance.now() + SCROLL_END_MS;
    if (!raf && tier !== 'solid') raf = requestAnimationFrame(tick);
  };
  document.addEventListener('scroll', onScroll, { passive: true, capture: true });
  return () => {
    if (raf) cancelAnimationFrame(raf);
    document.removeEventListener('scroll', onScroll, { capture: true });
    root.removeAttribute('data-lg-tier');
  };
}

export default function LiquidGlassFx() {
  useEffect(() => watchFrames(document.documentElement), []);
  useEffect(() => {
    const root = document.documentElement;
    const quiet = window.matchMedia('(prefers-reduced-motion: reduce), (prefers-reduced-transparency: reduce)');
    const fine = window.matchMedia('(hover: hover) and (pointer: fine)');

    let lit: HTMLElement | null = null; // the control carrying the light
    let held: HTMLElement | null = null; // the control being pressed
    let heldAt = 0;
    let outside = false;
    let pending: { el: HTMLElement; x: number; y: number; timer: number } | null = null;
    let px = 0;
    let py = 0;
    let frame = 0;
    const endTimers = new WeakMap<HTMLElement, number>();

    const scaleOf = (el: HTMLElement) => {
      const v = parseFloat(getComputedStyle(el).scale);
      return Number.isFinite(v) ? v : 1;
    };
    const press = (el: HTMLElement) => {
      el.style.setProperty('--lg-from', String(el.hasAttribute('data-lg-release') ? scaleOf(el) : 1));
      el.removeAttribute('data-lg-release');
      el.setAttribute('data-lg-press', '');
    };
    /** Spring back from wherever the press has got to. */
    const springBack = (el: HTMLElement) => {
      if (!el.hasAttribute('data-lg-press')) return;
      const from = el.isConnected ? scaleOf(el) : 1;
      el.removeAttribute('data-lg-press');
      if (!el.isConnected || quiet.matches) return;
      el.style.setProperty('--lg-from', String(from));
      el.setAttribute('data-lg-release', '');
      const prev = endTimers.get(el);
      if (prev) window.clearTimeout(prev);
      const done = () => {
        el.removeAttribute('data-lg-release');
        el.removeEventListener('animationend', onEnd);
        endTimers.delete(el);
      };
      const onEnd = (e: AnimationEvent) => {
        if (e.target === el && e.animationName === 'lg-release') done();
      };
      el.addEventListener('animationend', onEnd);
      endTimers.set(el, window.setTimeout(done, 1000));
    };

    const paint = () => {
      frame = 0;
      const el = lit;
      if (!el || !el.isConnected) return;
      // One layout read, then the writes: nothing else reads layout in this frame.
      const r = el.getBoundingClientRect();
      if (held === el) {
        const out = px < r.left - RELEASE_MARGIN_PX || px > r.right + RELEASE_MARGIN_PX || py < r.top - RELEASE_MARGIN_PX || py > r.bottom + RELEASE_MARGIN_PX;
        if (out !== outside) {
          outside = out;
          if (out) springBack(el);
          else press(el);
          el.setAttribute('data-lg-lit', out ? 'hover' : 'press');
        }
      }
      el.style.setProperty('--lg-x', `${Math.round(px - r.left)}px`);
      el.style.setProperty('--lg-y', `${Math.round(py - r.top)}px`);
      el.style.setProperty('--lg-r', `${Math.round(Math.max(r.width, r.height) * 0.85 + 12)}px`);
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(paint);
    };
    const unlight = () => {
      if (lit) lit.removeAttribute('data-lg-lit');
      lit = null;
    };
    const light = (el: HTMLElement, mode: 'hover' | 'press') => {
      if (lit !== el) unlight();
      lit = el;
      if (el.getAttribute('data-lg-lit') !== mode) el.setAttribute('data-lg-lit', mode);
      schedule();
    };
    const find = (t: EventTarget | null): HTMLElement | null => {
      const el = t instanceof Element ? (t.closest(LENS_SELECTOR) as HTMLElement | null) : null;
      if (!el || (el as HTMLButtonElement).disabled || el.getAttribute('aria-disabled') === 'true') return null;
      return el;
    };

    const begin = (el: HTMLElement) => {
      if (held && held !== el) end(false);
      held = el;
      heldAt = performance.now();
      outside = false;
      press(el);
      light(el, 'press');
    };
    /** Let go: at least MIN_PRESS_MS after the press began, so a quick tap is seen. */
    const end = (hover: boolean) => {
      const el = held;
      held = null;
      outside = false;
      if (!el) return;
      const finish = () => {
        if (held === el) return; // pressed again meanwhile
        springBack(el);
        if (hover && fine.matches && el.isConnected && el.matches(':hover')) light(el, 'hover');
        else if (lit === el) unlight();
      };
      const wait = MIN_PRESS_MS - (performance.now() - heldAt);
      if (wait > 8 && el.isConnected) window.setTimeout(finish, wait);
      else finish();
    };
    const cancelPending = () => {
      if (!pending) return;
      window.clearTimeout(pending.timer);
      pending = null;
    };

    const onMove = (e: PointerEvent) => {
      if (quiet.matches) return;
      px = e.clientX;
      py = e.clientY;
      if (pending && Math.hypot(px - pending.x, py - pending.y) > TOUCH_SLOP_PX) cancelPending(); // a scroll
      if (held) { schedule(); return; }
      if (e.pointerType !== 'mouse') return;
      const el = find(e.target);
      if (el) light(el, 'hover');
      else unlight();
    };
    const onDown = (e: PointerEvent) => {
      if (quiet.matches || e.button > 0 || !e.isPrimary) return;
      const el = find(e.target);
      if (!el) return;
      px = e.clientX;
      py = e.clientY;
      cancelPending();
      if (e.pointerType === 'mouse' || e.pointerType === 'pen') { begin(el); return; }
      pending = { el, x: px, y: py, timer: window.setTimeout(() => { const p = pending; pending = null; if (p) begin(p.el); }, TOUCH_DELAY_MS) };
    };
    const onUp = (e: PointerEvent) => {
      if (!e.isPrimary) return;
      if (pending) {
        // Lifted before the delay: a tap. Show it, briefly.
        const el = pending.el;
        cancelPending();
        if (e.type === 'pointerup') { begin(el); end(false); }
        return;
      }
      end(e.pointerType === 'mouse' && e.type === 'pointerup');
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (quiet.matches || e.repeat || (e.key !== ' ' && e.key !== 'Enter')) return;
      const el = find(e.target);
      if (!el || el !== document.activeElement) return;
      const r = el.getBoundingClientRect();
      px = r.left + r.width / 2;
      py = r.top + r.height * 0.3;
      begin(el);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (held && (e.key === ' ' || e.key === 'Enter')) end(false);
    };
    const onLeave = () => { cancelPending(); end(false); unlight(); };
    /** A wheel or keyboard scroll moves the page under a still mouse: the light it left goes out. */
    const onScroll = () => { if (!held) unlight(); };
    const onHide = () => { if (document.hidden) onLeave(); };
    /** The mouse left the window. (A finger "leaves" after every lift: that is handled by onUp.) */
    const onRootLeave = (e: PointerEvent) => { if (e.pointerType === 'mouse') onLeave(); };

    root.setAttribute('data-lg-fx', '1');
    const opts = { passive: true } as const;
    document.addEventListener('pointermove', onMove, opts);
    document.addEventListener('pointerdown', onDown, opts);
    document.addEventListener('pointerup', onUp, opts);
    document.addEventListener('pointercancel', onUp, opts);
    document.addEventListener('keydown', onKeyDown, opts);
    document.addEventListener('keyup', onKeyUp, opts);
    document.addEventListener('contextmenu', onLeave, opts);
    document.addEventListener('scroll', onScroll, { passive: true, capture: true });
    root.addEventListener('pointerleave', onRootLeave);
    window.addEventListener('blur', onLeave);
    document.addEventListener('visibilitychange', onHide);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      onLeave();
      root.removeAttribute('data-lg-fx');
      document.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('pointerup', onUp);
      document.removeEventListener('pointercancel', onUp);
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('keyup', onKeyUp);
      document.removeEventListener('contextmenu', onLeave);
      document.removeEventListener('scroll', onScroll, { capture: true });
      root.removeEventListener('pointerleave', onRootLeave);
      window.removeEventListener('blur', onLeave);
      document.removeEventListener('visibilitychange', onHide);
    };
  }, []);

  return null;
}
