'use client';

/**
 * iPhone Duo (9 December 2026): the phone opens as the page scrolls, and the copy beside it names
 * the three postures. Renders, not video: 181 frames of the real fold, one every degree
 * (scripts/landing/devices.py, lib/landing/devices.ts), with the app on both displays and no
 * shadow. Each frame file is cropped to the phone and put back on the stage from DUO_FOLD.crops.
 *
 * The section pins for a few screens of scroll and the fold angle follows it: held closed, opened,
 * held open. The fold on screen eases towards the one the scroll asks for (glide), so a jump of the
 * wheel still turns the phone through every render in between. Each frame on screen is one render,
 * the nearest to the angle, never a blend of two: a blend of renders a few degrees apart showed two
 * phones while the frames were still arriving (9 December 2026). The canvas is drawn only when the
 * render changes, with the cheaper smoothing while the page moves and the best once it rests.
 * The phone is kept in the middle of the stage and as large as the stage allows at every angle
 * (DUO_FOLD.boxes, stageScale): on a phone screen the closed phone fills the height and the open
 * one the width.
 *
 * Frames are fetched only when the section comes near, seven of them until the reader first moves
 * (EAGER_FRAMES), six at a time (three on a slow link), both
 * ends first and then finer and finer (lib/landing/duoFold.ts, loadOrder, fetchLanes); on a slow
 * link or with Data Saver, every other frame only. Each is decoded at the size the stage shows it
 * (decodeScale), off the main thread (frameDecoder), so a phone holds stage-sized frames, not 1600 px ones. The decoded frames kept are
 * bounded by their size (decodeBudget), at half the memory on iOS and small devices (memoryCap).
 * One passive scroll listener, at most one draw per animation frame.
 *
 * Without JavaScript, and with reduced motion, nothing is pinned: the section shows the half-open
 * render and the three postures as a list.
 */
import React from 'react';
import s from './site.module.css';
import { DUO_FOLD, duoFrameUrl, duoStillUrl } from '@/lib/landing/devices';
import { frameDecoder } from '@/lib/landing/frameDecoder';
import { boxAt, EAGER_FRAMES, decodeBudget, decodeScale, fetchEveryFrame, fetchLanes, foldAngle, glide, loadOrder, memoryCap, nearestFrame, postureOf, stageScale, type PostureId } from '@/lib/landing/duoFold';

interface Copy {
  eyebrow: string;
  title: string;
  body: string;
  postures: readonly { id: string; label: string; title: string; body: string }[];
  angle: string;
  still: string;
  note: string;
  credit: string;
  film: string;
  filmLabel: string;
}

/** The film of the section (made from the same renders), fetched only when the reader presses play. */
const FILM = { src: '/landing/duo/film.mp4', poster: '/landing/duo/film-poster.webp', w: 1920, h: 1080 };

const N = DUO_FOLD.count;

