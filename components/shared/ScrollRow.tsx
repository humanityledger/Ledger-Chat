'use client';
/**
 * ScrollRow: a sideways row that never hides what it holds.
 *
 * A row of chips, avatars or tools that is wider than its box used to end in a hard cut with no
 * scrollbar, so the last item read as missing (4 Dec 2026). Here, when there is more on a side:
 *   - that edge fades out instead of cutting, so the eye reads "there is more";
 *   - a round arrow button sits on that edge, so a mouse can reach it without a trackpad;
 *   - a vertical mouse wheel scrolls the row sideways;
 *   - the selected item ([aria-selected=true] or [data-active=true]) is kept in view.
 * Touch keeps native panning. When everything fits, it is a plain flex row: no fade, no arrows.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useT } from '@/lib/i18n/client';

/** Which edges have more content past them. 1px of slack absorbs sub-pixel layout. */
export function overflowEdges(scrollLeft: number, clientWidth: number, scrollWidth: number): { start: boolean; end: boolean } {
  const max = Math.max(0, scrollWidth - clientWidth);
  if (max <= 1) return { start: false, end: false };
  const x = Math.abs(scrollLeft); // RTL scrollLeft runs negative
  return { start: x > 1, end: x < max - 1 };
}

/** The mask that fades the edges with more content. Empty string when nothing is hidden. */
export function edgeMask(start: boolean, end: boolean, fade = 28): string {
  if (!start && !end) return '';
  const a = start ? `transparent 0, #141900 ${fade}px` : '#141900 0';
  const b = end ? `#141900 calc(100% - ${fade}px), transparent 100%` : '#141900 100%';
  return `linear-gradient(to right, ${a}, ${b})`;
}

type Props = {
  children: React.ReactNode;
  className?: string;
  /** Classes for the scrolling flex row itself (gap, padding). */
  rowClassName?: string;
  role?: string;
  ariaLabel?: string;
  /** Hide the arrow buttons (the fade and wheel still work). */
  noArrows?: boolean;
  /** Background the arrows sit on, to match the surface. */
  arrowClassName?: string;
  dataNoSwipe?: boolean;
  testId?: string;
};

export function ScrollRow({ children, className = '', rowClassName = '', role, ariaLabel, noArrows, arrowClassName = '', dataNoSwipe, testId }: Props) {
  const t = useT();
  const ref = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ start: false, end: false });

  const measure = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const next = overflowEdges(el.scrollLeft, el.clientWidth, el.scrollWidth);
    setEdges((p) => (p.start === next.start && p.end === next.end ? p : next));
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    measure();
    let raf = 0;
    const onScroll = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(measure); };
    el.addEventListener('scroll', onScroll, { passive: true });
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(onScroll) : null;
    ro?.observe(el);
    for (const c of Array.from(el.children)) ro?.observe(c);
    // A vertical wheel moves the row sideways, but only while the row can still move that way,
    // so the page keeps scrolling once the row is at its end.
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return;
      const max = el.scrollWidth - el.clientWidth;
      if (max <= 1) return;
      const x = el.scrollLeft;
      if ((e.deltaY < 0 && x <= 0) || (e.deltaY > 0 && x >= max - 1)) return;
      e.preventDefault();
      el.scrollLeft = x + e.deltaY;
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => { cancelAnimationFrame(raf); el.removeEventListener('scroll', onScroll); el.removeEventListener('wheel', onWheel); ro?.disconnect(); };
  }, [measure, children]);

  // Keep the selected item fully in view when it changes.
  useEffect(() => {
    const el = ref.current;
    const on = el?.querySelector<HTMLElement>('[aria-selected="true"],[data-active="true"]');
    if (!el || !on) return;
    const l = on.offsetLeft - el.offsetLeft, r = l + on.offsetWidth;
    if (l < el.scrollLeft + 8) el.scrollTo({ left: Math.max(0, l - 32), behavior: 'smooth' });
    else if (r > el.scrollLeft + el.clientWidth - 8) el.scrollTo({ left: r - el.clientWidth + 32, behavior: 'smooth' });
  });

  const page = (dir: 1 | -1) => {
    const el = ref.current;
    if (el) el.scrollBy({ left: dir * Math.max(120, el.clientWidth * 0.7), behavior: 'smooth' });
  };

  const mask = edgeMask(edges.start, edges.end);
  const arrow = `absolute top-1/2 -translate-y-1/2 z-[1] w-8 h-8 grid place-items-center rounded-full bg-white text-[#4b4f3b] shadow-[0_1px_4px_rgba(16,24,40,0.18)] border border-black/[0.06] hover:bg-[#f2ede4] ${arrowClassName}`;

  return (
    <div className={`relative min-w-0 ${className}`} data-testid={testId} data-overflow-start={edges.start || undefined} data-overflow-end={edges.end || undefined}>
      <div
        ref={ref}
        role={role}
        aria-label={ariaLabel}
        data-no-swipe={dataNoSwipe || undefined}
        className={`flex overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${rowClassName}`}
        style={mask ? { WebkitMaskImage: mask, maskImage: mask } : undefined}
      >
        {children}
      </div>
      {!noArrows && edges.start && (
        <button type="button" tabIndex={-1} aria-label={t('Scroll left')} onClick={() => page(-1)} className={`${arrow} left-1 [@media(pointer:coarse)]:hidden`}>
          <ChevronLeft size={16} />
        </button>
      )}
      {!noArrows && edges.end && (
        <button type="button" tabIndex={-1} aria-label={t('Scroll right')} onClick={() => page(1)} className={`${arrow} right-1 [@media(pointer:coarse)]:hidden`}>
          <ChevronRight size={16} />
        </button>
      )}
    </div>
  );
}
