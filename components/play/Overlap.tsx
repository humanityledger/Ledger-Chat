'use client';
/**
 * Overlap (/play): chat bubbles fall into a box, two equal ones become the next one, up to the two bubbles
 * of the logo (22 Dec 2026, docs/launch/OVERLAP.md). What is won here is used in Ledger Chat: every stage
 * is a wallpaper and some levels are colour themes (lib/play/progress.ts). Nothing leaves this device.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MAX_POWER, METER, POWERS, STAGES, TOP, create, type GameEvent, type Power, type State } from '@/lib/play/engine';
import {
  MISSIONS, NAMES, PLAY_KEY, SAVE_KEY, SKIES, SKIN_LEVELS, THEME_LEVELS, challengeUrl, dayNumber, daySeed, finish, fresh, levelOf, nextReward,
  ownsSky, ownsTheme, parseProgress, parseRun, readChallenge, shareText, startPowers, PLAY_URL,
  type Challenge, type Ending, type Mode, type Progress, type Reward, type Run, type Skin,
} from '@/lib/play/progress';
import { PLAY_WALLPAPERS } from '@/lib/chat/wallpapers';
import { PLAY_THEMES } from '@/lib/chat/themes';
import { Game, drawIcon } from './game';
import { Sound } from './sound';
import s from './overlap.module.css';

type View = 'title' | 'game' | 'pause' | 'over';
interface Hud { score: number; stage: number; now: string; next: State['next']; swapped: boolean; powers: Record<Power, number>; meter: number }
const HUD0: Hud = { score: 0, stage: 0, now: '', next: { kind: 'bubble', size: 1 }, swapped: false, powers: { vanish: 1, shake: 1, verify: 1 }, meter: 0 };

const POWER_TEXT: Record<Power, { name: string; what: string }> = {
  vanish: { name: 'Vanish', what: 'Tap a bubble. It disappears, like a disappearing message.' },
  shake: { name: 'Shake', what: 'Shakes the whole box.' },
  verify: { name: 'Upgrade', what: 'Tap a bubble. It becomes the next one.' },
};
const SKIN_NAMES: Record<Skin, string> = { classic: 'Classic', candy: 'Candy', glass: 'Glass', ink: 'Ink', neon: 'Neon', gold: 'Gold' };
const n = (x: number): string => x.toLocaleString('en-US');
const store = {
  get: (k: string): string | null => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k: string, v: string): void => { try { localStorage.setItem(k, v); } catch { /* private mode: it is simply not remembered */ } },
  drop: (k: string): void => { try { localStorage.removeItem(k); } catch { /* the same */ } },
};
const skyOf = (id: string) => PLAY_WALLPAPERS.find((w) => w.id === id) ?? PLAY_WALLPAPERS[0];
const themeOf = (id: string) => PLAY_THEMES.find((t) => t.id === id) ?? PLAY_THEMES[0];

/** A full load, not a client navigation: this page has no app shell around it (app/layout.tsx), and the others need theirs. */
function Out({ href = '/', className, children }: { href?: string; className?: string; children: React.ReactNode }) {
  return <a className={className} href={href}>{children}</a>;
}

function Icon({ size, skin, kind = 'bubble', className }: { size: number; skin: Skin; kind?: 'bubble' | 'gold' | 'spam'; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => { if (ref.current) drawIcon(ref.current, size, skin, kind); }, [size, skin, kind]);
  return <canvas ref={ref} className={className ?? s.icon} aria-hidden="true" />;
}

const PATHS: Record<Power | 'sound' | 'mute' | 'pause', React.ReactNode> = {
  vanish: <><circle cx="12" cy="13" r="8" /><path d="M12 9v4l2.5 2M9.5 2.5h5" /></>,
  shake: <><rect x="8" y="4" width="8" height="16" rx="2.4" /><path d="M4.5 8v8M1.8 10v4M19.5 8v8M22.2 10v4" /></>,
  verify: <><circle cx="12" cy="12" r="9" /><path d="M12 16.5v-9M8 11l4-4 4 4" /></>,
  sound: <><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11" /></>,
  mute: <><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM16 9.5l5 5M21 9.5l-5 5" /></>,
  pause: <path d="M8.5 5v14M15.5 5v14" />,
};
const Glyph = ({ k }: { k: keyof typeof PATHS }) => <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{PATHS[k]}</svg>;

