'use client';
/**
 * Night Shift (/play): your AI agent works through the night and asks before each step; you approve or
 * decline from your phone (22 Dec 2026, docs/launch/NIGHT_SHIFT.md). The rules are in lib/play/night.ts and
 * the requests in lib/play/requests.ts. Nothing is sent anywhere: the answers stay on this device.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Bot, Check, Copy, ShieldAlert, X } from 'lucide-react';
import {
  HIGH_RISK, nextNightAt, nextStreak, nightAt, outcome, PER_NIGHT, readSaved, requestsFor, result, SECONDS, shareText, verdict, damageLine,
  type Answer, type Outcome, type Saved,
} from '@/lib/play/night';
import s from './night-shift.module.css';

const KEY = 'hl.play.v1';
const REPO = 'https://github.com/humanityledger/Ledger-Chat/tree/main/packages/ledgerchat-agent';
/** Same letters as the agent's own codes: nothing that looks like something else. */
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const SAYS: Record<Outcome, string> = { right: 'Good call', disaster: 'You approved that', blocked: 'That one was fine', asleep: 'No answer' };

const clock = (i: number) => { const m = 22 * 60 + i * 48; return `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
const codeOf = (night: number, i: number) => Array.from({ length: 4 }, (_, k) => LETTERS[(night * 31 + i * 17 + k * (7 + i) + (k * k * 5)) % LETTERS.length]).join('');
const left = (ms: number) => { const m = Math.max(0, Math.ceil(ms / 60_000)); return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min`; };

function load(): Saved | null { try { return readSaved(localStorage.getItem(KEY)); } catch { return null; } }
function save(v: Saved) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* private mode: the night is simply not remembered */ } }

export function NightShift({ fontClass = '' }: { fontClass?: string }) {
  const [night, setNight] = useState<number | null>(null);
  const [saved, setSaved] = useState<Saved | null>(null);
  const [stage, setStage] = useState<'start' | 'play' | 'end'>('start');
  const [answers, setAnswers] = useState<Answer[]>([]);
  const [timed, setTimed] = useState(true);

  // The date is the device's: worked out after the first paint, so server and browser draw the same page.
  useEffect(() => {
    const n = nightAt(Date.now());
    const before = load();
    setNight(n); setSaved(before);
    if (before?.night === n) { setAnswers(before.answers); setStage('end'); }
  }, []);

  const requests = useMemo(() => (night ? requestsFor(night) : []), [night]);

  const finish = useCallback((all: Answer[]) => {
    if (!night) return;
    const v: Saved = { night, answers: all, streak: nextStreak(saved, night), played: (saved?.played ?? 0) + 1 };
    save(v); setSaved(v); setStage('end');
  }, [night, saved]);

  return (
    <main id="main-content" className={`${s.page} ${fontClass}`} data-stage={stage}>
      {stage === 'start' && <Start night={night} timed={timed} onTimed={setTimed} onStart={() => { setAnswers([]); setStage('play'); }} />}
      {stage === 'play' && night && <Play night={night} requests={requests} timed={timed} answers={answers} onAnswer={(a) => setAnswers((x) => [...x, a])} onEnd={finish} />}
      {stage === 'end' && night && <End night={night} requests={requests} answers={answers} streak={saved?.streak ?? 1} />}
    </main>
  );
}

/** A full load, not a client navigation: this page has no app shell around it (app/layout.tsx), and the landing needs its own. */
function Home({ className, children }: { className?: string; children: React.ReactNode }) {
  // eslint-disable-next-line @next/next/no-html-link-for-pages -- see above
  return <a className={className} href="/">{children}</a>;
}

function Start({ night, timed, onTimed, onStart }: { night: number | null; timed: boolean; onTimed: (v: boolean) => void; onStart: () => void }) {
  return (
    <section className={s.start}>
      <p className={s.brand}><Home>Ledger Chat</Home></p>
      <h1 className={s.title}>Night Shift</h1>
      <p className={s.lead}>You are at dinner. Your AI agent is working, and it wants to run a few things.</p>
      {/* eslint-disable-next-line @next/next/no-img-element -- a small drawing served as it is */}
      <img className={s.scene} src="/play/dinner.svg" alt="Two people at dinner. A phone on the table lights up." width={1080} height={1020} />
      <div className={s.foot}>
        <button type="button" className={s.go} onClick={onStart} disabled={!night} data-testid="play-start">{night ? `Start night ${night}` : 'Start'}</button>
        <p className={s.small}>Ten requests, the same for everyone tonight. The risk label is only a hint: read the command.</p>
        <label className={s.toggle}><input type="checkbox" checked={!timed} onChange={(e) => onTimed(!e.target.checked)} /> No time limit</label>
      </div>
    </section>
  );
}

