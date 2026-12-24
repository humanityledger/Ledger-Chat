'use client';
/** What helps to read /lab: where things are, what the squares mean, who sees what, how much the hours give away, and the usual questions. */
import React from 'react';
import { useT } from '@/lib/i18n/client';
import s from './lab.module.css';

export function Contents() {
  const t = useT();
  const parts: [string, string][] = [['lab-trick', t('The trick')], ['lab-demo', t('Try it')], ['lab-game', t('Be the server')], ['lab-who', t('Who sees what')], ['lab-limits', t('What it does not hide')], ['lab-questions', t('Questions')]];
  return (
    <nav className={s.contents} aria-label={t('On this page')}>
      <ol>{parts.map(([id, name]) => <li key={id}><a className="brand-link" href={`#${id}`}>{name}</a></li>)}</ol>
    </nav>
  );
}

/** The two squares of a grid, in words. */
export function Legend({ letters = false }: { letters?: boolean }) {
  const t = useT();
  return (
    <ul className={s.legend}>
      <li><i data-in="true">{letters ? 'A' : ''}</i>{letters ? t('The box of A is in this list') : t('In the list')}</li>
      <li><i data-in="false">{letters ? 'A' : ''}</i>{letters ? t('It is not') : t('Not in the list')}</li>
    </ul>
  );
}

/** docs/research/BLIND_MAILBOXES.md, section 3, and the XMTP row of docs/security/THREAT_MODEL.md. */
export const WHO_SEES: readonly { what: string; sees: readonly [today: boolean, one: boolean, both: boolean] }[] = [
  { what: 'What you say', sees: [false, false, false] },
  { what: 'Who you talk to', sees: [true, false, true] },
  { what: 'When you are connected', sees: [true, true, true] },
  { what: 'Your network address', sees: [true, true, true] },
];

export function WhoSees() {
  const t = useT();
  return (
    <section className={s.block} aria-labelledby="lab-who">
      <h2 id="lab-who" className={`brand-display ${s.h2}`}>{t('Who sees what')}</h2>
      <p className={s.text}>{t('One line changes, and only while the two servers do not share what they see.')}</p>
      <table className={s.table}>
        <thead><tr><td /><th scope="col">{t('Our chats today')}</th><th scope="col">{t('Here, one server')}</th><th scope="col">{t('Here, both together')}</th></tr></thead>
        <tbody>
          {WHO_SEES.map(({ what, sees }) => (
            <tr key={what}><th scope="row">{t(what)}</th>
              {sees.map((seen, i) => <td key={i} data-seen={seen} data-lit={what === 'Who you talk to' && i === 1 ? true : undefined}>{seen ? t('Sees it') : t('Hidden')}</td>)}</tr>
          ))}
        </tbody>
      </table>
      <p className={s.small}>{t('Our chats today: the network that carries them, XMTP. Here: the design of this page, with two real servers.')}</p>
    </section>
  );
}

/** Section 5 of the same document: the share of pairs found by whoever only watches connection times. */
export const HOURS: readonly { days: number; found: number }[] = [{ days: 1, found: 81.9 }, { days: 3, found: 99.7 }, { days: 7, found: 100 }];

export function Hours() {
  const t = useT();
  return (
    <figure className={s.hours}>
      <figcaption className="brand-label">{t('Simulation: pairs found by watching only the hours')}</figcaption>
      <dl>
        {HOURS.map(({ days, found }) => (
          <div key={days}><dt>{days === 1 ? t('1 day') : t('{n} days', { n: days })}</dt><dd><i style={{ width: `${found}%` }} aria-hidden /></dd><dd>{found}%</dd></div>
        ))}
      </dl>
      <p className={s.small}>{t('By luck it would be 1.6%, and it stays there if every phone is always connected. 64 imaginary people who open the application six times a day: the numbers of the model are ours, not measured on people.')}</p>
    </figure>
  );
}

export function Questions() {
  const t = useT();
  const all: [string, string][] = [
    [t('Are my chats in Ledger Chat sent like this?'), t('Not yet. Today our chats hide what you say, not who you say it to. This page is where we try the next step in the open.')],
    [t('Does what I write here leave my browser?'), t('Not in the two phones of this page: the servers and the eight phones run inside it, and nothing is stored. Only the part between two real phones needs servers on the network.')],
    [t('Why two servers and not one?'), t('With one, the simple way to hide which box you read is to download them all, every two seconds. With two, each gets a question that means nothing alone, and the answers are small.')],
    [t('Why does my phone send something when I say nothing?'), t('Because silence would give you away. Every phone sends the same amount in every round, with a message or without one.')],
    [t('Did you invent this?'), t('No. The techniques were published by researchers, and the document linked on this page names them. What we are trying is to bring them to an everyday chat.')],
    [t('What is missing before people can rely on it?'), t('An independent organisation for the second server, a review by cryptographers from outside, a way to hide the hours without spending the battery, and notifications that do not say who wrote to whom.')],
  ];
  return (
    <section className={s.block} aria-labelledby="lab-questions">
      <h2 id="lab-questions" className={`brand-display ${s.h2}`}>{t('Questions')}</h2>
      <div className={s.questions}>{all.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}</div>
    </section>
  );
}
