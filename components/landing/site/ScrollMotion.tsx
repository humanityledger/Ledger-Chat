'use client';
/**
 * Scroll motion for the landing (29 Nov 2026). Server-rendered sections carry data-reveal; once a
 * section enters the screen it gets data-in and eases into place (site.module.css). Photos carry
 * data-parallax and drift a little against the scroll; on wide screens the hero phone (data-zoom)
 * grows by up to 12 % over the first screen of scroll, from its bottom edge so it never covers the
 * switch below it, drawn from its large render so it stays sharp. The hidden starting state applies only after
 * this island sets data-motion on the page, so without JavaScript everything is simply there.
 * One observer, one scroll read per animation frame, transform and opacity only.
 */
import { useEffect } from 'react';

export function ScrollMotion() {
  useEffect(() => {
    const site = document.querySelector<HTMLElement>('[data-site="public"]');
    if (!site || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    site.dataset.motion = 'on';
    // Scrolled into, a section crosses the line when 8 % of it is above the bottom 12 % of the
    // screen, and eases in. Reached by a jump (a fast flick, a link to #section, scrolling back up
    // past sections a jump skipped) it is already well inside the screen when the observer reports
    // it, and fading it from nothing would leave the screen white for most of a second (CI,
    // Landing in WebKit, 16/12/2026): those appear at once, without the transition.
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        const el = e.target as HTMLElement;
        const r = e.boundingClientRect;
        const vh = window.innerHeight || 800;
        const line = (e.rootBounds?.bottom ?? vh * 0.88) - 0.08 * r.height;
        if (r.top < line - 0.25 * vh) el.dataset.instant = 'true';
        el.dataset.in = 'true';
        io.unobserve(el);
      }
    }, { rootMargin: '0px 0px -12% 0px', threshold: 0.08 });
    site.querySelectorAll<HTMLElement>('[data-reveal]').forEach((el) => io.observe(el));

    const par = Array.from(site.querySelectorAll<HTMLElement>('[data-parallax]'));
    const zoom = Array.from(site.querySelectorAll<HTMLElement>('[data-zoom]'));
    let raf = 0;
    // The hero phone grows on wide screens only (the same width as in site.module.css).
    const wide = window.matchMedia('(min-width: 981px)');
    let zoomed = '';
    const drift = new WeakMap<HTMLElement, string>();
    const read = () => {
      raf = 0;
      const vh = window.innerHeight || 800;
      // Every place is read before anything is written: a write between two reads makes the browser
      // work out the styles of the page again for each photo, on every frame of the scroll.
      const moves: [HTMLElement, string][] = [];
      for (const el of par) {
        const r = el.getBoundingClientRect();
        if (r.bottom < -200 || r.top > vh + 200) continue;
        const d = (r.top + r.height / 2 - vh / 2) / vh; // -1 … 1 around the middle of the screen
        moves.push([el, (d * -36).toFixed(1)]);
      }
      if (wide.matches) {
        // 0 at the top of the page, 1 after 85 % of a screen of scroll, eased at both ends.
        const z = Math.min(1, Math.max(0, window.scrollY / (vh * 0.85)));
        const e = z * z * (3 - 2 * z);
        if (zoomed !== e.toFixed(4)) {
          zoomed = e.toFixed(4);
          for (const el of zoom) el.style.setProperty('--z', (1 + 0.12 * e).toFixed(4));
        }
      }
      for (const [el, py] of moves) {
        if (drift.get(el) === py) continue;
        drift.set(el, py);
        el.style.setProperty('--py', py);
      }
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(read); };
    read();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => { io.disconnect(); window.removeEventListener('scroll', onScroll); window.removeEventListener('resize', onScroll); if (raf) cancelAnimationFrame(raf); delete site.dataset.motion; };
  }, []);
  return null;
}
