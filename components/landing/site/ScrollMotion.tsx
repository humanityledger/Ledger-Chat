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
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) if (e.isIntersecting) { (e.target as HTMLElement).dataset.in = 'true'; io.unobserve(e.target); }
    }, { rootMargin: '0px 0px -12% 0px', threshold: 0.08 });
    site.querySelectorAll<HTMLElement>('[data-reveal]').forEach((el) => io.observe(el));

    const par = Array.from(site.querySelectorAll<HTMLElement>('[data-parallax]'));
    const zoom = Array.from(site.querySelectorAll<HTMLElement>('[data-zoom]'));
    let raf = 0;
    const read = () => {
      raf = 0;
      const vh = window.innerHeight || 800;
      // 0 at the top of the page, 1 after 85 % of a screen of scroll, eased at both ends.
      const z = Math.min(1, Math.max(0, window.scrollY / (vh * 0.85)));
      const e = z * z * (3 - 2 * z);
      for (const el of zoom) el.style.setProperty('--z', (1 + 0.12 * e).toFixed(4));
      for (const el of par) {
        const r = el.getBoundingClientRect();
        if (r.bottom < -200 || r.top > vh + 200) continue;
        const d = (r.top + r.height / 2 - vh / 2) / vh; // -1 … 1 around the middle of the screen
        el.style.setProperty('--py', (d * -36).toFixed(1));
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
