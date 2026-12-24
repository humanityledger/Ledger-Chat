'use client';
/** What an answer proposes, as cards: a date, an e-mail, something to remember. Nothing happens until a button is pressed (lib/assistant/actions.ts). */
import React, { useState } from 'react';
import { calendarFile, eventDate, mailto, readEmail, readEvent, readFact, remember } from '@/lib/assistant/actions';
import { harmless } from '@/lib/assistant/handoff';
import { newId } from '@/lib/assistant/store';
import { useLocale, useT } from '@/lib/i18n/client';
import { CopyButton } from './CopyButton';
import s from './agent.module.css';

/** Hands a file to the device: on a phone it opens in the calendar, on a computer it is downloaded. */
function give(text: string, name: string, type: string): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** A block that does not read well is shown as the plain text it is, never dropped in silence. */
const Plain = ({ v }: { v: string }) => <pre className={s.pre} tabIndex={0}>{v}</pre>;

export function EventBox({ v }: { v: string }) {
  const t = useT(); const locale = useLocale();
  const e = readEvent(v);
  const [done, setDone] = useState(false);
  if (!e) return <Plain v={v} />;
  return (
    <div className={s.draft} data-testid="agent-event">
      <p className="brand-label">{t('For your calendar')}</p>
      <div className={s.fields}><p><b>{e.title}</b></p><p>{eventDate(e, locale)}</p>{e.place && <p>{e.place}</p>}{e.notes && <p className={s.small}>{e.notes}</p>}</div>
      <div className={s.row}><button type="button" className={s.button} onClick={() => { give(calendarFile(e, newId()), 'ledger-agent.ics', 'text/calendar;charset=utf-8'); setDone(true); }}>{t('Add to my calendar')}</button></div>
      <p className={s.small} role="status">{done ? t('Open the file to add it.') : e.allDay ? t('With a reminder the day before at 9.') : t('With a reminder one hour before.')}</p>
    </div>
  );
}

export function EmailBox({ v }: { v: string }) {
  const t = useT();
  const m = readEmail(v);
  if (!m) return <Plain v={v} />;
  const url = mailto(m);
  return (
    <div className={s.draft} data-testid="agent-email">
      <p className="brand-label">{t('E-mail to send')}</p>
      <div className={s.fields}>{m.to && <p>{t('To: {address}', { address: m.to })}</p>}{m.subject && <p><b>{m.subject}</b></p>}<p className={s.draftText}>{m.body}</p></div>
      <div className={s.row}>
        {url && <a className={s.button} href={url}>{t('Open in my mail app')}</a>}
        <CopyButton text={harmless(m.subject ? `${m.subject}\n\n${m.body}` : m.body)} className={s.quiet} />
      </div>
      {!url && <p className={s.small}>{t('It is too long to open by itself: copy it.')}</p>}
    </div>
  );
}

export function RememberBox({ v, about, onAbout }: { v: string; about: string; onAbout: (next: string) => void }) {
  const t = useT();
  const fact = readFact(v);
  if (!fact) return null;
  const next = remember(about, fact);
  const saved = next === about;
  return (
    <div className={s.draft} data-testid="agent-remember">
      <p className="brand-label">{t('Remember this?')}</p>
      <p className={s.draftText}>{fact}</p>
      <div className={s.row}>
        {saved ? <><span role="status">{t('Saved.')}</span><button type="button" className={s.plainButton} onClick={() => onAbout(about.split('\n').filter((l) => l.trim() !== fact).join('\n'))}>{t('Forget it')}</button></>
          : next === null ? <span>{t('There is no more room. Shorten what it knows about you in the settings.')}</span>
            : <button type="button" className={s.quiet} onClick={() => onAbout(next)}>{t('Remember it')}</button>}
      </div>
      <p className={s.small}>{t('It is kept on this device and goes to Anthropic with each message. You can change it in the settings.')}</p>
    </div>
  );
}