export function Overlap({ fontClass = '' }: { fontClass?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const game = useRef<Game | null>(null);
  const sound = useRef<Sound | null>(null);
  const run = useRef<{ mode: Mode; day: number; target: number; stage0: number }>({ mode: 'free', day: 1, target: 0, stage0: -1 });
  const p = useRef<Progress>(fresh());
  const viewRef = useRef<View>('title');
  const shot = useRef<Blob | null>(null);

  const [view, setViewState] = useState<View>('title');
  const [ready, setReady] = useState(false);
  const [progress, setProgress] = useState<Progress>(fresh);
  const [hud, setHud] = useState<Hud>(HUD0);
  const [aim, setAim] = useState<Power | null>(null);
  const [toast, setToast] = useState<{ id: number; title: string; text?: string } | null>(null);
  const [ending, setEnding] = useState<Ending | null>(null);
  const [resume, setResume] = useState<Run | null>(null);
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  const [day, setDay] = useState(1);
  const [yours, setYours] = useState(false);
  const [fromChat, setFromChat] = useState(false);

  const setView = useCallback((v: View) => { viewRef.current = v; setViewState(v); }, []);
  const keep = useCallback((next: Progress) => { p.current = next; setProgress(next); store.set(PLAY_KEY, JSON.stringify(next)); }, []);
  const say = useCallback((title: string, text?: string) => setToast({ id: Date.now() + Math.random(), title, text }), []);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), toast.text ? 3600 : 2000); return () => clearTimeout(t); }, [toast]);

  const hint = useCallback((id: string, title: string, text?: string) => {
    if (p.current.seen.includes(id)) return;
    keep({ ...p.current, seen: [...p.current.seen, id] }); say(title, text);
  }, [keep, say]);

  const saveRun = useCallback(() => {
    const g = game.current;
    if (!g || g.demo || g.s.over || !g.s.drops || (viewRef.current !== 'game' && viewRef.current !== 'pause')) return;
    const r: Run = { mode: run.current.mode, day: run.current.day, target: run.current.target, state: g.s, made: g.made, used: g.used };
    store.set(SAVE_KEY, JSON.stringify(r));
  }, []);

  // The game itself. It is made once; what the page shows comes back through these hooks.
  useEffect(() => {
    const el = canvas.current!;
    const snd = sound.current = new Sound();
    let last = '';
    const g = game.current = new Game(el, snd, {
      change: (st) => {
        if (g.demo) return;
        const key = [st.score, st.stage, st.now.kind, st.now.size, st.next.kind, st.next.size, st.swapped, st.powers.vanish, st.powers.shake, st.powers.verify, Math.round(st.meter)].join();
        if (key === last) return;
        last = key;
        setHud({ score: st.score, stage: st.stage, now: `${st.now.kind}${st.now.size}`, next: { ...st.next }, swapped: st.swapped, powers: { ...st.powers }, meter: st.meter });
      },
      event: (e: GameEvent, st) => {
        if (e.type === 'drop') {
          saveRun();
          if (st.drops === 9) hint('swap', 'Tap Next to swap', 'Once for every bubble you drop.');
          if (st.now.kind === 'gold') hint('gold', 'A gold tick', 'It levels up whatever it touches, and blocks spam.');
        } else if (e.type === 'spam') hint('spam', 'Spam!', 'It never merges. Merge right next to it to block it.');
        else if (e.type === 'power') hint('power', `You won a power: ${POWER_TEXT[e.power].name}`, POWER_TEXT[e.power].what);
        else if (e.type === 'stage') {
          const sky = skyOf(SKIES[e.stage]);
          if (e.stage > p.current.stage) { keep({ ...p.current, stage: e.stage }); say(`${sky.label} is yours`, 'It is now a wallpaper you can use in Ledger Chat.'); }
          else say(sky.label);
        } else if (e.type === 'merge' && e.size > p.current.biggest) {
          keep({ ...p.current, biggest: e.size });
          if (e.size >= 5) say(`Your first ${NAMES[e.size]}`);
        }
      },
      over: (st) => {
        store.drop(SAVE_KEY);
        const r = run.current;
        const done = finish({ ...p.current, stage: Math.min(p.current.stage, r.stage0) }, { score: st.score, merges: st.merges, blocked: st.blocked, chain: st.bestChain, biggest: st.biggest, stage: st.stage, powers: g.used, made: g.made, daily: r.mode === 'daily' }, r.mode, r.day);
        keep({ ...done.progress, stage: Math.max(done.progress.stage, p.current.stage) });
        setTimeout(() => { setEnding(done.ending); setView('over'); }, 1100);
        void picture(g, st).then((b) => { shot.current = b; });
      },
      aim: setAim,
    });
    const today = dayNumber(Date.now());
    const loaded = parseProgress(store.get(PLAY_KEY));
    p.current = loaded; setProgress(loaded); snd.on = loaded.sound; setDay(today);
    setResume(parseRun(store.get(SAVE_KEY), today));
    const q = new URLSearchParams(window.location.search);
    setChallenge(readChallenge(q.get('c'))); setFromChat(q.get('from') === 'chat');
    g.playDemo(loaded.skin); setReady(true);
    const hide = () => { if (document.hidden) { saveRun(); snd.sleep(); if (viewRef.current === 'game') { g.paused = true; setView('pause'); } } };
    document.addEventListener('visibilitychange', hide); window.addEventListener('pagehide', saveRun);
    return () => { g.destroy(); document.removeEventListener('visibilitychange', hide); window.removeEventListener('pagehide', saveRun); };
  }, [hint, keep, say, saveRun, setView]);

  const sky = skyOf(SKIES[view === 'title' ? Math.max(0, progress.stage) : hud.stage]);
  useEffect(() => { if (game.current) game.current.dark = sky.tone === 'dark'; }, [sky]);

  const begin = useCallback((mode: Mode, seed: number, target = 0) => {
    const g = game.current!;
    sound.current?.unlock();
    run.current = { mode, day: dayNumber(Date.now()), target, stage0: p.current.stage };
    const st = create(seed);
    if (mode === 'free') st.powers = startPowers(levelOf(p.current.xp).level);
    store.drop(SAVE_KEY); setResume(null); setEnding(null); shot.current = null;
    // The first sky is yours for starting.
    if (p.current.stage < 0) keep({ ...p.current, stage: 0 });
    g.start(st, p.current.skin); setView('game');
    if (!p.current.seen.includes('start')) hint('start', 'Slide and let go', 'Two equal bubbles that touch become the next one.');
  }, [hint, keep, setView]);
  const free = useCallback(() => { const a = new Uint32Array(1); crypto.getRandomValues(a); begin('free', a[0]); }, [begin]);
  const goOn = useCallback(() => {
    const g = game.current!;
    sound.current?.unlock();
    if (resume) {
      run.current = { mode: resume.mode, day: resume.day, target: resume.target, stage0: p.current.stage };
      g.start(resume.state, p.current.skin, resume.made, resume.used); setResume(null);
    }
    g.paused = false; setView('game');
  }, [resume, setView]);
  const pause = useCallback(() => { const g = game.current!; g.paused = true; g.setAim(null); saveRun(); setView('pause'); }, [saveRun, setView]);
  const leave = useCallback(() => {
    saveRun();
    setResume(parseRun(store.get(SAVE_KEY), dayNumber(Date.now())));
    game.current!.playDemo(p.current.skin); setView('title');
  }, [saveRun, setView]);
  const toggleSound = useCallback(() => {
    const on = !p.current.sound;
    if (sound.current) { sound.current.on = on; if (on) { sound.current.unlock(); setTimeout(() => sound.current?.tap(), 60); } }
    keep({ ...p.current, sound: on });
  }, [keep]);
  const wear = useCallback((skin: Skin) => { keep({ ...p.current, skin }); if (game.current) { game.current.skin = skin; } }, [keep]);

  useEffect(() => {
    const f = (e: KeyboardEvent) => { if (e.key === 'Escape' && !yours) { if (viewRef.current === 'game') pause(); else if (viewRef.current === 'pause') goOn(); } };
    window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f);
  }, [goOn, pause, yours]);

  // The sky before stays under the new one while it comes in.
  const before = useRef(sky);
  useEffect(() => { const t = setTimeout(() => { before.current = sky; }, 1200); return () => clearTimeout(t); }, [sky]);

  const lv = levelOf(progress.xp);
  const target = run.current.target || (run.current.mode === 'free' ? progress.best : 0);
  const span = hud.stage + 1 < STAGES.length ? (hud.score - STAGES[hud.stage]) / (STAGES[hud.stage + 1] - STAGES[hud.stage]) : 1;
  const playing = view === 'game' || view === 'pause' || view === 'over';

  return (
    <main id="main-content" className={`${s.page} ${fontClass}`} data-tone={sky.tone} data-view={view} data-ready={ready || undefined}>
      <div className={s.under} style={before.current.style} aria-hidden="true" />
      <div key={sky.id} className={s.sky} style={sky.style} aria-hidden="true" />
      <h1 className="sr-only">Overlap, a game by Ledger Chat</h1>

      <aside className={s.side} data-at="left" aria-label="Missions">{ready && <><Level lv={lv} /><Missions progress={progress} /></>}</aside>

      <section className={s.play} aria-hidden={view !== 'game' || undefined} inert={view !== 'game' || undefined}>
        <header className={s.top} data-show={playing || undefined}>
          <button type="button" className={s.round} onClick={pause} aria-label="Pause" data-testid="play-pause"><Glyph k="pause" /></button>
          <div className={s.score}>
            <strong data-testid="play-score" aria-live="off">{n(hud.score)}</strong>
            <span className={s.stage}><i style={{ transform: `scaleX(${Math.max(0, Math.min(1, span))})` }} /></span>
            <small>{target > hud.score ? `${run.current.target ? 'To beat' : 'Best'} ${n(target)}` : target > 0 && hud.score > 0 ? (run.current.target ? 'You are ahead' : 'New best') : sky.label}</small>
          </div>
          <button type="button" className={s.next} onClick={() => game.current?.swap()} disabled={hud.swapped} aria-label={`Next: ${hud.next.kind === 'gold' ? 'gold tick' : NAMES[hud.next.size]}. Swap`} data-testid="play-swap">
            <Icon size={hud.next.size} kind={hud.next.kind} skin={progress.skin} /><span>Next</span>
          </button>
        </header>

        <div className={s.fit}>
          <div className={s.box} data-aim={aim ?? undefined}>
            <canvas ref={canvas} className={s.canvas} role="img" aria-label="The box where the bubbles fall. Move with the arrow keys, drop with the space bar, swap with the up arrow." data-testid="play-canvas" />
          </div>
        </div>

        <footer className={s.powers} data-show={playing || undefined}>
          {POWERS.map((k) => (
            <button key={k} type="button" data-on={aim === k || undefined} disabled={hud.powers[k] === 0} onClick={() => game.current?.power(k)} aria-pressed={k === 'shake' ? undefined : aim === k} aria-label={`${POWER_TEXT[k].name}, ${hud.powers[k]} left. ${POWER_TEXT[k].what}`} data-testid={`play-${k}`}>
              <Glyph k={k} /><span>{POWER_TEXT[k].name}</span><b key={hud.powers[k]} data-full={hud.powers[k] >= MAX_POWER || undefined}>{hud.powers[k]}</b>
            </button>
          ))}
          <span className={s.meter} role="img" aria-label="Fills with every merge. When it is full you win a power."><i style={{ transform: `scaleX(${hud.meter / METER})` }} /></span>
        </footer>
      </section>

      <aside className={s.side} data-at="right" aria-label="The conversation">{ready && <Chain progress={progress} />}</aside>

      <div className={s.toasts} role="status" aria-live="polite">
        {aim ? <p key={aim} className={s.toast}><strong>{POWER_TEXT[aim].name}</strong><span>{POWER_TEXT[aim].what}</span></p> : toast && <p key={toast.id} className={s.toast}><strong>{toast.title}</strong>{toast.text && <span>{toast.text}</span>}</p>}
      </div>

      {view === 'title' && (
        <section className={s.title} data-testid="play-title">
          <p className={s.brand}><Out href={fromChat ? '/chat' : '/'}>Ledger Chat</Out><SoundButton on={progress.sound} onClick={toggleSound} /></p>
          <div className={s.name} aria-hidden="true">Overlap</div>
          <p className={s.lead}>Two equal bubbles that touch become the next one.</p>
          <div className={s.panel}>
            {challenge && <p className={s.dare}><strong>{n(challenge.score)} to beat</strong><span>Someone sent you this game. You get the same bubbles.</span></p>}
            {challenge
              ? <button type="button" className={s.go} onClick={() => begin('challenge', challenge.seed, challenge.score)} disabled={!ready} data-testid="play-challenge">Accept the challenge</button>
              : resume
                ? <button type="button" className={s.go} onClick={goOn} data-testid="play-resume">Continue, {n(resume.state.score)} points</button>
                : <button type="button" className={s.go} onClick={free} disabled={!ready} data-testid="play-start">Play</button>}
            {(challenge || resume) && <button type="button" className={s.alt} onClick={free} data-testid="play-new">New game</button>}
            <div className={s.pair}>
              {progress.daily.day === day
                ? <p className={s.today}><strong>Today: {n(progress.daily.score)}</strong><span>{progress.daily.streak > 1 ? `${progress.daily.streak} days in a row` : 'A new one tomorrow'}</span></p>
                : <button type="button" className={s.alt} onClick={() => begin('daily', daySeed(day))} disabled={!ready} data-testid="play-daily">Today&rsquo;s game</button>}
              <button type="button" className={s.alt} onClick={() => setYours(true)} data-testid="play-prizes">Prizes <b>{wonCount(progress)}/{SKIES.length + PLAY_THEMES.length + Object.keys(SKIN_LEVELS).length - 1}</b></button>
            </div>
            <button type="button" className={s.open} onClick={() => setYours(true)} aria-label="Missions and prizes" data-testid="play-yours"><Level lv={lv} /></button>
          </div>
          <p className={s.small}>Free, no ads, nothing to buy. Your progress stays on this device.</p>
        </section>
      )}

      {view === 'pause' && (
        <Card label="Paused">
          <h2>Paused</h2>
          <p className={s.lean}>{n(hud.score)} points. It is saved: you can close this and go on later.</p>
          <button type="button" className={s.go} onClick={goOn} autoFocus data-testid="play-go-on">Go on</button>
          <Missions progress={progress} />
          <div className={s.pair}><button type="button" className={s.alt} onClick={leave} data-testid="play-leave">Leave</button><SoundButton on={progress.sound} onClick={toggleSound} wide /></div>
        </Card>
      )}

      {view === 'over' && ending && (
        <Over ending={ending} progress={progress} mode={run.current.mode} day={run.current.day} target={run.current.target} state={game.current!.s} shot={shot}
          onAgain={() => (run.current.mode === 'challenge' ? begin('challenge', game.current!.s.seed, run.current.target) : free())} onHome={leave} onYours={() => setYours(true)} say={say} />
      )}

      {yours && <Yours progress={progress} onWear={wear} onClose={() => setYours(false)} />}
    </main>
  );
}

