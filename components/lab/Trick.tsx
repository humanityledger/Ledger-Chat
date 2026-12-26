'use client';
/** How a phone reads a box without either server knowing which: eight boxes, two lists, two answers, and what is left. */
import React, { useEffect, useState } from 'react';
import { useT } from '@/lib/i18n/client';
import { answerTo, askFor, DRAWINGS, inTrickList, over, type Drawing, type List } from '@/lib/blind/trick';
import s from './lab.module.css';

/** One lone path: a square at a time would show hairlines between them. */
const squares = (ink: Drawing) => Array.from(ink).flatMap((row, y) => Array.from({ length: 8 }, (_, x) => ((row >> (7 - x)) & 1 ? `M${x} ${y}h1v1h-1z` : ''))).join('');
function Picture({ ink, label }: { ink: Drawing; label?: string }) {
  return <svg className={s.picture} viewBox="0 0 8 8" shapeRendering="crispEdges" {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}><path d={squares(ink)} /></svg>;
}

export function Trick() {
  const t = useT();
  const [box, setBox] = useState(0);
  const [lists, setLists] = useState<[List, List] | null>(null);
  // The coins are tossed in the browser: the server that draws the page would toss others.
  useEffect(() => { setLists(askFor(0)); }, []);
  const pick = (i: number) => { setBox(i); setLists(askFor(i)); };
  const answers = lists?.map(answerTo) as [Drawing, Drawing] | undefined;
  const wanted = t(DRAWINGS[box].name);

  return (
    <section className={s.block} aria-labelledby="lab-trick">
      <h2 id="lab-trick" className={`brand-display ${s.h2}`}>{t('First, the trick with eight boxes')}</h2>
      <p className={s.text}>{t('There is a drawing in each box. Choose the one you want: your phone will get it, and neither of the two servers will know which one it was.')}</p>
      <div className={s.shelf} role="group" aria-label={t('The eight boxes')}>
        {DRAWINGS.map((d, i) => (
          <button key={d.name} type="button" className={s.box} aria-pressed={i === box} aria-label={t(d.name)} onClick={() => pick(i)} data-testid="lab-box"><Picture ink={d.ink} /></button>
        ))}
      </div>
      <ol className={s.steps}>
        <li>
          <h3>{t('Your phone tosses eight coins')}</h3>
          <p>{t('Each coin puts a box in the list of server 1 or leaves it out. Server 2 gets the same list with one change: the box you want.')}</p>
          <div className={s.coins}>
            {[0, 1].map((n) => (
              <div key={n} className={s.coinRow} role="img" data-testid="lab-list" data-list={lists?.[n]}
                aria-label={t('List for server {n}: {boxes}', { n: n + 1, boxes: lists ? DRAWINGS.filter((_, i) => inTrickList(lists[n], i)).map((d) => t(d.name)).join(', ') || t('no box') : '…' })}>
                <span>{n + 1}</span>
                {DRAWINGS.map((d, i) => <i key={d.name} data-in={!!lists && inTrickList(lists[n], i)} data-differs={i === box}><Picture ink={d.ink} /></i>)}
              </div>
            ))}
          </div>
        </li>
        <li>
          <h3>{t('Each server mixes the boxes of its list')}</h3>
          <p>{t('It lays the drawings one over another. Where two ink squares meet, they cancel. What it sends back almost never looks like anything.')}</p>
          <div className={s.answers}>
            {[0, 1].map((n) => <figure key={n}>{answers ? <Picture ink={answers[n]} label={t('What server {n} sends back', { n: n + 1 })} /> : <span className={s.picture} />}<figcaption>{t('Server {n}', { n: n + 1 })}</figcaption></figure>)}
          </div>
        </li>
        <li>
          <h3>{t('Your phone lays one answer over the other')}</h3>
          <p>{t('Everything that was in both lists cancels. Only the box that was in one of them is left: yours.')}</p>
          <figure className={s.result}>
            {answers ? <span data-testid="lab-result" data-ink={Array.from(over(...answers)).join()}><Picture ink={over(...answers)} label={wanted} /></span> : null}
            <figcaption><span role="status">{answers ? wanted : ' '}</span></figcaption>
          </figure>
        </li>
      </ol>
      <div className={s.row}>
        <button type="button" className={s.quiet} onClick={() => setLists(askFor(box))} data-testid="lab-coins">{t('Toss the coins again')}</button>
        <p className={s.small}>{t('Other lists, other answers, the same drawing. Each server only sees coins: its list would be just as likely if you wanted any other box.')}</p>
      </div>
    </section>
  );
}