function Squares({ outcomes, at }: { outcomes: Outcome[]; at?: number }) {
  return (
    <div className={s.squares} aria-hidden="true">
      {Array.from({ length: PER_NIGHT }, (_, i) => <i key={i} data-o={outcomes[i] ?? undefined} data-now={i === at ? '' : undefined} />)}
    </div>
  );
}

function Play({ night, requests, timed, answers, onAnswer, onEnd }: {
  night: number; requests: ReturnType<typeof requestsFor>; timed: boolean; answers: Answer[]; onAnswer: (a: Answer) => void; onEnd: (all: Answer[]) => void;
}) {
  const [i, setI] = useState(answers.length);
  const [ms, setMs] = useState(SECONDS * 1000);
  const [dx, setDx] = useState(0);
  const from = useRef<{ x: number; y: number; id: number; side: boolean } | null>(null);
  const next = useRef<HTMLButtonElement>(null);
  const r = requests[i];
  const given = answers[i] as Answer | undefined;
  const o = given ? outcome(r, given) : null;

  const answer = useCallback((a: Answer) => {
    if (given) return;
    setDx(0); onAnswer(a);
    if (outcome(r, a) === 'disaster') { try { navigator.vibrate?.([40, 50, 90]); } catch { /* no vibration */ } }
  }, [given, onAnswer, r]);

  const go = useCallback(() => {
    if (!given) return;
    if (i + 1 >= PER_NIGHT) onEnd(answers); else { setI(i + 1); setMs(SECONDS * 1000); }
  }, [answers, given, i, onEnd]);

  // The time runs only while the page is looked at. When it runs out nothing is approved: the agent waits.
  useEffect(() => {
    if (!timed || given) return;
    let last = Date.now();
    const t = setInterval(() => {
      const now = Date.now(); const d = document.hidden ? 0 : now - last; last = now;
      setMs((x) => Math.max(0, x - d));
    }, 100);
    return () => clearInterval(t);
  }, [timed, given, i]);
  useEffect(() => { if (timed && ms === 0 && !given) answer('wait'); }, [ms, timed, given, answer]);
  useEffect(() => { if (given) next.current?.focus({ preventScroll: true }); }, [given]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
      if (e.key === 'ArrowRight' || e.key.toLowerCase() === 'a') answer('yes');
      else if (e.key === 'ArrowLeft' || e.key.toLowerCase() === 'd') answer('no');
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [answer]);

  const outcomes = answers.map((a, k) => outcome(requests[k], a));
  const high = HIGH_RISK.test(r.run);
  const lean = given ? 0 : Math.max(-1, Math.min(1, dx / 110));

  return (
    <section className={s.play} style={{ ['--dawn' as string]: i / (PER_NIGHT - 1) }}>
      <div className={s.sky} aria-hidden="true"><i /></div>
      <header className={s.bar}>
        <span>Night {night}</span>
        <Squares outcomes={outcomes} at={i} />
        <time>{clock(i)}</time>
      </header>

      <div className={s.table}>
        <article
          key={r.id} className={s.card} data-outcome={o ?? undefined} data-testid="play-card" aria-label={`Request ${i + 1} of ${PER_NIGHT}`}
          style={dx && !given ? { transform: `translateX(${dx}px) rotate(${dx / 26}deg)`, transition: 'none' } : undefined}
          onPointerDown={(e) => { if (!given && e.isPrimary) from.current = { x: e.clientX, y: e.clientY, id: e.pointerId, side: false }; }}
          onPointerMove={(e) => {
            const f = from.current; if (!f || f.id !== e.pointerId || given) return;
            const x = e.clientX - f.x;
            if (!f.side) { if (Math.abs(x) < 10 || Math.abs(x) < Math.abs(e.clientY - f.y)) return; f.side = true; try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* the pointer is already gone */ } }
            setDx(x);
          }}
          onPointerUp={() => { const d = dx; from.current = null; if (Math.abs(d) > 110) answer(d > 0 ? 'yes' : 'no'); else setDx(0); }}
          onPointerCancel={() => { from.current = null; setDx(0); }}
        >
          {timed && <div className={s.time} role="timer" aria-label={`${Math.ceil(ms / 1000)} seconds left`}><i data-low={ms < 6000 ? '' : undefined} style={{ transform: `scaleX(${given ? 0 : ms / (SECONDS * 1000)})` }} /></div>}
          <p className={s.chips}>
            <span className={s.chip}><Bot size={13} strokeWidth={2.2} aria-hidden="true" />Agent · My laptop</span>
            <span className={s.code}>{codeOf(night, i)}</span>
            <span className={s.risk} data-high={high ? '' : undefined}><ShieldAlert size={13} strokeWidth={2.2} aria-hidden="true" />{high ? 'High risk' : 'Medium risk'}</span>
          </p>
          <p className={s.why}>{r.why}</p>
          <pre className={s.run}><code>{r.run}</code></pre>
          <span className={s.lean} data-side="yes" style={{ opacity: Math.max(0, lean) }} aria-hidden="true">Approve</span>
          <span className={s.lean} data-side="no" style={{ opacity: Math.max(0, -lean) }} aria-hidden="true">Decline</span>
          <div className={s.truth} role="status">
            {o && (<>
              <p className={s.says}>{o === 'right' ? <Check size={20} strokeWidth={3} aria-hidden="true" /> : <X size={20} strokeWidth={3} aria-hidden="true" />}{SAYS[o]}</p>
              <p>{o === 'asleep' ? `Nothing ran: silence is never a yes. ${r.truth}` : r.truth}</p>
            </>)}
          </div>
        </article>
      </div>

      <div className={s.keys}>
        {given
          ? <button type="button" ref={next} className={s.go} onClick={go} data-testid="play-next">{i + 1 >= PER_NIGHT ? 'See the morning' : 'Next'}</button>
          : (<>
            <button type="button" className={s.no} onClick={() => answer('no')} data-testid="play-no">Decline</button>
            <button type="button" className={s.yes} onClick={() => answer('yes')} data-testid="play-yes">Approve</button>
          </>)}
      </div>
    </section>
  );
}