const wonCount = (p: Progress): number => SKIES.filter((id) => ownsSky(p, id)).length + PLAY_THEMES.filter((t) => ownsTheme(p, t.id)).length + (Object.keys(SKIN_LEVELS) as Skin[]).filter((k) => k !== 'classic' && SKIN_LEVELS[k] <= levelOf(p.xp).level).length;

function SoundButton({ on, onClick, wide }: { on: boolean; onClick: () => void; wide?: boolean }) {
  return <button type="button" className={wide ? s.alt : s.round} onClick={onClick} aria-pressed={on} aria-label="Sound" data-testid="play-sound"><Glyph k={on ? 'sound' : 'mute'} />{wide && <span>{on ? 'Sound on' : 'Sound off'}</span>}</button>;
}

function Card({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className={s.veil}><section className={s.card} role="dialog" aria-modal="true" aria-label={label}>{children}</section></div>;
}

function rewardText(r: Reward): { name: string; where: string } {
  if (r.kind === 'sky') return { name: skyOf(r.id).label, where: 'Wallpaper for your chats' };
  if (r.kind === 'theme') return { name: themeOf(r.id).label, where: 'Theme for your chats' };
  if (r.kind === 'skin') return { name: `${SKIN_NAMES[r.id as Skin]} bubbles`, where: 'For the game' };
  return { name: `One more ${POWER_TEXT[r.id as Power].name}`, where: 'At the start of every game' };
}

function Level({ lv }: { lv: ReturnType<typeof levelOf> }) {
  const next = nextReward(lv.level);
  return (
    <div className={s.level}>
      <p><strong>Level {lv.level}</strong><span>{lv.have} / {lv.need}</span></p>
      <span className={s.bar}><i style={{ transform: `scaleX(${lv.have / lv.need})` }} /></span>
      {next && <small>Level {next.level}: {rewardText(next).name}, {rewardText(next).where.toLowerCase()}</small>}
    </div>
  );
}

function Missions({ progress }: { progress: Progress }) {
  return (
    <ul className={s.missions} aria-label="Missions">
      {progress.missions.map((m) => { const k = MISSIONS[m.id]; return (
        <li key={m.id}><span>{k.text}</span><b>{k.goal > 1 ? `${n(Math.min(m.have, k.goal))} / ${n(k.goal)}` : `${k.xp} XP`}</b><i style={{ transform: `scaleX(${Math.min(1, m.have / k.goal)})` }} /></li>
      ); })}
    </ul>
  );
}

function Chain({ progress }: { progress: Progress }) {
  return (
    <ol className={s.chain}>
      {NAMES.map((name, i) => { const known = i <= Math.max(4, progress.biggest); return <li key={name} data-known={known || undefined}><Icon size={i} skin={progress.skin} /><span>{known ? name : '?'}</span></li>; })}
    </ol>
  );
}

function RewardArt({ r }: { r: Reward }) {
  if (r.kind === 'sky') return <span className={s.art} style={skyOf(r.id).style} />;
  if (r.kind === 'theme') { const t = themeOf(r.id); return <span className={s.art} style={{ backgroundColor: t.canvas }}><i style={{ background: t.received }} /><i style={{ background: t.accent }} /></span>; }
  if (r.kind === 'skin') return <span className={s.art}><Icon size={5} skin={r.id as Skin} /></span>;
  return <span className={s.art}><Glyph k={r.id as Power} /></span>;
}

/** Counts up to a number, unless the person prefers less motion. */
function useCount(to: number, ms = 900): number {
  const [v, setV] = useState(0);
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { setV(to); return; }
    let id = 0; const t0 = performance.now();
    const f = (t: number) => { const k = Math.min(1, (t - t0) / ms); setV(Math.round(to * (1 - (1 - k) ** 3))); if (k < 1) id = requestAnimationFrame(f); };
    id = requestAnimationFrame(f); return () => cancelAnimationFrame(id);
  }, [to, ms]);
  return v;
}

