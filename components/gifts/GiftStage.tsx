'use client';
/**
 * A gift you can turn with your finger (docs/gifts/README.md). It draws only while it is on the screen; if the
 * browser has no WebGL it shows the still picture instead. The 3D code loads the first time a gift is opened.
 */
import React, { useEffect, useRef, useState } from 'react';
import { Sound } from '@/components/play/sound';
import type { Stage, Scene3D } from './three/stage';

export interface GiftStageProps { what: Scene3D; wrapped?: boolean; onOpen?: () => void; still?: string; label: string; className?: string; sound?: boolean; /** Room under it for its name. */ lift?: number }

export function GiftStage({ what, wrapped = false, onOpen, still, label, className, sound = true, lift = 0 }: GiftStageProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'still'>('loading');
  const opened = useRef(onOpen); opened.current = onOpen;
  const key = [what.kind, what.finish, what.center, what.edge, what.mark, what.symbol, wrapped].join('|');

  useEffect(() => {
    const el = canvas.current!; let dead = false, end = (): void => {};
    void import('./three/stage').then(({ Stage: Make, createRenderer }) => {
      if (dead) return;
      let renderer: ReturnType<typeof createRenderer>, stage: Stage;
      try { renderer = createRenderer(el); stage = new Make(renderer, what, { wrapped, lift }); } catch { setState('still'); return; }
      const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches, snd = new Sound(); snd.on = sound;
      const size = (): void => { const b = el.getBoundingClientRect(); if (b.width) stage.size(b.width, b.height, Math.min(2, window.devicePixelRatio || 1)); };
      const watch = new ResizeObserver(size); watch.observe(el); size();
      let on = true, id = 0, then = 0, x0 = 0, y0 = 0; const see = new IntersectionObserver(([e]) => { on = e.isIntersecting; if (on && !id) id = requestAnimationFrame(frame); }); see.observe(el);
      const frame = (now: number): void => { id = on && !document.hidden ? requestAnimationFrame(frame) : 0; const dt = Math.min(0.05, (now - then) / 1000 || 0); then = now; stage.tick(calm && !stage.wrapped ? dt * 0.25 : dt); stage.render(); };
      const wake = (): void => { if (!document.hidden && on && !id) id = requestAnimationFrame(frame); };
      const down = (e: PointerEvent): void => { snd.unlock(); x0 = e.clientX; y0 = e.clientY; stage.down(x0, y0); try { el.setPointerCapture(e.pointerId); } catch { /* already gone */ } };
      const move = (e: PointerEvent): void => stage.move(e.clientX, e.clientY);
      const touch = (): void => { const was = stage.wrapped; stage.touch(); if (was) { snd.used('shake'); setTimeout(() => snd.win(), 340); try { navigator.vibrate?.([12, 60, 26]); } catch { /* not here */ } opened.current?.(); } else snd.power(); };
      const up = (e: PointerEvent): void => { snd.unlock(); stage.up(); if (Math.hypot(e.clientX - x0, e.clientY - y0) < 8) touch(); };
      const keys = (e: KeyboardEvent): void => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); snd.unlock(); touch(); } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); stage.yaw += e.key === 'ArrowLeft' ? -0.3 : 0.3; } };
      const cancel = (): void => stage.up();
      el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', cancel); el.addEventListener('keydown', keys); document.addEventListener('visibilitychange', wake);
      const lost = (e: Event): void => { e.preventDefault(); setState('still'); }; el.addEventListener('webglcontextlost', lost);
      id = requestAnimationFrame(frame); setState('ready');
      end = () => {
        cancelAnimationFrame(id); watch.disconnect(); see.disconnect(); document.removeEventListener('visibilitychange', wake); el.removeEventListener('webglcontextlost', lost);
        el.removeEventListener('pointerdown', down); el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', cancel); el.removeEventListener('keydown', keys);
        snd.sleep(); stage.dispose(); renderer.dispose();
      };
    }, () => setState('still'));
    return () => { dead = true; end(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the scene is made again only when what it shows changes
  }, [key, sound]);

  return (
    <div className={className} style={{ position: 'relative', overflow: 'hidden', background: `radial-gradient(circle at 50% 50%, ${what.center}, ${what.edge})` }}>
      {still && state !== 'ready' && <img src={still} alt="" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain' }} />}
      <canvas key={key} ref={canvas} role="img" tabIndex={0} aria-label={label} data-state={state} data-testid="gift-stage"
        style={{ display: state === 'still' ? 'none' : 'block', width: '100%', height: '100%', touchAction: 'pan-y', cursor: 'grab', opacity: state === 'ready' ? 1 : 0, transition: 'opacity .35s', outlineOffset: -4 }} />
    </div>
  );
}
