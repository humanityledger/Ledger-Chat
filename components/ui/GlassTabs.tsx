'use client';
/**
 * components/ui/GlassTabs.tsx: a tab bar whose open tab is one drop of liquid glass (22 Dec 2026).
 *
 * Every tab bar of Ledger Chat uses it, so all of them answer the same way, on a phone and on a computer:
 *  - a tap opens the tab and the drop glides there on a spring, stretched along its way by its speed;
 *  - held or dragged, the drop lifts, follows the finger or the mouse and enlarges what is under it; let
 *    go, it springs into the nearest tab and opens it. The page's own scrolling is never taken;
 *  - arrow keys, Home and End move between tabs.
 *
 * The bar keeps its own markup: the items are its children, and the open one is whichever says so
 * (aria-selected, aria-pressed or aria-current). Until this runs, and without JavaScript, the open tab wears
 * its own background, so nothing is ever unmarked. Reduced motion: the drop moves at once and never lifts.
 *
 * Cost: nothing runs at rest. While the drop moves, one animation frame reads no layout (the boxes are
 * measured when they change) and writes one element's transform, width and height. No backdrop-filter
 * at all, so it can sit in a list or a sheet; the copy and its refraction exist only while it is held.
 */
import React, { useEffect, useImperativeHandle, useRef } from 'react';
import { advance, boxAlong, FOLLOW, GLIDE, magnifier, nearest, settled, stretch, type Axis, type Box, type Spring } from '@/lib/ui/liquid';
import { canRefract, refraction } from '@/lib/ui/refraction';

/** Travel before a press becomes a drag (a tap stays a tap), and how long a still finger rests before the drop lifts. */
export const DRAG_SLOP_PX = 8;
export const HOLD_MS = 190;
/** How much the lifted drop grows, and how much it enlarges what is under it. */
export const LIFT = { grow: 0.09, zoom: 1.16 } as const;
/** A drop as wide as half a screen enlarges less, or a label near its edge would run out of it. */
const zoomFor = (w: number) => (LIFT.zoom - 1) * Math.min(1, 140 / Math.max(1, w));
const ON = '[aria-selected="true"], [aria-pressed="true"], [aria-current="page"]';

export interface GlassTabsProps extends React.HTMLAttributes<HTMLElement> {
  as?: 'div' | 'nav';
  /** Which children are tabs. */
  items?: string;
  axis?: Axis;
  /** pearl: a light drop under dark text. ink: a dark one under white text. */
  tone?: 'pearl' | 'ink';
  /** Off where the bar itself scrolls sideways or wraps onto several lines: the drop still glides. */
  drag?: boolean;
}

