'use client';

/**
 * iPhone Duo (9 December 2026): the phone opens as the page scrolls, and the copy beside it names
 * the three postures. Renders, not video: 181 frames of the real fold, one every degree
 * (scripts/landing/devices.py, lib/landing/devices.ts), with the app on both displays and no
 * shadow. Each frame file is cropped to the phone and put back on the stage from DUO_FOLD.crops.
 *
 * The section pins for a few screens of scroll and the fold angle follows it: held closed, opened,
 * held open. The fold on screen eases towards the one the scroll asks for (glide), so a jump of the
 * wheel still turns the phone through every render in between. While it moves, the frame for any
 * angle is a crossfade of the two renders around it ('lighter' adds premultiplied colours, so the
 * blend is exact); once it rests, the nearest render is drawn alone, so a still page never shows a
 * double image.
 * The phone is kept in the middle of the stage and as large as the stage allows at every angle
 * (DUO_FOLD.boxes, stageScale): on a phone screen the closed phone fills the height and the open
 * one the width.
 *
 * Frames are fetched only when the section comes near, both ends first and then finer and finer
 * (lib/landing/duoFold.ts, loadOrder); on a slow link or with Data Saver, every other frame only.
 * The decoded frames kept are bounded by their size (decodeBudget). One passive scroll listener,
 * one draw per animation frame.
 *
 * Without JavaScript, and with reduced motion, nothing is pinned: the section shows the half-open
 * render and the three postures as a list.
 */
import React from 'react';
import s from './site.module.css';
import { DUO_FOLD, duoFrameUrl, duoStillUrl } from '@/lib/landing/devices';
import { boxAt, decodeBudget, fetchEveryFrame, foldAngle, framesAround, glide, loadOrder, postureOf, stageScale, type PostureId } from '@/lib/landing/duoFold';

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
      // The large frames when the stage needs them (a wide screen, or a tall phone screen).
      if (!started) size = w > 1000 || h > 900 ? 'l' : 's';
    };

    const decode = (i: number) => {
      const b = blobs[i];
      if (i < 0 || i >= N || !b || bitmaps.has(i) || pending.has(i)) return;
      pending.add(i);
      createImageBitmap(b).then((bmp) => {
        pending.delete(i);
        if (!alive) { bmp.close(); return; }
        bitmaps.set(i, bmp);
        // Keep the decoded frames nearest to the current angle.
        const { w, h } = DUO_FOLD.sizes[size];
        while (bitmaps.size > decodeBudget(w, h)) {
          const f = angle / DUO_FOLD.step;
          let far = -1;
          for (const k of bitmaps.keys()) if (far < 0 || Math.abs(k - f) > Math.abs(far - f)) far = k;
          bitmaps.get(far)?.close();
          bitmaps.delete(far);
        }
        drawn = -1;
        schedule();
      }, () => pending.delete(i));
    };

    const draw = () => {
      const f = angle / DUO_FOLD.step;
      const near = framesAround(f, N, (i) => !!blobs[i], moving);
      const ahead = target >= angle ? 1 : -1;
      for (const i of [near.lo, near.hi, near.lo - ahead, near.hi + ahead, near.hi + 2 * ahead, near.hi + 3 * ahead, near.hi + 5 * ahead]) decode(i);
      if (Math.abs(drawn - f) < 0.002 && drawnMoving === moving) return;
      let ia = near.lo;
      let a = bitmaps.get(ia);
      let b = near.hi !== near.lo ? bitmaps.get(near.hi) : undefined;
      let mix = near.mix;
      let at = near.lo + (near.hi - near.lo) * mix;
      if (!a || (near.hi !== near.lo && !b)) {
        // Not decoded yet: the nearest decoded frame, alone, until the right ones are ready.
        let best = -1;
        for (const k of bitmaps.keys()) if (best < 0 || Math.abs(k - f) < Math.abs(best - f)) best = k;
        if (best < 0) return;
        ia = best;
        a = bitmaps.get(best);
        b = undefined;
        mix = 0;
        at = best;
      }
      if (!a) return;
      const W = cv.width;
      const H = cv.height;
      const { w: fw, h: fh } = DUO_FOLD.sizes[size];
      const crops = DUO_FOLD.crops[size];
      const k = stageScale(at, DUO_FOLD.boxes, W, H, fw, fh);
      // The phone's middle (interpolated between renders) on the middle of the stage.
      const b0 = boxAt(at, DUO_FOLD.boxes);
      const dx = W / 2 - ((b0[0] + b0[2]) / 2) * fw * k;
      const dy = H / 2 - ((b0[1] + b0[3]) / 2) * fh * k;
      // Each file holds only the phone: put it back where its crop sits on the stage.
      const put = (bmp: ImageBitmap, i: number) => {
        const [x, y, w, h] = crops[i];
        ctx.drawImage(bmp, dx + x * k, dy + y * k, w * k, h * k);
      };
      ctx.clearRect(0, 0, W, H);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = b ? 1 - mix : 1;
      put(a, ia);
      if (b && mix > 0.001) {
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = mix;
        put(b, near.hi);
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      drawn = b || near.hi === near.lo ? f : -1;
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
      if (readout.current) readout.current.textContent = `${Math.round(angle)}°`;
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
      const conn = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
      for (const i of loadOrder(N, fetchEveryFrame(conn))) {
        if (!alive) return;
        try {
          const res = await fetch(duoFrameUrl(size, DUO_FOLD.first + i * DUO_FOLD.step), { credentials: 'omit' });
          if (!res.ok) continue;
          blobs[i] = await res.blob();
          if (Math.abs(i - angle / DUO_FOLD.step) < 4 || bitmaps.size === 0) schedule();
        } catch {
          /* a missing frame is bridged by its neighbours */
        }
      }
    };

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
      cancelAnimationFrame(first);
      if (raf) cancelAnimationFrame(raf);
      window.clearTimeout(rest);
      ro.disconnect();
      io.disconnect();
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onResize);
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
          <video className={s.duoVideo} controls playsInline preload="none" poster={FILM.poster} width={FILM.w} height={FILM.h} aria-label={copy.filmLabel}>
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
