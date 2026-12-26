'use client';
/**
 * G8 HumanGate on /connect. The board is the Ledger Chat avatar mosaic itself:
 * 10 × 10 squares (components/chat/WalletGlyph.tsx), its pattern and ink drawn
 * from this challenge's seed, so every check looks like a new avatar. A light
 * glides over the squares along the server's seeded path; the person keeps a
 * pointer or finger on it for about 1.5 s while a proof of work runs in a
 * worker. The server replays the path and decides (lib/g8/humanGate.ts).
 * Keyboard and screen-reader alternative: four timed pulses.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CircleCheck, Keyboard, MousePointer2, RefreshCw } from 'lucide-react';
import { useT } from '@/lib/i18n/client';
import { walletCells } from '@/components/chat/WalletGlyph';
import {
  HG_HALO, HG_HOLD_MS, HG_MIN_SAMPLES, HG_SIDE, HG_SUSTAIN_MS, RHYTHM_PULSE_MS,
  cellAt, evalTargetAt, pathParams, rhythmPulses, type HumanGateMode, type PathParams, type Sample,
} from '@/lib/g8/humanGateMath';
import { fetchChallenge, solvePow, type Challenge } from '@/lib/g8/humanGateClient';
import { sleep } from '@/lib/net/retry';
import { GateBusy, GateDown, gateFetch, submitThroughCrowd, waitInFront } from '@/lib/connect/gate-queue';
import { checkIsOld, movementToSend } from '@/lib/g8/humanGateTrack';
import { useMoneyInApp } from '@/components/edition/useMoneyInApp';
import s from './HumanGateCard.module.css';

const BOARD = 220;
const PAD = 14;
const INK = [20, 25, 0] as const, OK = [61, 107, 0] as const, LIME = '#c8fa00', LIT = [200, 250, 0] as const;
type Phase = 'loading' | 'ready' | 'tracking' | 'checking' | 'passed' | 'failed' | 'unavailable' | 'down' | 'busy';

const mix = (a: readonly number[], b: readonly number[], k: number) => a.map((v, i) => Math.round(v + (b[i] - v) * k));
const prefersReducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** What to say of an error that is not a no: the server's trouble is not called the connection of the person. */
const troubleOf = (e: unknown): Phase => (e instanceof GateDown ? 'down' : 'unavailable');

const secondsTo = (at: number) => Math.max(0, Math.ceil((at - performance.now()) / 1000));
/** The seconds left, for the eyes only: a screen reader hears the sentence once, and not a number every second. */
function Countdown({ until }: { until: number }) {
  const [n, setN] = useState(() => secondsTo(until));
  useEffect(() => { setN(secondsTo(until)); const id = setInterval(() => setN(secondsTo(until)), 500); return () => clearInterval(id); }, [until]);
  return <p className={s.countdown} aria-hidden="true" data-testid="gate-countdown">{n > 0 ? `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}` : '…'}</p>;
}