export function DuoFold({ copy }: { copy: Copy }) {
  const root = React.useRef<HTMLElement>(null);
  const track = React.useRef<HTMLDivElement>(null);
  const stage = React.useRef<HTMLDivElement>(null);
  const canvas = React.useRef<HTMLCanvasElement>(null);
  const readout = React.useRef<HTMLSpanElement>(null);
  // The film's poster is not lazy by itself: a browser fetches it with the page. It is set once the
  // film is within two screens.
  const film = React.useRef<HTMLVideoElement>(null);
  const [poster, setPoster] = React.useState<string>();
  React.useEffect(() => {
    if (!film.current) return;
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) { io.disconnect(); setPoster(FILM.poster); }
    }, { rootMargin: '200% 0px 200% 0px' });
    io.observe(film.current);
    return () => io.disconnect();
  }, []);
  const [posture, setPosture] = React.useState<PostureId>(postureOf(DUO_FOLD.still));
  const [ready, setReady] = React.useState(false);

  React.useEffect(() => {
    const sec = root.current;
    const tr = track.current;
    const st = stage.current;
    const cv = canvas.current;
    const ctx = cv?.getContext('2d');
    if (!sec || !tr || !st || !cv || !ctx) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    if (typeof createImageBitmap !== 'function') return;

    let alive = true;
    let size: 'l' | 's' = 's';
    const blobs: (Blob | undefined)[] = new Array(N);
    const bitmaps = new Map<number, ImageBitmap>();
    const pending = new Set<number>();
    let target = 0;
    let angle = 0;
    let last = 0;
    let primed = false;
    let drawn = -1;
    let drawnMoving = false;
    let moving = false;
    // Decoded pixels per frame pixel (decodeScale), and the pixel memory allowed (memoryCap).
    let res = 1;
    const cap = memoryCap(navigator as Navigator & { deviceMemory?: number });
    let rest = 0;
    let raf = 0;
    let started = false;
    let shown = false;

    const fit = () => {
      const r = st.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(1, Math.round(r.width * dpr));
      const h = Math.max(1, Math.round(r.height * dpr));
      if (cv.width !== w || cv.height !== h) {
        cv.width = w;
        cv.height = h;
        drawn = -1;
      }
      // The large frames (twice the download) only when the small ones would be enlarged by more than an eighth:
      // every phone gets the small ones, tablets and computers with a dense screen the large ones.
      const { l, s: sm } = DUO_FOLD.sizes;
      if (!started) size = decodeScale(DUO_FOLD.boxes, w, h, l.w, l.h) * l.w > sm.w * 1.25 ? 'l' : 's';
      const fs = DUO_FOLD.sizes[size];
      res = decodeScale(DUO_FOLD.boxes, w, h, fs.w, fs.h);
    };

    const decoder = frameDecoder();
    let skipped = false;
    const decode = (i: number, now = false) => {
      const b = blobs[i];
      if (i < 0 || i >= N || !b || bitmaps.has(i) || pending.has(i)) return;
      // The frame asked for goes in at once; the ones ahead of it wait for a free place, so a flick never leaves a queue of
      // frames nobody will see in front of the one on screen.
      if (pending.size >= (now ? 4 : 2)) { skipped = true; return; }
      pending.add(i);
      // Decoded at the size the stage shows it.
      const [, , cw, ch] = DUO_FOLD.crops[size][i];
      const opts: ImageBitmapOptions | undefined = res < 0.98
        ? { resizeWidth: Math.max(1, Math.round(cw * res)), resizeHeight: Math.max(1, Math.round(ch * res)), resizeQuality: 'high' }
        : undefined;
      decoder.decode(b, opts).then((bmp) => {
        pending.delete(i);
        if (!alive) { bmp.close(); return; }
        bitmaps.set(i, bmp);
        // Keep the decoded frames nearest to the current angle, counted at the size they decoded to.
        const { width: w, height: h } = bmp;
        while (bitmaps.size > decodeBudget(w, h, cap)) {
          const f = angle / DUO_FOLD.step;
          let far = -1;
          for (const k of bitmaps.keys()) if (far < 0 || Math.abs(k - f) > Math.abs(far - f)) far = k;
          bitmaps.get(far)?.close();
          bitmaps.delete(far);
        }
        // Redraw only if this frame is nearer the angle than the one on screen.
        const f = angle / DUO_FOLD.step;
        if (drawn < 0 || Math.abs(i - f) < Math.abs(drawn - f)) {
          drawn = -1;
          schedule();
        } else if (skipped) schedule();
        skipped = false;
      }, () => pending.delete(i));
    };

    const draw = () => {
      const f = angle / DUO_FOLD.step;
      const ahead = target >= angle ? 1 : -1;
      // The nearest fetched frame, and the ones the fold is turning towards, decoded ahead.
      const want = nearestFrame(f, N, (i) => !!blobs[i], ahead);
      if (want < 0) return;
      for (const i of [want, want + ahead, want - ahead, want + 2 * ahead, want + 3 * ahead, want + 5 * ahead]) decode(i, i === want);
      // On screen: that frame once decoded; until then the nearest decoded one, alone.
      const idx = bitmaps.has(want) ? want : nearestFrame(f, N, (i) => bitmaps.has(i), ahead);
      const a = idx >= 0 ? bitmaps.get(idx) : undefined;
      if (!a) return;
      if (idx === drawn && drawnMoving === moving) return;
      const W = cv.width;
      const H = cv.height;
      const { w: fw, h: fh } = DUO_FOLD.sizes[size];
      const crops = DUO_FOLD.crops[size];
      const k = stageScale(idx, DUO_FOLD.boxes, W, H, fw, fh);
      // The phone's middle in that render on the middle of the stage.
      const b0 = boxAt(idx, DUO_FOLD.boxes);
      const dx = W / 2 - ((b0[0] + b0[2]) / 2) * fw * k;
      const dy = H / 2 - ((b0[1] + b0[3]) / 2) * fh * k;
      // Each file holds only the phone: put it back where its crop sits on the stage.
      const [x, y, w, h] = crops[idx];
      ctx.clearRect(0, 0, W, H);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = moving ? 'medium' : 'high';
      ctx.drawImage(a, dx + x * k, dy + y * k, w * k, h * k);
      drawn = idx;
      drawnMoving = moving;
      if (!shown) {
        shown = true;
        sec.dataset.drawn = 'true';
      }
    };

    const read = () => {
      // Progress through the pinned run: 0 when it reaches the top of the screen, 1 when it ends.
      const r = tr.getBoundingClientRect();
      const run = Math.max(1, r.height - window.innerHeight);
      target = foldAngle(Math.min(1, Math.max(0, -r.top / run)));
    };

    const tick = (now: number) => {
      raf = 0;
      if (!alive) return;
      read();
      // The first frame shows the fold at once; after that it glides (dt is 0 after a pause).
      const dt = last ? (now - last) / 1000 : 0;
      last = now;
      angle = primed ? glide(angle, target, dt) : target;
      primed = true;
      const gliding = angle !== target;
      const reads = `${Math.round(angle)}°`;
      if (readout.current && readout.current.textContent !== reads) readout.current.textContent = reads;
      const next = postureOf(angle);
      setPosture((cur) => (cur === next ? cur : next));
      const was = moving;
      moving = moving || gliding;
      draw();
      moving = was;
      if (gliding) schedule();
      else last = 0;
    };
    const schedule = () => { if (!raf) raf = requestAnimationFrame(tick); };
    const onScroll = () => {
      moving = true;
      window.clearTimeout(rest);
      rest = window.setTimeout(() => { moving = false; schedule(); }, 140);
      schedule();
    };
    const onResize = () => { fit(); schedule(); };

    const fetchAll = async () => {
      if (started) return;
      started = true;
      // The page first: on a phone the section is close enough to start at once, and its frames were
      // competing with the picture at the top of the page.
      await settled;
      if (!alive) return;
      const conn = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
      const all = fetchEveryFrame(conn);
      const order = loadOrder(N, all);
      let next = 0;
      // A few lanes take the frames in order, so the coarse ones still arrive first.
      const lane = async () => {
        while (alive && next < order.length) {
          if (next >= EAGER_FRAMES) await moved;
          if (!alive || next >= order.length) return;
          const i = order[next++];
          try {
            const r = await fetch(duoFrameUrl(size, DUO_FOLD.first + i * DUO_FOLD.step), { credentials: 'omit', priority: 'low' });
            if (!r.ok) continue;
            blobs[i] = await r.blob();
            const f = angle / DUO_FOLD.step;
            if (drawn < 0 || Math.abs(i - f) < Math.abs(drawn - f)) schedule();
          } catch {
            /* a missing frame is bridged by its neighbours */
          }
        }
      };
      await Promise.all(Array.from({ length: fetchLanes(all) }, lane));
    };

    // The first sign of the reader moving (or a page restored already scrolled).
    let onMove = () => {};
    const MOVES = ['scroll', 'wheel', 'touchmove', 'keydown', 'pointerdown'] as const;
    const moved = new Promise<void>((go) => {
      onMove = () => { for (const m of MOVES) window.removeEventListener(m, onMove); go(); };
      if (window.scrollY > 0) onMove();
      else for (const m of MOVES) window.addEventListener(m, onMove, { passive: true });
    });

    // The page has loaded and the browser has nothing more urgent (Safari has no idle callback).
    const settled = new Promise<void>((go) => {
      const idle = () => { if (window.requestIdleCallback) window.requestIdleCallback(() => go(), { timeout: 1500 }); else window.setTimeout(go, 200); };
      if (document.readyState === 'complete') idle();
      else window.addEventListener('load', idle, { once: true });
    });

    // Pinned layout first (data-ready), then measure.
    setReady(true);
    const first = requestAnimationFrame(() => { fit(); read(); });
    const ro = new ResizeObserver(onResize);
    ro.observe(st);
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        io.disconnect();
        fit();
        void fetchAll();
      }
    }, { rootMargin: '150% 0px 150% 0px' });
    io.observe(sec);
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onResize);

    return () => {
      alive = false;
      onMove();
      cancelAnimationFrame(first);
      if (raf) cancelAnimationFrame(raf);
      window.clearTimeout(rest);
      ro.disconnect();
      io.disconnect();
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onResize);
      decoder.close();
      for (const b of bitmaps.values()) b.close();
      bitmaps.clear();
      delete sec.dataset.drawn;
    };
  }, []);

  const { l, s: sm } = DUO_FOLD.sizes;
  return (
    <section id="iphone-duo" ref={root} className={s.duo} aria-labelledby="iphone-duo-title" data-ready={ready ? 'true' : undefined}>
      <div className={s.duoTrack} ref={track}>
        <div className={s.duoSticky}>
          <div className={`${s.wrap} ${s.duoGrid}`}>
            <div className={s.duoText}>
              <p className={s.eyebrow}>{copy.eyebrow}</p>
              <h2 className={s.h2} id="iphone-duo-title">{copy.title}</h2>
              <p className={s.body}>{copy.body}</p>
              <ol className={s.duoPostures}>
                {copy.postures.map((p) => (
                  <li key={p.id} data-on={ready && posture === p.id ? '' : undefined}>
                    <span className={s.duoLabel}>{p.label}</span>
                    <b>{p.title}</b>
                    <span>{p.body}</span>
                  </li>
                ))}
              </ol>
              <p className={s.duoAngle} aria-hidden="true">
                {copy.angle} <span ref={readout}>{DUO_FOLD.still}°</span>
              </p>
            </div>
            <div className={s.duoStage} ref={stage} style={{ '--duo-ar': `${l.w} / ${l.h}` } as React.CSSProperties}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                className={s.duoStill}
                src={duoStillUrl('s')}
                srcSet={`${duoStillUrl('s')} ${sm.w}w, ${duoStillUrl('l')} ${l.w}w`}
                sizes="(min-width: 900px) 58vw, 100vw"
                width={l.w}
                height={l.h}
                alt={copy.still}
                loading="lazy"
                decoding="async"
              />
              <canvas className={s.duoCanvas} ref={canvas} aria-hidden="true" />
            </div>
          </div>
        </div>
      </div>
      <div className={`${s.wrap} ${s.duoAfter}`}>
        <figure className={s.duoFilm}>
          <video ref={film} className={s.duoVideo} controls playsInline preload="none" poster={poster} width={FILM.w} height={FILM.h} aria-label={copy.filmLabel}>
            <source src={FILM.src} type="video/mp4" />
          </video>
          <figcaption className={s.duoNote}>{copy.film}</figcaption>
        </figure>
        <p className={s.duoNote}>{copy.note}</p>
        <p className={s.duoCredit}>{copy.credit}</p>
      </div>
    </section>
  );
}