export const GlassTabs = React.forwardRef<HTMLElement, GlassTabsProps>(function GlassTabs(
  { as = 'div', items = '[role="tab"]', axis = 'x', tone = 'pearl', drag = true, className = '', children, onKeyDown, ...rest }, outer,
) {
  const bar = useRef<HTMLElement | null>(null);
  const lens = useRef<HTMLSpanElement>(null);
  const optic = useRef<HTMLSpanElement>(null);
  useImperativeHandle(outer, () => bar.current as HTMLElement);

  useEffect(() => {
    const el = bar.current;
    const drop = lens.current;
    const glass = optic.current;
    if (!el || !drop || !glass) return;
    const quiet = window.matchMedia('(prefers-reduced-motion: reduce)');
    const s: Record<'x' | 'y' | 'w' | 'h' | 'lift', Spring> = { x: { x: 0, v: 0 }, y: { x: 0, v: 0 }, w: { x: 0, v: 0 }, h: { x: 0, v: 0 }, lift: { x: 0, v: 0 } };
    let to: Box | null = null;
    let tabs: HTMLElement[] = [];
    let boxes: Box[] = [];
    let placed = false;
    let raf = 0;
    let last = 0;
    let copied = false;
    let finger: { id: number; x0: number; y0: number; at: number; on: boolean; timer: number } | null = null;

    const scale = (r: DOMRect) => (el.offsetWidth ? r.width / el.offsetWidth : 1) || 1;
    const measure = () => {
      tabs = [...el.querySelectorAll<HTMLElement>(items)].filter((t) => t.offsetWidth > 0 && !drop.contains(t) && t.closest('[data-lg-tabs]') === el);
      // From the rectangles, not offsetLeft: that one is rounded, and half a pixel shows on an edge. Divided
      // by the scale the bar is drawn at (the dock draws in, sheets arrive from 98 %).
      const r = el.getBoundingClientRect();
      const k = scale(r);
      boxes = tabs.map((t) => {
        const b = t.getBoundingClientRect();
        return { x: (b.left - r.left) / k - el.clientLeft + el.scrollLeft, y: (b.top - r.top) / k - el.clientTop + el.scrollTop, w: b.width / k, h: b.height / k };
      });
    };
    const openIndex = () => tabs.findIndex((t) => t.matches(ON));

    const write = () => {
      const b = { x: s.x.x, y: s.y.x, w: Math.max(0, s.w.x), h: Math.max(0, s.h.x) };
      const l = Math.max(0, s.lift.x);
      const k = stretch(axis === 'x' ? s.x.v : s.y.v);
      const g = 1 + LIFT.grow * l;
      const [sx, sy] = axis === 'x' ? [k.along * g, k.across * g] : [k.across * g, k.along * g];
      drop.style.width = `${b.w.toFixed(2)}px`;
      drop.style.height = `${b.h.toFixed(2)}px`;
      drop.style.transform = `translate3d(${b.x.toFixed(2)}px, ${b.y.toFixed(2)}px, 0) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`;
      if (copied) glass.style.transform = magnifier(b, 1 + zoomFor(b.w) * Math.min(1, l));
    };
    const frame = (now: number) => {
      raf = 0;
      if (!to) return;
      const dt = last ? (now - last) / 1000 : 1 / 60;
      last = now;
      const held = !!finger?.on;
      const f = held ? FOLLOW : GLIDE;
      advance(s.x, to.x, dt, f);
      advance(s.y, to.y, dt, f);
      advance(s.w, to.w, dt, f);
      advance(s.h, to.h, dt, f);
      advance(s.lift, held ? 1 : 0, dt, GLIDE);
      const still = settled(s.x, to.x) && settled(s.y, to.y) && settled(s.w, to.w) && settled(s.h, to.h) && settled(s.lift, held ? 1 : 0, 0.004);
      if (still) {
        for (const k of ['x', 'y', 'w', 'h'] as const) s[k] = { x: to[k], v: 0 };
        s.lift = { x: held ? 1 : 0, v: 0 };
      }
      write();
      if (still) { last = 0; if (!held) lower(); } else raf = requestAnimationFrame(frame);
    };
    const wake = () => { if (!raf) raf = requestAnimationFrame(frame); };

    /** Sends the drop to the open tab: at once the first time or when the bar changed size, gliding after. */
    const rest = (jump: boolean) => {
      if (finger?.on) return;
      const i = openIndex();
      if (i < 0) { el.removeAttribute('data-lg-ready'); placed = false; return; }
      to = boxes[i];
      drop.style.borderRadius = getComputedStyle(tabs[i]).borderRadius;
      if (jump || !placed || quiet.matches) {
        for (const k of ['x', 'y', 'w', 'h'] as const) s[k] = { x: to[k], v: 0 };
        s.lift = { x: 0, v: 0 };
        write();
        lower();
      } else wake();
      placed = true;
      el.setAttribute('data-lg-ready', '');
    };

    /** The lifted glass: an enlarged copy of the labels, bent at the rim (lib/ui/refraction.ts). */
    const bend = (b: Box) => (canRefract() ? refraction(b.w, b.h, parseFloat(getComputedStyle(drop).borderRadius) || 0) : null);
    const raise = () => {
      const b = to;
      if (!b) return;
      const bent = bend(b);
      glass.parentElement!.style.filter = bent ?? '';
      if (!copied) {
        copied = true;
        glass.style.width = `${el.offsetWidth}px`;
        glass.style.height = `${el.offsetHeight}px`;
        glass.replaceChildren(...tabs.map((t, i) => {
          const c = t.cloneNode(true) as HTMLElement;
          for (const n of [c, ...c.querySelectorAll<HTMLElement>('[id]')]) n.removeAttribute('id');
          c.setAttribute('tabindex', '-1');
          c.style.cssText += `;position:absolute;margin:0;left:${boxes[i].x}px;top:${boxes[i].y}px;width:${boxes[i].w}px;height:${boxes[i].h}px`;
          return c;
        }));
      }
      el.setAttribute('data-lg-held', '');
    };
    const lower = () => {
      el.removeAttribute('data-lg-held');
      if (copied) { copied = false; glass.replaceChildren(); glass.parentElement!.style.filter = ''; }
    };

    const along = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      return axis === 'x' ? (e.clientX - r.left) / scale(r) - el.clientLeft + el.scrollLeft : (e.clientY - r.top) / scale(r) - el.clientTop + el.scrollTop;
    };
    const lift = (at: number) => {
      if (!finger || finger.on || quiet.matches) return;
      window.clearTimeout(finger.timer);
      measure();
      const i = openIndex();
      if (boxes.length < 2) { finger = null; return; }
      if (!placed) rest(true);
      finger.on = true;
      finger.at = at;
      // Captured only once it is a drag, so a tap still reaches its tab as a click.
      try { el.setPointerCapture(finger.id); } catch { /* already let go */ }
      to = boxes[Math.max(0, i)];
      raise();
      to = boxAlong(boxes, at, axis);
      el.setAttribute('data-lg-ready', '');
      wake();
    };
    const onDown = (e: PointerEvent) => {
      if (e.button > 0 || !e.isPrimary || finger) return;
      if (!(e.target as Element).closest?.(items)) return;
      const at = along(e);
      if (to && !quiet.matches) bend(to); // ready by the time the drop lifts
      finger = { id: e.pointerId, x0: e.clientX, y0: e.clientY, at, on: false, timer: window.setTimeout(() => lift(at), HOLD_MS) };
    };
    const onMove = (e: PointerEvent) => {
      if (!finger || finger.id !== e.pointerId) return;
      if (!finger.on) {
        const dx = Math.abs(e.clientX - finger.x0);
        const dy = Math.abs(e.clientY - finger.y0);
        const [go, cross] = axis === 'x' ? [dx, dy] : [dy, dx];
        if (cross > DRAG_SLOP_PX && cross > go) { window.clearTimeout(finger.timer); finger = null; return; } // a scroll
        if (go < DRAG_SLOP_PX) return;
        lift(along(e));
        return;
      }
      finger.at = along(e);
      to = boxAlong(boxes, finger.at, axis);
      wake();
    };
    const onEnd = (e: PointerEvent) => {
      if (!finger || finger.id !== e.pointerId) return;
      const f = finger;
      finger = null;
      window.clearTimeout(f.timer);
      if (!f.on) return;
      // The click a browser sends after a drag lands on whatever was under the finger: not a choice.
      const stop = (c: Event) => { if (c.isTrusted) { c.preventDefault(); c.stopPropagation(); } };
      el.addEventListener('click', stop, { capture: true, once: true });
      window.setTimeout(() => el.removeEventListener('click', stop, { capture: true }), 0);
      const i = e.type === 'pointerup' ? nearest(boxes, f.at, axis) : openIndex();
      if (i >= 0) {
        to = boxes[i];
        wake();
        if (!tabs[i].matches(ON)) {
          tabs[i].click(); // the change of the open tab brings the drop to rest
          window.setTimeout(() => { if (el.isConnected) { measure(); rest(false); } }, 160); // and if the page said no, back
          return;
        }
      }
      rest(false);
    };

    measure();
    rest(true);
    const attrs = new MutationObserver(() => { measure(); rest(false); });
    attrs.observe(el, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['aria-selected', 'aria-pressed', 'aria-current'] });
    const size = new ResizeObserver(() => {
      const old = boxes.map((b) => `${b.x},${b.y},${b.w},${b.h}`).join();
      measure();
      if (boxes.map((b) => `${b.x},${b.y},${b.w},${b.h}`).join() !== old) rest(true);
    });
    size.observe(el);
    if (drag) {
      el.addEventListener('pointerdown', onDown);
      el.addEventListener('pointermove', onMove);
      el.addEventListener('pointerup', onEnd);
      el.addEventListener('pointercancel', onEnd);
    }
    // Fonts arrive after the first measure and change the width of every label.
    void document.fonts?.ready.then(() => { if (bar.current) { measure(); rest(true); } });
    return () => {
      if (raf) cancelAnimationFrame(raf);
      if (finger) window.clearTimeout(finger.timer);
      attrs.disconnect();
      size.disconnect();
      el.removeEventListener('pointerdown', onDown);
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerup', onEnd);
      el.removeEventListener('pointercancel', onEnd);
      el.removeAttribute('data-lg-ready');
      lower();
    };
  }, [axis, drag, items]);

  /** Arrow keys, Home and End, unless the bar has its own. */
  const keys = (e: React.KeyboardEvent<HTMLElement>) => {
    onKeyDown?.(e);
    if (e.defaultPrevented || !bar.current) return;
    const list = [...bar.current.querySelectorAll<HTMLElement>(items)].filter((t) => !t.closest('.lg-tabs__lens'));
    const i = list.indexOf(document.activeElement as HTMLElement);
    if (i < 0) return;
    const [back, on] = axis === 'x' ? ['ArrowLeft', 'ArrowRight'] : ['ArrowUp', 'ArrowDown'];
    const n = e.key === on ? i + 1 : e.key === back ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? list.length - 1 : -1;
    if (n < 0 && e.key !== back) return;
    e.preventDefault();
    const next = list[(n + list.length) % list.length];
    next.focus();
    next.click();
  };

  const Tag = as as 'div';
  return (
    <Tag {...rest} ref={bar as React.RefObject<HTMLDivElement>} className={`lg-tabs ${className}`} data-lg-tabs={tone} data-lg-axis={drag ? axis : undefined} onKeyDown={keys}>
      <span ref={lens} className="lg-tabs__lens" aria-hidden="true"><span className="lg-tabs__glass"><span ref={optic} className="lg-tabs__optic" /></span></span>
      {children}
    </Tag>
  );
});