export function HumanGateCard({ onPassed, onBack }: { onPassed: () => void; onBack?: () => void }) {
  const t = useT();
  // The touch/pointer board first, everywhere. Phones often report reduced motion (battery saver),
  // which used to open the keyboard check by default; it stays one tap away below the board.
  const [mode, setMode] = useState<HumanGateMode>('orbit');
  const [touch] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches);
  const [phase, setPhase] = useState<Phase>('loading');
  const [progress, setProgress] = useState(0);
  const [hits, setHits] = useState(0);
  const [lit, setLit] = useState(false);
  const inApp = !useMoneyInApp(); // a store reviews the Android app, not the website
  const [takesCode, setTakesCode] = useState(false), [codeOpen, setCodeOpen] = useState(false), [wrongCode, setWrongCode] = useState(false);
  const [busyUntil, setBusyUntil] = useState(0); // when it goes on by itself, in performance.now()
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const alive = useRef<AbortController | null>(null); // whatever is waiting for its turn stops with it
  const run = useRef<{
    ch: Challenge; params: PathParams; cells: boolean[];
    pow: Promise<string>; abort: AbortController; t0: number; samples: Sample[]; untrusted: number; coalesced: number;
    pointer: { x: number; y: number } | null; prog: number; segStart: number | null; lastTs: number; raf: number;
    presses: number[]; pulses: number[]; started: boolean; done: boolean; success: number; asked: number; born: number; toSend: Sample[] | null; nextLook: number;
  } | null>(null);

  /** Many people behind this address: it says so, waits what the server asked for, and goes on by itself. */
  const holdOn = useCallback((ms: number) => { setBusyUntil(performance.now() + ms); setPhase('busy'); }, []);

  const finish = useCallback(async () => {
    const r = run.current;
    if (!r || r.done) return;
    r.done = true;
    setPhase('checking');
    const signal = alive.current?.signal;
    try {
      const powNonce = await r.pow;
      const ok = await submitThroughCrowd({
        challenge: r.ch, powNonce, trustedRatio: r.untrusted ? 0 : 1, coalescedCount: r.coalesced,
        ...(r.ch.mode === 'orbit' ? { samples: r.toSend ?? [] } : { presses: r.presses }),
      }, { askedAt: r.born, signal, onWait: holdOn, onGo: () => setPhase('checking') });
      if (signal?.aborted) return;
      if (!ok) { setPhase('failed'); return; }
      r.success = performance.now();
      setPhase('passed');
      setTimeout(onPassed, prefersReducedMotion() ? 250 : 900);
    } catch (e) {
      if (signal?.aborted) return;
      if (e instanceof GateBusy) { void again.current(r.ch.mode, e.waitMs); return; }
      setPhase(e instanceof GateDown || e instanceof TypeError ? troubleOf(e) : 'failed');
    }
  }, [onPassed, holdOn]);

  const start = useCallback(async (m: HumanGateMode) => {
    run.current?.abort.abort();
    if (run.current) cancelAnimationFrame(run.current.raf);
    run.current = null;
    alive.current?.abort();
    const { signal } = (alive.current = new AbortController());
    setPhase('loading'); setProgress(0); setHits(0); setLit(false); setWrongCode(false);
    try {
      const ch = await fetchChallenge(m, gateFetch);
      if (signal.aborted) return;
      setTakesCode(ch.code === true);
      const abort = new AbortController();
      const pow = solvePow(ch.seedHex, ch.difficulty, abort.signal);
      pow.catch(() => {});
      run.current = {
        ch, params: pathParams(ch.seedHex), cells: walletCells('0x' + ch.seedHex.slice(0, 40)),
        pow, abort, t0: performance.now(), samples: [], untrusted: 0, coalesced: 0, pointer: null, prog: 0, segStart: null,
        lastTs: performance.now(), raf: 0, presses: [], pulses: rhythmPulses(ch.seedHex), started: m === 'orbit', done: false, success: 0, asked: performance.now(), born: Date.now(), toSend: null, nextLook: 0,
      };
      setPhase(m === 'orbit' ? 'tracking' : 'ready');
    } catch (e) {
      if (signal.aborted) return;
      if (e instanceof GateBusy) void again.current(m, e.waitMs); else setPhase(troubleOf(e));
    }
  }, []);
  /** A new check when the wait is over. In a ref, because `finish` and `start` both need it. */
  const again = useRef<(m: HumanGateMode, ms: number) => Promise<void>>(async () => {});
  again.current = async (m, ms) => {
    holdOn(ms);
    try { await waitInFront(ms, alive.current?.signal); } catch { return; }
    void start(m);
  };

  /** The code of whoever reviews the app in a store (lib/g8/humanGate.ts), in the place of the movement. Asked with a check of its own. */
  const enterCode = async (code: string) => {
    if (run.current) run.current.done = true;
    alive.current?.abort();
    const { signal } = (alive.current = new AbortController());
    setWrongCode(false); setPhase('checking');
    for (;;) {
      try {
        const ch = await fetchChallenge('orbit', gateFetch), at = Date.now();
        const powNonce = await solvePow(ch.seedHex, ch.difficulty, signal);
        await sleep(Math.max(0, 1200 - (Date.now() - at)), signal); // the server takes no answer in its first second
        const ok = await submitThroughCrowd({ challenge: ch, powNonce, trustedRatio: 1, code }, { askedAt: at, signal, onWait: holdOn, onGo: () => setPhase('checking') });
        if (signal.aborted) return;
        if (!ok) { setWrongCode(true); setPhase('failed'); return; } // the server looked at it, and only then is the code wrong
        if (run.current) run.current.success = performance.now();
        setPhase('passed');
        setTimeout(onPassed, prefersReducedMotion() ? 250 : 900);
        return;
      } catch (e) {
        if (signal.aborted) return;
        if (!(e instanceof GateBusy)) { setPhase(troubleOf(e)); return; }
        holdOn(e.waitMs);
        try { await waitInFront(e.waitMs, signal); } catch { return; }
        setPhase('checking');
      }
    }
  };

  useEffect(() => { void start(mode); return () => { alive.current?.abort(); run.current?.abort.abort(); if (run.current) cancelAnimationFrame(run.current.raf); }; }, [mode, start]);

  /* ── drawing loop ─────────────────────────────────────────────────────── */
  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    cv.width = BOARD * dpr; cv.height = BOARD * dpr;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const grid = BOARD - PAD * 2, cell = grid / HG_SIDE, gap = 2.4, reduced = prefersReducedMotion();
    let raf = 0, lastProgress = -1;
    const rrect = (x: number, y: number, w: number, h: number, rad: number) => {
      ctx.beginPath();
      if (typeof (ctx as any).roundRect === 'function') (ctx as any).roundRect(x, y, w, h, rad); else ctx.rect(x, y, w, h);
    };

    const frame = () => {
      const r = run.current;
      const now = performance.now();
      ctx.clearRect(0, 0, BOARD, BOARD);
      const ink = INK;
      const cells = r?.cells ?? Array(100).fill(false);
      let target: { x: number; y: number } | null = null;
      if (r && r.ch.mode === 'orbit' && phase === 'tracking') target = evalTargetAt(r.params, now - r.t0);
      if (r && r.ch.mode === 'orbit' && (phase === 'checking' || phase === 'failed')) target = evalTargetAt(r.params, now - r.t0);

      // progress bookkeeping (tracking only)
      if (r && target && phase === 'tracking') {
        const dt = Math.min(64, now - r.lastTs);
        const p = r.pointer;
        let on = false;
        if (p) for (let L = 0; L <= 400 && !on; L += 80) { const q = evalTargetAt(r.params, now - r.t0 - L); on = Math.hypot(p.x - q.x, p.y - q.y) <= HG_HALO * 1.1; }
        if (on) { if (r.segStart === null) r.segStart = r.samples.length; r.prog = Math.min(HG_HOLD_MS, r.prog + dt); }
        else { r.prog = Math.max(0, r.prog - dt * 1.4); if (r.prog === 0) r.segStart = null; }
        const seg = r.segStart !== null ? r.samples.slice(r.segStart) : [];
        if (now >= r.nextLook && r.prog >= HG_HOLD_MS && seg.length >= HG_MIN_SAMPLES && seg[seg.length - 1].tMs - seg[0].tMs >= HG_SUSTAIN_MS + 40) {
          // Sent only when the server would say yes (lib/g8/humanGateTrack.ts); until then the light goes on. A slow phone looks less often.
          r.toSend = movementToSend(r.params, r.samples, r.segStart ?? 0);
          r.nextLook = performance.now() + Math.max(120, (performance.now() - now) * 8);
          if (r.toSend) void finish();
        }
        const pr = Math.round(Math.min(r.toSend ? 1 : 0.94, r.prog / HG_HOLD_MS) * 50) / 50;
        if (pr !== lastProgress) { lastProgress = pr; setProgress(pr); }
      }
      if (r) r.lastTs = now;
      // Nobody has started and the server is about to forget this check: a new one, before they try with it.
      if (r && !r.done && r.prog === 0 && (phase === 'tracking' ? r.ch.mode === 'orbit' : phase === 'ready') && checkIsOld(now - r.asked, r.ch.ttlSec)) { void start(r.ch.mode); return; }

      const k = phase === 'passed' ? 1 : Math.min(r?.toSend ? 1 : 0.94, (r?.prog ?? 0) / HG_HOLD_MS);
      const center = { x: 0.5, y: 0.5 };
      for (let i = 0; i < 100; i++) {
        const cx = (i % HG_SIDE + 0.5) / HG_SIDE, cy = (Math.floor(i / HG_SIDE) + 0.5) / HG_SIDE;
        let alpha = cells[i] ? 0.17 : 0.075;
        let color: readonly number[] = ink;
        if (target) {
          const d = Math.hypot(cx - target.x, cy - target.y);
          const glow = Math.exp(-((d / 0.085) ** 2));
          alpha = Math.min(1, alpha + glow * 0.88);
          if (cellAt(target.x, target.y) === i) alpha = 1;
          if (glow > 0.05) color = mix(ink, OK, k * 0.9);
        }
        if (r?.ch.mode === 'accessible-rhythm' && lit) alpha = Math.max(alpha, cells[i] ? 0.95 : 0.45);
        if (phase === 'passed' && r) {
          const wave = reduced ? 1 : Math.min(1, Math.max(0, ((now - r.success) - Math.hypot(cx - center.x, cy - center.y) * 700) / 220));
          color = mix(color, cells[i] ? INK : LIT, wave); alpha = alpha + (1 - alpha) * wave; // the board lights up
        }
        ctx.fillStyle = `rgba(${color[0]},${color[1]},${color[2]},${alpha.toFixed(3)})`;
        const x = PAD + (i % HG_SIDE) * cell + gap / 2, y = PAD + Math.floor(i / HG_SIDE) * cell + gap / 2;
        rrect(x, y, cell - gap, cell - gap, 3.2); ctx.fill();
        // The square to follow is the lit one: lime, inside an ink line so that it is seen without colour too.
        if (target && phase === 'tracking' && cellAt(target.x, target.y) === i) { ctx.fillStyle = LIME; ctx.fill(); ctx.strokeStyle = `rgb(${INK.join(',')})`; ctx.lineWidth = 2; ctx.stroke(); }
      }
      // pointer marker
      if (r?.pointer && phase === 'tracking') {
        ctx.strokeStyle = 'rgba(20,25,0,.55)'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(PAD + r.pointer.x * grid, PAD + r.pointer.y * grid, 9, 0, Math.PI * 2); ctx.stroke();
      }
      // progress along the board's edge
      if (k > 0) {
        const c = mix(ink, OK, k);
        ctx.strokeStyle = `rgb(${c[0]},${c[1]},${c[2]})`; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
        const per = (BOARD - 5) * 4;
        ctx.setLineDash([per * Math.min(1, k), per]);
        rrect(2.5, 2.5, BOARD - 5, BOARD - 5, 22); ctx.stroke(); ctx.setLineDash([]);
      }
      // Passed: the lit wave crosses the board in under 1 s; after that the picture is final, so
      // the loop stops instead of redrawing the same frame 60 times a second.
      if (phase === 'passed' && r && now - r.success > 1200) return;
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [phase, lit, finish, start]);

  /* ── pointer input (orbit) ─────────────────────────────────────────────── */
  const onPointer = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = run.current;
    if (!r || r.ch.mode !== 'orbit' || phase !== 'tracking') return;
    if (e.type === 'pointerdown') { try { e.currentTarget.setPointerCapture(e.pointerId); } catch {} }
    const rect = e.currentTarget.getBoundingClientRect();
    const scale = BOARD / rect.width, grid = BOARD - PAD * 2;
    const native = e.nativeEvent as PointerEvent;
    const list = typeof native.getCoalescedEvents === 'function' ? native.getCoalescedEvents() : [];
    const events = list.length ? list : [native];
    if (list.length > 1) r.coalesced += list.length - 1;
    if (!e.isTrusted || !native.isTrusted) r.untrusted++;
    for (const ev of events) {
      const x = ((ev.clientX - rect.left) * scale - PAD) / grid, y = ((ev.clientY - rect.top) * scale - PAD) / grid;
      const tMs = Math.round((ev.timeStamp - r.t0) * 10) / 10;
      const last = r.samples[r.samples.length - 1];
      if (last && tMs <= last.tMs) continue;
      r.samples.push({ tMs, x, y });
      if (r.samples.length > 4000) { r.samples.splice(0, 1000); if (r.segStart !== null) r.segStart = Math.max(0, r.segStart - 1000); }
      r.pointer = { x, y };
    }
  };
  const onLeave = () => { if (run.current) run.current.pointer = null; };

  /* ── keyboard / screen reader (accessible-rhythm) ──────────────────────── */
  const beep = useRef<AudioContext | null>(null);
  const startRhythm = () => {
    const r = run.current;
    if (!r || r.ch.mode !== 'accessible-rhythm' || r.started) return;
    r.started = true; r.t0 = performance.now();
    try { beep.current = beep.current ?? new AudioContext(); } catch {}
    setPhase('tracking');
    const tick = () => {
      const q = run.current;
      if (!q || q.done) return;
      const el = performance.now() - q.t0;
      const on = q.pulses.some(p => el >= p && el < p + RHYTHM_PULSE_MS);
      setLit(prev => {
        if (on && !prev && beep.current) { try { const o = beep.current.createOscillator(), g = beep.current.createGain(); o.frequency.value = 660; g.gain.value = 0.06; o.connect(g).connect(beep.current.destination); o.start(); o.stop(beep.current.currentTime + 0.12); } catch {} }
        return on;
      });
      if (el > q.pulses[3] + 1700) { void finish(); return; }
      q.raf = requestAnimationFrame(tick);
    };
    r.raf = requestAnimationFrame(tick);
  };
  const press = (e: React.PointerEvent | React.KeyboardEvent) => {
    const r = run.current;
    if (!r || r.ch.mode !== 'accessible-rhythm') return;
    if ('key' in e) { if (e.key !== ' ' && e.key !== 'Enter') return; e.preventDefault(); if (e.repeat) return; }
    if (!r.started) { startRhythm(); return; }
    if (r.done) return;
    if (!e.isTrusted) r.untrusted++;
    r.presses.push(Math.round(e.timeStamp - r.t0));
    setHits(h => Math.min(4, h + 1));
    if (r.presses.length >= 6) void finish();
  };

  const status =
    phase === 'loading' ? t('Preparing your check…') :
    phase === 'busy' ? t('Many people are signing in right now. Keep this page open: it goes on by itself in a moment.') :
    phase === 'down' ? t('The check is not working right now. It is our server, not your connection. Try again in a minute.') :
    phase === 'unavailable' ? t('The check could not start. Check your connection and try again.') :
    phase === 'checking' ? t('Checking…') :
    phase === 'passed' ? t('Human presence verified') :
    phase === 'failed' ? (wrongCode ? t('Invalid code') : t('We could not confirm it. Try a new pulse.')) :
    mode === 'orbit' ? t('Keep your pointer or finger on the lit square') :
    phase === 'ready' ? (touch
      ? t('Tap the button to begin. Then tap it each time the board lights up and you hear a tone.')
      : t('Press Space or the button to begin. Then press it each time the board lights up and you hear a tone.')) :
    lit ? t('Now') : t('Pulse {n} of 4', { n: Math.min(4, hits + 1) });

  return (
    <div className={s.card} data-phase={phase}>
      <p className={s.kicker}>{t('Human presence check')}</p>
      <h1 className={s.title}>{phase === 'passed' ? t('Thanks, you are in') : t('Show you are here')}</h1>
      <p className={s.subtitle}>{t('A quick check that keeps bots out of Ledger Chat. It runs on this page and our server only — no third parties, no tracking.')}</p>

      <div className={s.boardWrap}>
        <canvas
          ref={canvasRef}
          className={s.board}
          width={BOARD}
          height={BOARD}
          role="img"
          aria-label={mode === 'orbit' ? t('A 10 by 10 board of squares with one moving light') : t('A 10 by 10 board of squares that lights up four times')}
          onPointerDown={onPointer}
          onPointerMove={onPointer}
          onPointerLeave={onLeave}
          onPointerCancel={onLeave}
        />
        {phase === 'passed' && <span className={s.check} aria-hidden="true"><CircleCheck size={44} strokeWidth={1.6} /></span>}
      </div>

      <p className={s.status} role="status" aria-live="polite">{status}</p>
      {phase === 'busy' && <Countdown until={busyUntil} />}
      {mode === 'orbit' && phase === 'tracking' && (
        <div className={s.meter} aria-hidden="true"><span style={{ width: `${Math.round(progress * 100)}%` }} /></div>
      )}

      {mode === 'accessible-rhythm' && (phase === 'ready' || phase === 'tracking') && (
        <button type="button" className={`${s.pulseBtn} ${lit ? s.pulseOn : ''}`} onPointerDown={press} onKeyDown={press} autoFocus>
          {phase === 'ready' ? t('Begin') : lit ? t('Press now') : t('Press when it lights up')}
          <span className={s.dots} aria-hidden="true">{[0, 1, 2, 3].map(i => <i key={i} className={i < hits ? s.dotOn : ''} />)}</span>
        </button>
      )}

      {(phase === 'failed' || phase === 'unavailable' || phase === 'down') && (
        <button type="button" className={s.primary} onClick={() => void start(mode)}>
          <RefreshCw size={16} strokeWidth={1.9} aria-hidden="true" /> {phase === 'failed' ? t('Try a new pulse') : t('Try again')}
        </button>
      )}

      {phase !== 'passed' && phase !== 'checking' && phase !== 'busy' && (
        <button type="button" className={s.switch} onClick={() => setMode(m => (m === 'orbit' ? 'accessible-rhythm' : 'orbit'))}>
          {mode === 'orbit'
            ? <><Keyboard size={15} strokeWidth={1.9} aria-hidden="true" /> {touch ? t('Accessible check without moving') : t('Accessible keyboard check')}</>
            : <><MousePointer2 size={15} strokeWidth={1.9} aria-hidden="true" /> {t('Use the moving square instead')}</>}
        </button>
      )}

      {inApp && takesCode && phase !== 'passed' && phase !== 'checking' && phase !== 'busy' && (codeOpen ? (
        <form className={s.code} onSubmit={(e) => { e.preventDefault(); const v = String(new FormData(e.currentTarget).get('code') ?? '').trim(); if (v) void enterCode(v); }}>
          <input name="code" className={s.codeInput} aria-label={t('Code')} placeholder={t('Code')} maxLength={100} autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} autoFocus />
          <button type="submit" className={s.primary}>{t('Continue')}</button>
        </form>
      ) : (
        <button type="button" className={s.switch} onClick={() => setCodeOpen(true)}>{t('I review this app and have a code')}</button>
      ))}

      {onBack && phase !== 'passed' && phase !== 'checking' && <button type="button" className={s.switch} onClick={onBack}>{t('Back')}</button>}
    </div>
  );
}
