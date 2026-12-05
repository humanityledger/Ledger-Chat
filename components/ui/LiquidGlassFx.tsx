'use client';

/**
 * components/ui/LiquidGlassFx.tsx: the live part of Ledger Chat's liquid glass (app/liquid-glass.css).
 *
 * 5 Dec 2026, after bilalgursen/liquid-glass (MIT): its glass controls are each a WebGL2 lens with
 * spring physics. Browsers allow about sixteen WebGL contexts per page and a chat shows hundreds of
 * controls, so Ledger Chat keeps the look and the behaviour without WebGL:
 *  - a specular light that follows the pointer (and the finger, on press) across the glass;
 *  - a lens refraction filter (#lg-refract), used only where the browser draws it cheaply;
 *  - gel presses and springs in CSS (linear() curves), on transform and opacity only.
 *
 * One delegated listener for the whole page, at most one style write per animation frame, and only on
 * the control under the pointer: no per-element listeners, no layout reads outside that frame, nothing
 * while the page is hidden. Reduced motion or reduced transparency turns the light off.
 */
import { useEffect } from 'react';

/** Interactive glass that answers the pointer (app/liquid-glass.css, section 3). */
export const LENS_SELECTOR = [
  '.lg-lens',
  ':is(button, a, [role="button"], [role="tab"], [role="switch"], [role="menuitem"], label):is(.lg-orb, .lg-pill, .lg-tile, .lg-ink, .lg-recessed, .lg-smoke, .lg-swipe-gem)',
].join(', ');

export default function LiquidGlassFx() {
  useEffect(() => {
    const root = document.documentElement;
    const quiet = window.matchMedia('(prefers-reduced-motion: reduce), (prefers-reduced-transparency: reduce)');
    const fine = window.matchMedia('(hover: hover) and (pointer: fine)');
    let active: HTMLElement | null = null;
    let held: HTMLElement | null = null;
    let px = 0;
    let py = 0;
    let frame = 0;

    const paint = () => {
      frame = 0;
      const el = active;
      if (!el || !el.isConnected) return;
      // One layout read, then the writes: nothing else reads layout in this frame.
      const r = el.getBoundingClientRect();
      el.style.setProperty('--lg-x', `${Math.round(px - r.left)}px`);
      el.style.setProperty('--lg-y', `${Math.round(py - r.top)}px`);
      el.style.setProperty('--lg-r', `${Math.round(Math.max(r.width, r.height) * 1.1 + 24)}px`);
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(paint);
    };
    const unlight = () => {
      if (active) active.removeAttribute('data-lg-lit');
      active = null;
    };
    const light = (el: HTMLElement, mode: 'hover' | 'press') => {
      if (active !== el) unlight();
      active = el;
      if (el.getAttribute('data-lg-lit') !== mode) el.setAttribute('data-lg-lit', mode);
      schedule();
    };
    const find = (t: EventTarget | null): HTMLElement | null => {
      const el = t instanceof Element ? (t.closest(LENS_SELECTOR) as HTMLElement | null) : null;
      if (!el || (el as HTMLButtonElement).disabled || el.getAttribute('aria-disabled') === 'true') return null;
      return el;
    };
    /** The gel: pressed in while held, then a spring back (keyframes in app/liquid-glass.css). */
    const letGo = () => {
      const el = held;
      held = null;
      if (!el) return;
      el.removeAttribute('data-lg-press');
      if (quiet.matches || !el.isConnected) return;
      el.setAttribute('data-lg-release', '');
      const done = () => { el.removeAttribute('data-lg-release'); el.removeEventListener('animationend', onEnd); };
      const onEnd = (e: AnimationEvent) => { if (e.target === el && e.animationName === 'lg-release') done(); };
      el.addEventListener('animationend', onEnd);
      window.setTimeout(done, 900);
    };

    const onMove = (e: PointerEvent) => {
      if (quiet.matches) return;
      px = e.clientX;
      py = e.clientY;
      if (held) { schedule(); return; }
      if (e.pointerType !== 'mouse') return;
      const el = find(e.target);
      if (el) light(el, 'hover');
      else unlight();
    };
    const onDown = (e: PointerEvent) => {
      if (quiet.matches || e.button > 0) return;
      const el = find(e.target);
      if (!el) return;
      if (held && held !== el) letGo();
      held = el;
      el.removeAttribute('data-lg-release');
      el.setAttribute('data-lg-press', '');
      px = e.clientX;
      py = e.clientY;
      light(el, 'press');
    };
    const onUp = (e: PointerEvent) => {
      if (!held) return;
      const el = held;
      letGo();
      if (e.pointerType === 'mouse' && fine.matches && el.isConnected && el.matches(':hover')) light(el, 'hover');
      else if (active === el) unlight();
    };
    const onLeave = () => { letGo(); unlight(); };
    const onHide = () => { if (document.hidden) onLeave(); };

    root.setAttribute('data-lg-fx', '1');
    document.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('pointerdown', onDown, { passive: true });
    document.addEventListener('pointerup', onUp, { passive: true });
    document.addEventListener('pointercancel', onUp, { passive: true });
    document.documentElement.addEventListener('pointerleave', onLeave);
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
      document.documentElement.removeEventListener('pointerleave', onLeave);
      window.removeEventListener('blur', onLeave);
      document.removeEventListener('visibilitychange', onHide);
    };
  }, []);

  // The lens: a displacement map drawn as a gradient (edges bend the backdrop, the centre stays true),
  // referenced by app/liquid-glass.css only in browsers that apply SVG filters to backdrop-filter.
  return (
    <svg aria-hidden="true" focusable="false" width="0" height="0" style={{ position: 'absolute', width: 0, height: 0, overflow: 'hidden', pointerEvents: 'none' }}>
      <defs>
        <filter id="lg-refract" x="0" y="0" width="100%" height="100%" filterUnits="objectBoundingBox" primitiveUnits="objectBoundingBox" colorInterpolationFilters="sRGB">
          <feImage
            result="map"
            x="0"
            y="0"
            width="1"
            height="1"
            preserveAspectRatio="none"
            href={`data:image/svg+xml;utf8,${encodeURIComponent(
              "<svg xmlns='http://www.w3.org/2000/svg' width='100' height='100'><defs><linearGradient id='r' x1='0' x2='1'><stop offset='0' stop-color='#f00'/><stop offset='.18' stop-color='#800000'/><stop offset='.82' stop-color='#800000'/><stop offset='1' stop-color='#000'/></linearGradient><linearGradient id='g' y1='0' y2='1' x1='0' x2='0'><stop offset='0' stop-color='#0f0'/><stop offset='.18' stop-color='#008000'/><stop offset='.82' stop-color='#008000'/><stop offset='1' stop-color='#000'/></linearGradient></defs><rect width='100' height='100' fill='url(#r)'/><rect width='100' height='100' fill='url(#g)' style='mix-blend-mode:screen'/></svg>"
            )}`}
          />
          <feDisplacementMap in="SourceGraphic" in2="map" scale="0.08" xChannelSelector="R" yChannelSelector="G" />
        </filter>
      </defs>
    </svg>
  );
}