function Over({ ending, progress, mode, day, target, state, shot, onAgain, onHome, onYours, say }: {
  ending: Ending; progress: Progress; mode: Mode; day: number; target: number; state: State; shot: React.RefObject<Blob | null>; onAgain: () => void; onHome: () => void; onYours: () => void; say: (a: string, b?: string) => void;
}) {
  const shown = useCount(ending.score);
  const a = levelOf(ending.before), b = levelOf(ending.after);
  const head = mode === 'challenge' ? (ending.score > target ? 'You beat it' : `${n(target - ending.score)} short`) : mode === 'daily' ? `Game ${day}` : ending.best ? 'New best' : progress.best > ending.score && progress.best - ending.score < progress.best * 0.25 ? `${n(progress.best - ending.score)} from your best` : 'Conversation over';
  const chat = ending.rewards.filter((r) => r.kind === 'sky' || r.kind === 'theme');
  const text = shareText({ mode, day, score: ending.score, biggest: state.biggest, target });
  const url = mode === 'daily' ? PLAY_URL : challengeUrl({ seed: state.seed, score: ending.score });
  const share = async () => {
    const files = shot.current ? [new File([shot.current], 'overlap.png', { type: 'image/png' })] : [];
    try {
      if (navigator.share) { await navigator.share(files.length && navigator.canShare?.({ files }) ? { text: `${text}\n${url}`, files } : { text, url }); return; }
    } catch (e) { if (e instanceof Error && e.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(`${text}\n${url}`); say('Copied', 'Paste it in a chat.'); } catch { say('Could not copy it'); }
  };
  return (
    <Card label="End of the game">
      <p className={s.kicker}>{head}</p>
      <h2 className={s.final} data-testid="play-final">{n(shown)}</h2>
      <div className={s.made}><Icon size={state.biggest} skin={progress.skin} /><p>You got to <strong>{NAMES[state.biggest]}</strong><span>{state.biggest < TOP ? `Next: ${NAMES[state.biggest + 1]}` : 'All the way'}{state.bestChain > 2 ? `. Best chain x${state.bestChain}` : ''}</span></p></div>
      <button type="button" className={s.go} onClick={onAgain} autoFocus data-testid="play-again">{mode === 'challenge' ? 'Try again' : 'Play again'}</button>
      <button type="button" className={s.alt} onClick={share} data-testid="play-share">{mode === 'daily' ? 'Share' : 'Challenge a friend'}</button>

      <div className={s.level}>
        <p><strong>Level {b.level}</strong><span>+{ending.xp} XP</span></p>
        <span className={s.bar}><i key={b.level} data-from="" style={{ '--from': b.level > a.level ? 0 : a.have / a.need, transform: `scaleX(${b.have / b.need})` } as React.CSSProperties} /></span>
      </div>
      {ending.rewards.length > 0 && <ul className={s.won} aria-label="You have won">{ending.rewards.map((r) => { const t = rewardText(r); return <li key={r.kind + r.id + (r.level ?? '')}><RewardArt r={r} /><strong>{t.name}</strong><span>{t.where}</span></li>; })}</ul>}
      {chat.length > 0 && <Out className={s.alt} href={`/chat?appearance=${chat[0].kind === 'sky' ? 'wallpaper' : 'theme'}`}>{chat.length > 1 ? 'Use them in Ledger Chat' : 'Use it in Ledger Chat'}</Out>}
      {ending.missions.map((m) => <p key={m.text} className={s.done}><span>{m.text}</span><b>+{m.xp} XP</b></p>)}
      {ending.streak > 1 && <p className={s.done}><span>{ending.streak} days in a row</span><b>+{Math.min(7, ending.streak) * 10} XP</b></p>}
      <div className={s.pair}><button type="button" className={s.line} onClick={onYours}>Missions and prizes</button><button type="button" className={s.line} onClick={onHome} data-testid="play-home">Back to the start</button></div>
    </Card>
  );
}

function Yours({ progress, onWear, onClose }: { progress: Progress; onWear: (k: Skin) => void; onClose: () => void }) {
  const level = levelOf(progress.xp).level;
  const skins = useMemo(() => Object.keys(SKIN_LEVELS) as Skin[], []);
  useEffect(() => { const f = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); }; window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f); }, [onClose]);
  return (
    <Card label="Missions and prizes">
      <div className={s.head}><h2>Missions and prizes</h2><button type="button" className={s.close} onClick={onClose} autoFocus data-testid="play-close">Close</button></div>
      <Level lv={levelOf(progress.xp)} />
      <Missions progress={progress} />
      <h3>Wallpapers for your chats</h3>
      <p className={s.lean}>Reach a stage and its sky is yours.</p>
      <ul className={s.grid}>{SKIES.map((id, i) => { const own = ownsSky(progress, id); return <li key={id} data-own={own || undefined}><span className={s.tall} style={skyOf(id).style} /><strong>{skyOf(id).label}</strong><small>{own ? 'Yours' : `${n(STAGES[i])} points`}</small></li>; })}</ul>
      <h3>Themes for your chats</h3>
      <ul className={s.grid} data-n="5">{PLAY_THEMES.map((t) => { const own = ownsTheme(progress, t.id); return <li key={t.id} data-own={own || undefined}><RewardArt r={{ kind: 'theme', id: t.id }} /><strong>{t.label}</strong><small>{own ? 'Yours' : `Level ${THEME_LEVELS[t.id]}`}</small></li>; })}</ul>
      <Out className={s.alt} href="/chat?appearance=wallpaper">Open them in Ledger Chat</Out>
      <h3>Bubbles in the game</h3>
      <ul className={s.grid} data-n="3">{skins.map((k) => { const own = SKIN_LEVELS[k] <= level; return <li key={k} data-own={own || undefined}><button type="button" disabled={!own} aria-pressed={progress.skin === k} onClick={() => onWear(k)} data-testid={`play-skin-${k}`}><span className={s.art}><Icon size={5} skin={k} /></span><strong>{SKIN_NAMES[k]}</strong><small>{!own ? `Level ${SKIN_LEVELS[k]}` : progress.skin === k ? 'In use' : 'Use'}</small></button></li>; })}</ul>
      <h3>The conversation</h3>
      <ul className={s.grid}>{NAMES.map((name, i) => { const own = progress.made[i] > 0 || i < 5; return <li key={name} data-own={own || undefined}><Icon size={i} skin={progress.skin} className={s.big} /><strong>{own ? name : '?'}</strong><small>{progress.made[i] ? `${n(progress.made[i])} made` : 'Not yet'}</small></li>; })}</ul>
    </Card>
  );
}

