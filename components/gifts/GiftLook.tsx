'use client';
/**
 * The five gifts before there is a contract (deployments/gifts.json, preview): turn them, touch them, change them,
 * wrap one and open it. It shows no prices and gives nothing, and it says so first.
 */
import React, { useMemo, useState } from 'react';
import { ChevronLeft } from 'lucide-react';
import { BACKDROPS, GIFTS, SYMBOLS, extras, giftId, type GiftParts } from '@/lib/gifts/catalogue';
import { MAX_NOTE } from '@/lib/gifts/message';
import { stillOf } from '@/lib/gifts/picture';
import { useT } from '@/lib/i18n/client';
import { GiftOpen } from './GiftOpen';
import { GiftStage } from './GiftStage';
import { GiftArt, GiftSheet, firstOf, sceneOf } from './ui';
import s from './gifts.module.css';

export function GiftLook({ onClose }: { onClose: () => void }) {
  const t = useT(), [g, setG] = useState<GiftParts | null>(null);
  if (g) return <One key={g.gift} first={g} onBack={() => setG(null)} onClose={onClose} />;
  return (
    <GiftSheet label={t('Gifts')} onClose={onClose} wide>
      <div className={s.body} data-testid="gift-look">
        <h2 className={s.title}>{t('Gifts')}</h2>
        <p className={s.test}>{t('Turn them, touch them and open them. They cannot be given yet.')}</p>
        <ul className={s.five}>{GIFTS.map((x, i) => <li key={x.kind}><button type="button" onClick={() => setG(firstOf(i))} data-testid={`gift-${x.kind}`}><GiftArt gift={firstOf(i)} /><strong>{t(x.name)}</strong><small>{t(x.line)}</small></button></li>)}</ul>
      </div>
    </GiftSheet>
  );
}

function One({ first, onBack, onClose }: { first: GiftParts; onBack: () => void; onClose: () => void }) {
  const t = useT(), [g, setG] = useState(first), [note, setNote] = useState(''), [said, setSaid] = useState(''), [open, setOpen] = useState(false), gift = GIFTS[g.gift], back = BACKDROPS[g.backdrop], scene = useMemo(() => sceneOf(g), [g]);
  // One 3D scene at a time: a phone has little room for two
  if (open) return <GiftOpen id={giftId(g)} note={note.trim() || undefined} onOpened={() => {}} onClose={() => setOpen(false)} />;
  return (
    <GiftSheet label={t(gift.name)} onClose={onClose}>
      <button type="button" className={s.back} onClick={onBack} aria-label={t('Back')}><ChevronLeft size={20} strokeWidth={2.2} /></button>
      <GiftStage className={s.stage} lift={0.42} what={scene} words={said} label={t('{gift}. Turn it with your finger or the arrow keys, touch it to see what it does.', { gift: t(gift.name) })} still={stillOf(g)} />
      <div className={s.name} style={{ color: back.ink }}><h2>{t(gift.name)}</h2><p>{t(gift.line)}</p></div>
      <div className={s.body}>
        <fieldset className={s.pick}><legend>{t('Finish')}<span>{t(gift.finishes[g.finish].name)}</span></legend><div className={s.row}>{gift.finishes.map((f, i) => <button key={f.name} type="button" aria-pressed={g.finish === i} aria-label={t(f.name)} onClick={() => setG({ ...g, finish: i })}><GiftArt gift={{ ...g, finish: i }} bare /></button>)}</div>{extras(g.gift, g.finish).length > 0 && <p className={s.more}>{extras(g.gift, g.finish).map((x) => t(x)).join(' · ')}</p>}</fieldset>
        <fieldset className={s.pick}><legend>{t('Backdrop')}<span>{t(back.name)}</span></legend><div className={s.row}>{BACKDROPS.map((x, i) => <button key={x.name} type="button" className={s.dot} aria-pressed={g.backdrop === i} aria-label={t(x.name)} onClick={() => setG({ ...g, backdrop: i })}><i style={{ background: `radial-gradient(${x.center}, ${x.edge})` }} /></button>)}</div></fieldset>
        <fieldset className={s.pick}><legend>{t('Symbol')}<span>{t(SYMBOLS[g.symbol].name)}</span></legend><div className={s.row}>{SYMBOLS.map((x, i) => <button key={x.name} type="button" className={s.dot} aria-pressed={g.symbol === i} aria-label={t(x.name)} onClick={() => setG({ ...g, symbol: i })}><svg viewBox="0 0 24 24" aria-hidden="true"><path d={x.path} fillRule="evenodd" /></svg></button>)}</div></fieldset>
        <label className={s.field}><span className="sr-only">{t('A note')}</span><input value={note} maxLength={MAX_NOTE} onChange={(e) => setNote(e.target.value)} onBlur={() => setSaid(note.trim())} placeholder={t('A note')} data-testid="gift-note" /></label>
        <div className={s.stick}><button type="button" className={s.go} onClick={() => setOpen(true)} data-testid="gift-wrap">{t('Wrap it and open it')}</button></div>
        <p className={s.public}>{t('This is a look at them: nothing is sent, paid or saved.')}</p>
      </div>
    </GiftSheet>
  );
}
