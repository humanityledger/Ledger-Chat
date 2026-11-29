'use client';
/**
 * The field behind the landing (29 Nov 2026): the identity card's material at the scale of the page.
 * Guilloché hairlines turn with the scroll, a cool holographic foil and two soft lights follow the
 * pointer with a little lag. One animation frame loop eases the values and writes four CSS variables;
 * every layer moves by transform only, so it runs at the display's refresh rate (60 to 240 Hz) and
 * stops when nothing changes. Phones without a pointer get a slow drift from the scroll alone.
 * With prefers-reduced-motion nothing moves.
 */
import React, { useEffect, useRef } from 'react';
import m from './immersive.module.css';

const RINGS = (() => {
  const out: string[] = [];
  for (let ring = 0; ring < 18; ring++) {
    const R = 240 + ring * 34, amp = 5 + (ring % 4) * 2, k = 9 + (ring % 5) * 2;
    const pts: string[] = [];
    for (let i = 0; i <= 360; i += 2) {
      const a = (i * Math.PI) / 180, r = R + amp * Math.sin(k * a + ring * 0.7);
      pts.push(`${(850 + r * Math.cos(a)).toFixed(1)} ${(850 + r * Math.sin(a)).toFixed(1)}`);
    }
    out.push(`M${pts.join('L')}Z`);
  }
  return out;
})();

export function AmbientField() {
  const ref = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const target = { x: 0.5, y: 0.4, s: 0 };
    const cur = { x: 0.5, y: 0.4, s: 0 };
    let raf = 0;
    let lastT = performance.now();
    const loop = (t: number) => {
      // Frame-rate independent easing: the same feel at 60, 120 or 240 Hz.
      const dt = Math.min(64, t - lastT); lastT = t;
      const k = 1 - Math.pow(0.0018, dt / 1000);
      cur.x += (target.x - cur.x) * k; cur.y += (target.y - cur.y) * k; cur.s += (target.s - cur.s) * Math.min(1, k * 1.6);
      el.style.setProperty('--mx', cur.x.toFixed(4));
      el.style.setProperty('--my', cur.y.toFixed(4));
      el.style.setProperty('--sy', cur.s.toFixed(4));
      const still = Math.abs(target.x - cur.x) + Math.abs(target.y - cur.y) + Math.abs(target.s - cur.s) < 0.0004;
      raf = still ? 0 : requestAnimationFrame(loop);
    };
    const kick = () => { if (!raf) { lastT = performance.now(); raf = requestAnimationFrame(loop); } };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      target.x = e.clientX / (window.innerWidth || 1);
      target.y = e.clientY / (window.innerHeight || 1);
      kick();
    };
    const onScroll = () => {
      const h = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      target.s = Math.min(1, Math.max(0, window.scrollY / h));
      kick();
    };
    onScroll();
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => { window.removeEventListener('pointermove', onMove); window.removeEventListener('scroll', onScroll); if (raf) cancelAnimationFrame(raf); };
  }, []);
  return (
    <div ref={ref} className={m.ambient} aria-hidden="true">
      <i className={m.ambLav} />
      <i className={m.ambGold} />
      <i className={m.ambFoil} />
      <svg className={m.ambGuil} viewBox="0 0 1700 1700">{RINGS.map((d, i) => <path key={i} d={d} />)}</svg>
    </div>
  );
}
