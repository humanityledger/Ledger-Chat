'use client';
/**
 * The same between two real phones, through two servers on the network (`npm run blind:server`). The invitation goes from one
 * phone to the other, on the screen or in a link whose secret part no browser sends; the answer is a number said aloud. Nothing
 * is stored: closing the page ends the conversation.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import QRCode from 'react-qr-code';
import { useT } from '@/lib/i18n/client';
import { BlindClient } from '@/lib/blind/client';
import { packInvite, readInvite, type Invite } from '@/lib/blind/invite';
import { doorAt } from '@/lib/blind/wire';
import { Thread, type Line } from './Thread';
import s from './lab.module.css';

const ONE = process.env.NEXT_PUBLIC_BLIND_MAILBOX_A ?? '';
const TWO = process.env.NEXT_PUBLIC_BLIND_MAILBOX_B ?? '';
/** Who runs the second server, if it is not us. Empty: both are ours, and the page says so. */
const OTHER = process.env.NEXT_PUBLIC_BLIND_MAILBOX_B_OPERATOR ?? '';
/** Rounds between writing a box and reading it, for the hall to reach the second server. */
const BEHIND = 2;

type View = 'idle' | 'opening' | 'invite' | 'number' | 'talk' | 'differs' | 'failed';

export function Between() {
  const t = useT();
  const [view, setView] = useState<View>('idle');
  const [invite, setInvite] = useState<Invite | null>(null);
  const [link, setLink] = useState('');
  const [mine, setMine] = useState(0);
  const [theirs, setTheirs] = useState('');
  const [here, setHere] = useState(false);
  const [copied, setCopied] = useState(false);
  const [lines, setLines] = useState<Line[]>([]);
  const phone = useRef<BlindClient | null>(null);
  const room = useRef(0);
  const stop = useRef<() => void>(() => {});

  useEffect(() => {
    // The part of a link after # stays in the browser. Out of the address bar as soon as it is read.
    const read = () => {
      const got = readInvite(window.location.hash);
      if (!got) return;
      window.history.replaceState(null, '', window.location.pathname);
      setInvite(got);
      document.getElementById('lab-between')?.scrollIntoView();
    };
    read();
    window.addEventListener('hashchange', read);
    return () => { window.removeEventListener('hashchange', read); stop.current(); };
  }, []);

  const start = useCallback(async (): Promise<number> => {
    const [lead, second] = [doorAt(ONE), doorAt(TWO)];
    const [clock, other] = await Promise.all([lead.clock(), second.clock()]);
    if (clock.role !== 'lead' || other.role !== 'second' || clock.bits !== other.bits) throw new Error('servers do not match');
    const p = new BlindClient(clock.bits, lead, second, (e) => {
      if (e.type === 'differs') setView('differs');
      if (e.type === 'here') setHere(e.here);
      if (e.type === 'text') { setView('talk'); setLines((l) => [...l, { id: `in${l.length}`, text: e.text, mine: false }]); }
      if (e.type === 'confirmed') setLines((l) => l.map((x) => (x.id === `out${e.id}` ? { ...x, sent: true } : x)));
    }, BEHIND);
    await p.join();
    phone.current = p;
    room.current = 2 ** clock.bits;
    const ahead = clock.round * clock.roundMs + clock.into - Date.now();
    let last = 0, timer: ReturnType<typeof setTimeout>;
    const turn = () => {
      const now = Date.now() + ahead, round = Math.floor(now / clock.roundMs);
      if (round > last) { last = round; void p.step(round); }
      // A third into the next round: the previous hall has reached the second server, and this one is still open.
      if (!p.stopped) timer = setTimeout(turn, (round + 1.33) * clock.roundMs - now);
    };
    turn();
    stop.current = () => { p.stopped = true; clearTimeout(timer); };
    return clock.round;
  }, []);

  const create = async () => {
    setView('opening');
    try {
      const round = await start(), secret = crypto.getRandomValues(new Uint8Array(32));
      const made: Invite = { secret, box: phone.current!.boxes[0], round };
      setInvite(made);
      setLink(`${window.location.origin}/lab#${packInvite(made)}`);
      setView('invite');
    } catch { stop.current(); setView('failed'); }
  };
  const accept = async () => {
    if (!invite) return;
    setView('opening');
    try {
      await start();
      phone.current!.talk(0, invite.secret, 'b', invite.box, invite.round);
      setMine(phone.current!.boxes[0]);
      setView('number');
    } catch { stop.current(); setView('failed'); }
  };
  const number = Number(theirs);
  const valid = /^\d{1,5}$/.test(theirs) && number < room.current && !phone.current?.boxes.includes(number);
  const join = (e: React.FormEvent) => {
    e.preventDefault();
    if (!invite || !valid || !phone.current) return;
    phone.current.talk(0, invite.secret, 'a', number, invite.round);
    setView('talk');
  };
  const say = (text: string) => { const id = phone.current?.say(0, text); if (id) setLines((l) => [...l, { id: `out${id}`, text, mine: true, sent: false }]); };

  const ready = !!ONE && !!TWO;
  return (
    <section className={s.block} aria-labelledby="lab-between">
      <h2 id="lab-between" className={`brand-display ${s.h2}`}>{t('Between two phones')}</h2>
      {!ready ? <p className={s.text} data-testid="lab-no-servers">{t('It is built, but not connected: it needs a second server run by another organisation. When there is one, it will be tried here.')}</p> : (
        <>
          <p className={s.notice} data-testid="lab-operators">
            {OTHER ? t('Server 1 is ours. Server 2 belongs to {operator}. Do not use it for real secrets: nobody outside has reviewed it.', { operator: OTHER })
              : t('Today both servers are ours, so we could know who talks to whom. It is only good for trying it.')}
          </p>
          {view === 'idle' && !invite ? <button type="button" className={`brand-ink ${s.button}`} onClick={() => { void create(); }} data-testid="lab-create">{t('Invite someone')}</button> : null}
          {view === 'idle' && invite ? <button type="button" className={`brand-ink ${s.button}`} onClick={() => { void accept(); }} data-testid="lab-accept">{t('Accept the invitation')}</button> : null}
          {view === 'opening' ? <p className={s.text} role="status">{t('Opening the boxes')}</p> : null}
          {view === 'invite' ? (
            <div className={s.pair}>
              <div className={s.qr} role="img" aria-label={t('The code of the invitation')}><QRCode value={link} level="M" size={512} fgColor="#141900" bgColor="#fff9f2" style={{ display: 'block', width: '100%', height: '100%' }} viewBox="0 0 512 512" /></div>
              <form className={s.side} onSubmit={join}>
                <p className={s.text}>{t('Let the other person scan it from your screen. The link carries the key: whoever sees it can read the conversation.')}</p>
                <button type="button" className={s.quiet} onClick={() => { void navigator.clipboard.writeText(link).then(() => setCopied(true)).catch(() => undefined); }}>{copied ? t('Copied') : t('Copy the link')}</button>
                <label className={s.field}><span>{t('The number on their screen')}</span>
                  <input value={theirs} onChange={(e) => setTheirs(e.target.value.trim())} inputMode="numeric" autoComplete="off" data-testid="lab-number" /></label>
                <button type="submit" className={`brand-ink ${s.button}`} disabled={!valid}>{t('Start')}</button>
              </form>
            </div>
          ) : null}
          {view === 'number' ? (
            <div>
              <p className={s.text}>{t('Tell the other person this number, aloud:')}</p>
              <p className={`brand-display ${s.number}`} data-testid="lab-my-number">{mine}</p>
            </div>
          ) : null}
          {view === 'talk' || view === 'number' ? <Thread title={t('The conversation')} note={here ? t('The other phone is here') : t('Waiting for the other phone')} lines={lines} onSay={say} testId="lab-talk" /> : null}
          {view === 'differs' ? <p className={s.notice} role="alert">{t('The two servers do not say the same. One of them is failing or lying, and your phone has stopped.')}</p> : null}
          {view === 'failed' ? <p className={s.notice} role="alert">{t('The servers do not answer. Try again in a while.')}</p> : null}
        </>
      )}
    </section>
  );
}