/** The end of a game as a picture: the sky it reached, the box as it was, and the score. */
async function picture(g: Game, st: State): Promise<Blob | null> {
  const sky = skyOf(SKIES[st.stage]), w = 1080, h = 1350;
  const src = /url\("(.+)"\)/.exec(String(sky.style.backgroundImage ?? ''))?.[1];
  const img = new Image();
  // The SVG has no size of its own; Firefox needs one to draw it.
  if (src) { img.src = src.replace("viewBox='0 0 400 800'", "width='1080' height='2160' viewBox='0 0 400 800'"); await img.decode().catch(() => {}); }
  await document.fonts?.ready;
  const dark = sky.tone === 'dark', ink = dark ? '#ffffff' : '#15171c';
  return g.snapshot((c, box) => {
    const font = getComputedStyle(box).fontFamily;
    c.fillStyle = String(sky.style.backgroundColor); c.fillRect(0, 0, w, h);
    if (img.naturalWidth) c.drawImage(img, 0, (h - w * 2) * 0.22, w, w * 2);
    const bh = 960, bw = Math.round((bh * box.width) / box.height), x = Math.round((w - bw) / 2), y = 300;
    c.fillStyle = dark ? 'rgba(255,255,255,.09)' : 'rgba(255,255,255,.42)'; c.beginPath(); c.roundRect(x - 14, y - 14, bw + 28, bh + 28, 40); c.fill();
    c.drawImage(box, x, y, bw, bh);
    c.fillStyle = ink; c.textBaseline = 'alphabetic'; c.textAlign = 'left'; c.font = `900 150px ${font}`; c.fillText(n(st.score), 70, 190);
    c.font = `700 44px ${font}`; c.fillText(`Overlap. I got to ${NAMES[st.biggest]}.`, 74, 252);
    c.textAlign = 'center'; c.font = `700 36px ${font}`; c.fillText('ledgerchat.org/play', w / 2, h - 30);
  }, w, h);
}