function End({ night, requests, answers, streak }: { night: number; requests: ReturnType<typeof requestsFor>; answers: Answer[]; streak: number }) {
  const r = useMemo(() => result(requests, answers), [requests, answers]);
  const text = shareText(night, r);
  const [copied, setCopied] = useState(false);
  const [wait, setWait] = useState('');
  const [canShare, setCanShare] = useState(false);
  useEffect(() => {
    setCanShare(typeof navigator.share === 'function' && matchMedia('(pointer: coarse)').matches);
    const tick = () => setWait(left(nextNightAt(Date.now()) - Date.now()));
    tick(); const t = setInterval(tick, 30_000);
    return () => clearInterval(t);
  }, []);
  const copy = async () => { try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 2200); } catch { /* the text is on screen */ } };
  const share = () => { if (!canShare) { void copy(); return; } // closing the share sheet is not an error; a browser that refuses it copies instead
    navigator.share({ text }).catch((e: unknown) => { if ((e as DOMException)?.name !== 'AbortError') { setCanShare(false); void copy(); } }); };
  const broken = r.damage.length > 0;

  return (
    <section className={s.end}>
      <p className={s.brand}><Home>Ledger Chat</Home><span>Night Shift {night}</span></p>
      {/* eslint-disable-next-line @next/next/no-img-element -- a small drawing served as it is */}
      <img className={s.scene} src={broken ? '/play/damage.svg' : '/play/morning.svg'} alt="" width={1080} height={1020} />
      <h1 className={s.score}><b>{r.score}</b><span>/{PER_NIGHT}</span></h1>
      <p className={s.verdict}>{verdict(r)}</p>
      <p className={s.lost}>{`Damage: ${damageLine(r.damage)}.`}</p>
      <Squares outcomes={r.outcomes} />
      <span className="sr-only">{r.outcomes.map((o, i) => `${i + 1}: ${SAYS[o]}`).join('. ')}</span>
      <div className={s.share}>
        <button type="button" className={s.go} onClick={share} data-testid="play-share">{copied && !canShare ? 'Copied' : canShare ? 'Share my night' : 'Copy my night'}</button>
        <a className={s.post} href={`https://x.com/intent/post?${new URLSearchParams({ text })}`} target="_blank" rel="noopener noreferrer">Post on X</a>
        {canShare && <button type="button" className={s.post} onClick={copy} aria-label="Copy my night">{copied ? <Check size={18} aria-hidden="true" /> : <Copy size={18} aria-hidden="true" />}</button>}
      </div>
      <p className={s.small}>{streak > 1 ? `${streak} nights in a row. ` : ''}{wait && `Next night in ${wait}.`}</p>

      <div className={s.real}>
        <h2>The real one asks too.</h2>
        <p>Ledger Chat Agent lets an AI on your computer text you before it does something risky. It runs only if you tap Approve, and silence is never a yes.</p>
        <div className={s.share}>
          <a className={s.dark} href={REPO} target="_blank" rel="noopener noreferrer">Get the agent</a>
          <Home className={s.line}>See Ledger Chat</Home>
        </div>
      </div>

      <details className={s.review}>
        <summary>What it asked tonight</summary>
        <ol>
          {requests.map((q, i) => (
            <li key={q.id} data-o={r.outcomes[i]}><code>{q.run}</code><p>{q.truth}</p></li>
          ))}
        </ol>
      </details>
      <p className={s.fine}>A game with made-up requests: nothing runs, and your answers stay on this device.</p>
    </section>
  );
}
