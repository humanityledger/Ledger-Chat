'use client';
/**
 * /lab: the blind mailboxes, working, inside one page (docs/research/BLIND_MAILBOXES.md). The trick with eight boxes, two phones
 * that talk, what each of the two servers receives, a game in which the visitor is the server, who sees what, the hours
 * (docs/research/WAKEUP_PRIVACY.md), what this does not hide, the same between two real phones, and the usual questions. Always in English (fixedLocale in lib/i18n/locales.ts).
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useT } from '@/lib/i18n/client';
import { DemoRoom, ServerGame, SUSPECTS, autoplay, type Glass } from '@/lib/blind/demo';
import { ROUND_MS } from '@/lib/blind/params';
import { Between } from './Between';
import { Contents, Legend, Questions, WhoSees } from './Explain';
import { Grid } from './Grid';
import { Thread, type Line } from './Thread';
import { Trick } from './Trick';
import { Wakeups } from './Wakeups';
import s from './lab.module.css';

const LETTERS = 'ABCDE';
const PAPER = 'https://github.com/humanityledger/Ledger-Chat/blob/main/docs/research/BLIND_MAILBOXES.md';
const percent = (x: number) => `${Math.round(x * 100)}%`;

function Demo() {
  const t = useT();
  const room = useRef<DemoRoom | null>(null);
  const [lines, setLines] = useState<[Line[], Line[]]>([[], []]);
  const [glass, setGlass] = useState<Glass | null>(null);
  const [secret, setSecret] = useState(false);

  useEffect(() => {
    let gone = false, timer: ReturnType<typeof setTimeout> | undefined;
    const add = (who: 0 | 1, change: (l: Line[]) => Line[]) => setLines((x) => (who === 0 ? [change(x[0]), x[1]] : [x[0], change(x[1])]));
    const r = new DemoRoom((who, e) => {
      if (e.type === 'text') add(who, (l) => [...l, { id: `in${l.length}`, text: e.text, mine: false }]);
      if (e.type === 'confirmed') add(who, (l) => l.map((x) => (x.id === `out${e.id}` ? { ...x, sent: true } : x)));
    });
    const turn = async () => {
      // A page nobody is looking at does not spend battery. A real phone cannot do this without showing that it left.
      if (!document.hidden) { const g = await r.turn(); if (gone) return; setGlass(g); }
      timer = setTimeout(() => { void turn(); }, ROUND_MS);
    };
    void r.open().then(() => { if (gone) return; room.current = r; void turn(); });
    return () => { gone = true; clearTimeout(timer); };
  }, []);

  const say = useCallback((who: 0 | 1, text: string) => {
    const id = room.current?.say(who, text);
    if (!id) return;
    setLines((x) => { const l = [...x[who], { id: `out${id}`, text, mine: true, sent: false }]; return who === 0 ? [l, x[1]] : [x[0], l]; });
  }, []);

  const marks = secret && room.current ? [{ box: room.current.box, lit: true }] : [];
  return (
    <section className={s.block} aria-labelledby="lab-demo">
      <h2 id="lab-demo" className={`brand-display ${s.h2}`}>{t('Write, and look at what the servers receive')}</h2>
      <div className={s.pair}>
        <Thread title={t('Your phone')} lines={lines[0]} onSay={(x) => say(0, x)} testId="lab-you" />
        <Thread title={t('The other phone')} lines={lines[1]} onSay={(x) => say(1, x)} testId="lab-other" />
      </div>
      <p className={s.text}>{t('Your phone reads the box where the other person leaves messages, without saying which one it is. It asks two servers for half of the boxes, at random. The two lists differ in one box only.')}</p>
      <div className={s.lists}>
        <figure className={s.server}>
          <figcaption className="brand-label">{t('What server 1 gets from you')}</figcaption>
          <Grid list={glass?.one ?? null} marks={marks} label={t('A random list of boxes')} />
        </figure>
        <figure className={s.server}>
          <figcaption className="brand-label">{t('What server 2 gets from you')}</figcaption>
          <Grid list={glass?.two ?? null} marks={marks} label={t('A random list of boxes')} />
        </figure>
      </div>
      <Legend />
      {secret ? <p className={s.text} role="status" data-testid="lab-secret-why">{t('The lit box is in one list and not in the other. That is the one your phone reads: where the other person leaves messages for you.')}</p> : null}
      <div className={s.row}>
        <button type="button" className={`brand-ink ${s.button}`} aria-pressed={secret} onClick={() => setSecret((v) => !v)} data-testid="lab-secret">
          {secret ? t('Hide it again') : t('Show what only your phone knows')}
        </button>
        <p className={s.small} data-testid="lab-round">
          {glass ? t('Round {round}. Eight phones, {bytes} bytes each: the ones that talk and the silent ones, the same.', { round: glass.round, bytes: glass.sent[0] }) : t('Opening the boxes')}
        </p>
      </div>
    </section>
  );
}

function Game() {
  const t = useT();
  const [game, setGame] = useState<ServerGame | null>(null);
  const [, redraw] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [both, setBoth] = useState(false);
  const [tally, setTally] = useState({ right: 0, played: 0 });
  const [auto, setAuto] = useState<{ done: number; right: number } | null>(null);

  useEffect(() => { setGame(new ServerGame()); }, []);
  useEffect(() => {
    if (!game || picked !== null) return;
    const id = setInterval(() => { if (!document.hidden) { game.next(); redraw((n) => n + 1); } }, 1000);
    return () => clearInterval(id);
  }, [game, picked]);

  const again = () => { setPicked(null); setBoth(false); setGame(new ServerGame()); };
  const pick = (i: number) => {
    if (!game || picked !== null) return;
    setPicked(i);
    if (!both) setTally((x) => ({ right: x.right + (game.guess(i) ? 1 : 0), played: x.played + 1 }));
  };
  const thousand = () => {
    let done = 0, right = 0;
    const some = () => { right += autoplay(25); done += 25; setAuto({ done, right }); if (done < 1000) setTimeout(some, 0); };
    setAuto({ done: 0, right: 0 });
    setTimeout(some, 0);
  };
  const marks = game ? game.boxes.map((box, i) => ({ box, name: LETTERS[i], lit: (picked !== null || both) && i === game.answer })) : [];

  return (
    <section className={s.block} aria-labelledby="lab-game">
      <h2 id="lab-game" className={`brand-display ${s.h2}`}>{t('Now you are the server')}</h2>
      <p className={s.text}>{t('Someone is talking to one of these five people. Every second you receive another list. Who is it?')}</p>
      <p className={s.text}>{t('Each letter marks the box of one person. Everyone shows up in about half of the lists, including the right one: that is why counting does not help.')}</p>
      <div className={s.pair}>
        <figure className={s.server}>
          <figcaption className="brand-label">{t('What you receive')}</figcaption>
          <Grid list={game?.one ?? null} marks={marks} label={t('A random list of boxes')} />
          <Legend letters />
        </figure>
        <div className={s.side}>
          <div className={s.suspects} role="group" aria-label={t('The five people')}>
            {Array.from({ length: SUSPECTS }, (_, i) => (
              <button key={i} type="button" className={s.suspect} disabled={picked !== null} data-state={picked === null ? undefined : i === game?.answer ? 'right' : i === picked ? 'wrong' : undefined} onClick={() => pick(i)} data-testid="lab-suspect">
                <b>{LETTERS[i]}</b>
                <span>{game ? t('in {n} of {total} lists', { n: game.counts[i], total: game.rounds }) : ' '}</span>
              </button>
            ))}
          </div>
          <p className={s.verdict} role="status" data-testid="lab-verdict">
            {picked === null ? (both ? t('With both servers there is no secret: the lists differ in the box of {letter}.', { letter: LETTERS[game?.answer ?? 0] }) : ' ')
              : game?.guess(picked) ? t('Right. Luck does that once in five.') : t('No, it was {letter}.', { letter: LETTERS[game?.answer ?? 0] })}
          </p>
          <p className={s.small} data-testid="lab-tally">{t('You: {right} of {played}. By luck: 1 of every 5.', { right: tally.right, played: tally.played })}</p>
          <div className={s.row}>
            {picked !== null || both ? <button type="button" className={`brand-ink ${s.button}`} onClick={again} data-testid="lab-again">{t('Another one')}</button>
              : <button type="button" className={`brand-ink ${s.button}`} onClick={() => setBoth(true)} data-testid="lab-both">{t('Give me the other server too')}</button>}
            <button type="button" className={s.quiet} onClick={thousand} disabled={!!auto && auto.done < 1000} data-testid="lab-auto">{t('Let a computer play 1,000 times')}</button>
          </div>
          {auto ? <p className={s.small} data-testid="lab-auto-result">{t('The computer: {share} right in {done} games. By luck: 20%.', { share: auto.done ? percent(auto.right / auto.done) : '…', done: auto.done })}</p> : null}
        </div>
      </div>
    </section>
  );
}

export function BlindLab() {
  const t = useT();
  return (
    <div className={s.ground}><main id="main-content" className={s.page}>
      <header className={s.top}>
        {/* A whole page load: this tree has no shell to navigate within. */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a href="/" className={s.home}>Ledger Chat</a>
        <span className="brand-label">{t('Laboratory')}</span>
      </header>
      <h1 className={`brand-display ${s.h1}`}>{t('Can a chat hide who talks to whom?')}</h1>
      <p className={s.lead}>{t('Encryption hides what you say. The server still sees who you say it to. Here we try to hide that too, even from ourselves.')}</p>
      <p className={s.notice}>{t('This is an experiment. The chats of Ledger Chat do not work this way yet, and nobody outside has reviewed it.')}</p>
      <Contents />
      <Trick />
      <Demo />
      <Game />
      <WhoSees />
      <Wakeups />
      <section className={s.block} aria-labelledby="lab-limits">
        <h2 id="lab-limits" className={`brand-display ${s.h2}`}>{t('What it does not hide')}</h2>
        <ul className={s.limits}>
          <li>{t('If the two servers share what they see, they know who talks to whom, though not what is said. They must belong to two organisations with nothing in common. We have only one.')}</li>
          <li>{t('When your phone is connected. In our first simulation, coincidences in connection times gave away most pairs within a day. The timetable above would close most of that hole, and it is only a simulation too.')}</li>
          <li>{t('That you use it, and your network address.')}</li>
          <li>{t('It does not work with the application closed: the timetable is not built, and nothing here has been measured on real phones.')}</li>
        </ul>
        <a className={`brand-link ${s.paper}`} href={PAPER} target="_blank" rel="noreferrer">{t('How it works, what we measured and where it comes from')}</a>
      </section>
      <Between />
      <Questions />
    </main></div>
  );
}
