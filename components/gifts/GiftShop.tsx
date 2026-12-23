'use client';
/**
 * Giving a gift to the person of this chat: choose it, make it unlike any other, sign once. Whoever gives sees
 * exactly what they pay for, there is nothing left to chance, and the gas is paid by Ledger Chat.
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronLeft, Copy, Check } from 'lucide-react';
import { BACKDROPS, GIFTS, SYMBOLS, extras, giftId, share, usdcText, type GiftParts } from '@/lib/gifts/catalogue';
import { freeLeft, giftNumbers, giftsForSale, giveGift, look, salesAreOpen, usdcOf, type Step } from '@/lib/gifts/client';
import { giftsConfig } from '@/lib/gifts/config';
import type { GiftView } from '@/lib/gifts/contract';
import { GIFT_ERRORS, GiftError } from '@/lib/gifts/errors';
import { MAX_NOTE } from '@/lib/gifts/message';
import { dropOwed, keepOwed, messageOf, whereIs, type Owed } from '@/lib/gifts/outbox';
import { stillOf } from '@/lib/gifts/picture';
import { myAccount, useGiftSigner } from '@/lib/gifts/signer';
import { GlassTabs } from '@/components/ui/GlassTabs';
import { useLocale, useT } from '@/lib/i18n/client';
import type { GiftPeer } from './GiftDetail';
import { GiftGrid, GiftPick, useGiftsOf } from './GiftShelf';
import { GiftStage } from './GiftStage';
import { GiftArt, GiftSheet, firstOf, sceneOf, short } from './ui';
import { giftsChanged, useGiftsTick } from './useGift';
import s from './gifts.module.css';

export function GiftShop({ peer, onClose }: { peer: GiftPeer; onClose: () => void }) {
  const t = useT(), locale = useLocale(), me = myAccount(), signer = useGiftSigner(me), config = giftsConfig(), tick = useGiftsTick();
  const [tab, setTab] = useState<'new' | 'yours' | 'sale'>('new'), [g, setG] = useState<GiftParts | null>(null), [pick, setPick] = useState<bigint | null>(null);
  const [sales, setSales] = useState(false), [sale, setSale] = useState<bigint[]>([]), [numbers, setNumbers] = useState<Awaited<ReturnType<typeof giftNumbers>> | null>(null), mine = useGiftsOf(me);
  useEffect(() => { let dead = false; void Promise.all([salesAreOpen(), giftsForSale(), giftNumbers()]).then(([o, f, x]) => { if (!dead) { setSales(o); setSale(f.ids); setNumbers(x); } }, () => { /* it is only information */ }); return () => { dead = true; }; }, [tick]);
  const [left, setLeft] = useState<number | null>(null); useEffect(() => { let dead = false; freeLeft().then((x) => { if (!dead) setLeft(x); }, () => { /* the server says it again when giving */ }); return () => { dead = true; }; }, [tick]);
  if (!config) return null;
  if (g) return <Make key={g.gift} first={g} peer={peer} signer={signer} today={left} onBack={() => setG(null)} onClose={onClose} />;
  return (
    <GiftSheet label={t('Give a gift to {name}', { name: peer.name })} onClose={onClose} wide>
      <div className={s.body}>
        <h2 className={s.title}>{t('Give a gift to {name}', { name: peer.name })}</h2>
        {config.test && <p className={s.test}>{t('Test network: nothing here is worth money.')}</p>}
        {config.free && <p className={s.test}>{left === 0 ? t('You have given your free gifts for today. You can give more tomorrow.') : <>{t('First edition: they are free.')}{left !== null && <> {left === 1 ? t('You can give one more today.') : t('You can give {n} more today.', { n: left })}</>}</>}</p>}
        <GlassTabs role="tablist" aria-label={t('Gifts')} className={`${s.tabs} rounded-full lg-recessed`}>{(['new', 'yours', ...(sales ? ['sale' as const] : [])] as const).map((k) => <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{k === 'new' ? t('New') : k === 'yours' ? t('Yours') : t('For sale')}</button>)}</GlassTabs>
        {tab === 'new' && <ul className={s.five}>{GIFTS.map((x, i) => <li key={x.kind}><button type="button" onClick={() => setG(firstOf(i))} data-testid={`gift-${x.kind}`}><GiftArt gift={firstOf(i)} /><strong>{t(x.name)}</strong><small>{config.free ? t(x.line) : t('From {amount} USDC', { amount: usdcText(x.finishes[0].price) })}</small></button></li>)}</ul>}
        {tab === 'yours' && (mine?.ids.length ? <><p className={s.hint}>{t('Pass one on to {name}. It costs nothing.', { name: peer.name })}</p><GiftGrid ids={mine.ids} sealed={mine.sealed} onPick={setPick} /></> : <p className={s.hint}>{t('You have no gifts yet.')}</p>)}
        {tab === 'sale' && (sale.length ? <GiftGrid ids={sale} onPick={setPick} /> : <p className={s.hint}>{t('Nobody is selling a gift right now.')}</p>)}
        {numbers && numbers.given > 0 && <p className={s.public}>{config.free ? t('{a} gifts given so far.', { a: numbers.given.toLocaleString(locale) }) : t('{a} gifts given, {b} USDC. Counted by the contract on Base.', { a: numbers.given.toLocaleString(locale), b: usdcText(numbers.paidForGifts + numbers.paidBetweenPeople) })}</p>}
      </div>
      {pick !== null && <GiftPick id={pick} sealed={!!mine?.sealed.has(pick)} peer={peer} onClose={() => setPick(null)} />}
    </GiftSheet>
  );
}

function Make({ first, peer, signer, today, onBack, onClose }: { first: GiftParts; peer: GiftPeer; signer: ReturnType<typeof useGiftSigner>; /** Free gifts left today; null when they are not free. */ today: number | null; onBack: () => void; onClose: () => void }) {
  const t = useT(), locale = useLocale(), [g, setG] = useState(first), [note, setNote] = useState(''), [said, setSaid] = useState(''), gift = GIFTS[g.gift];
  const [views, setViews] = useState<GiftView[] | null>(null), [taken, setTaken] = useState<ReadonlySet<number>>(new Set()), [money, setMoney] = useState<bigint | null>(null), [busy, setBusy] = useState<string | null>(null), [error, setError] = useState<string | null>(null), [n, setN] = useState(0), [copied, setCopied] = useState(false), [owed, setOwed] = useState<Owed | null>(null);
  const id = giftId(g), me = signer?.address, free = !!giftsConfig()?.free, spent = free && today === 0;
  // The finishes: price and how many are left. And, for this finish and backdrop, the symbols already taken.
  useEffect(() => { let dead = false; look(gift.finishes.map((_, i) => giftId({ ...first, finish: i }))).then((v) => { if (!dead) setViews(v); }, () => { if (!dead) setError(t(GIFT_ERRORS.NETWORK)); }); return () => { dead = true; }; }, [first, gift, n, t]);
  useEffect(() => { let dead = false; look(SYMBOLS.map((_, i) => giftId({ gift: g.gift, finish: g.finish, backdrop: g.backdrop, symbol: i }))).then((v) => { if (!dead) setTaken(new Set(v.flatMap((x, i) => (Number(x.owner) ? [i] : [])))); }, () => { /* checked again before paying */ }); return () => { dead = true; }; }, [g.gift, g.finish, g.backdrop, n]);
  useEffect(() => { if (!me) return; let dead = false; usdcOf(me).then((x) => { if (!dead) setMoney(x); }, () => { /* checked again before paying */ }); return () => { dead = true; }; }, [me, n]);
  const view = views?.[g.finish], price = view?.price ?? gift.finishes[g.finish].price, left = view ? view.modelCap - view.modelIssued : null, gone = taken.has(g.symbol), poor = money !== null && money < price, back = BACKDROPS[g.backdrop];
  const scene = useMemo(() => sceneOf(g), [g]);
  const step: Step = (x) => setBusy(x === 'sign' ? t('Sign to confirm') : x === 'send' ? t('Sending') : t('Waiting for the network'));
  // Kept until its message is out, so a gift that is already theirs is never paid for twice (lib/gifts/outbox.ts)
  const tell = useCallback(async (o: Owed): Promise<void> => { let ok = false; try { ok = (await peer.send(messageOf(o))) !== false; } catch { /* it stays in the outbox */ } if (ok) { dropOwed(o); onClose(); } else setOwed(o); }, [peer, onClose]);
  const give = async (): Promise<void> => {
    setError(null); setBusy(t('Checking')); let kept = keepOwed({ kind: 'give', from: signer!.address, to: peer.address, gift: id.toString(), note });
    try {
      const { txHash } = await giveGift({ id, to: peer.address, signer: signer!, expected: price, step }); giftsChanged();
      kept = keepOwed({ kind: 'give', from: signer!.address, to: peer.address, gift: id.toString(), note, txHash }); await tell(kept!);
    } catch (e) {
      // The answer can be lost after the gift went out: the chain knows
      const lost = e instanceof GiftError ? e.code === 'NETWORK' || e.code === 'TAKEN' : true, now = lost && kept ? await whereIs(kept).catch(() => 'waiting' as const) : 'never';
      if (now === 'theirs') { giftsChanged(); await tell(kept!); } else { if (!lost || (e as GiftError).code === 'TAKEN') dropOwed(kept); setError(e instanceof GiftError ? t(e.message) : t(GIFT_ERRORS.NETWORK)); setN((x) => x + 1); }
    } finally { setBusy(null); }
  };
  return (
    <GiftSheet label={t(gift.name)} onClose={busy ? () => {} : onClose}>
      <button type="button" className={s.back} onClick={onBack} disabled={!!busy} aria-label={t('Back')}><ChevronLeft size={20} strokeWidth={2.2} /></button>
      <GiftStage className={s.stage} lift={0.42} what={scene} words={said} label={t('{gift}. Turn it with your finger or the arrow keys, touch it to see what it does.', { gift: t(gift.name) })} still={stillOf(g)} />
      <div className={s.name} style={{ color: back.ink }}><h2>{t(gift.name)}</h2><p>{t(gift.line)}</p></div>
      <div className={s.body}>
        <fieldset className={s.pick}><legend>{t('Finish')}<span>{t(gift.finishes[g.finish].name)}{view && <> · {share(view.modelCap, view.seriesCap)}</>}{left !== null && <> · {t('{n} left', { n: left.toLocaleString(locale) })}</>}</span></legend>
          <div className={s.row}>{gift.finishes.map((f, i) => { const v = views?.[i], out = !!v && v.modelIssued >= v.modelCap; return <button key={f.name} type="button" aria-pressed={g.finish === i} disabled={out} onClick={() => setG({ ...g, finish: i })} aria-label={`${t(f.name)}, ${out ? t('Sold out') : free ? t('{n} left', { n: v ? v.modelCap - v.modelIssued : f.cap }) : `${usdcText(v?.price ?? f.price)} USDC`}`}><GiftArt gift={{ ...g, finish: i }} bare /><small>{out ? t('Sold out') : free ? t(f.name) : usdcText(v?.price ?? f.price)}</small></button>; })}</div>{extras(g.gift, g.finish).length > 0 && <p className={s.more}>{extras(g.gift, g.finish).map((x) => t(x)).join(' · ')}</p>}</fieldset>
        <fieldset className={s.pick}><legend>{t('Backdrop')}<span>{t(back.name)}</span></legend><div className={s.row}>{BACKDROPS.map((x, i) => <button key={x.name} type="button" className={s.dot} aria-pressed={g.backdrop === i} aria-label={t(x.name)} onClick={() => setG({ ...g, backdrop: i })}><i style={{ background: `radial-gradient(${x.center}, ${x.edge})` }} /></button>)}</div></fieldset>
        <fieldset className={s.pick}><legend>{t('Symbol')}<span>{t(SYMBOLS[g.symbol].name)}{gone && <> · {t('Taken')}</>}</span></legend><div className={s.row}>{SYMBOLS.map((x, i) => <button key={x.name} type="button" className={s.dot} data-taken={taken.has(i) || undefined} aria-pressed={g.symbol === i} aria-label={taken.has(i) ? `${t(x.name)}, ${t('Taken')}` : t(x.name)} onClick={() => setG({ ...g, symbol: i })}><svg viewBox="0 0 24 24" aria-hidden="true"><path d={x.path} fillRule="evenodd" /></svg></button>)}</div></fieldset>
        <label className={s.field}><span className="sr-only">{t('A note for {name}', { name: peer.name })}</span><input value={note} maxLength={MAX_NOTE} onChange={(e) => setNote(e.target.value)} onBlur={() => setSaid(note.trim())} placeholder={t('A note for {name}', { name: peer.name })} data-testid="gift-note" /></label>
        {poor && me && !busy && <div className={s.poor}><p>{t('You have {a} USDC on Base and it costs {b}. Send USDC on Base to this address:', { a: usdcText(money!), b: usdcText(price) })}</p><button type="button" onClick={() => { void navigator.clipboard?.writeText(me).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1800); }, () => {}); }}>{short(me)}{copied ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}<span className="sr-only">{copied ? t('Copied') : t('Copy')}</span></button></div>}
        {!signer && <p className={s.hint} role="status">{t('Connect the wallet of this account to give a gift.')}</p>}
        {owed ? <><p role="alert" className={s.error}>{t('The gift is already theirs, but the message did not go out. Send it again: you will not pay twice.')}</p><button type="button" className={s.go} onClick={() => void tell(owed)}>{t('Send the message again')}</button></>
          : <div className={s.stick}>{error && <p role="alert" className={s.error}>{error}</p>}<button type="button" className={s.go} disabled={!!busy || !signer || gone || poor || spent || !view || !left} onClick={() => void give()} data-testid="gift-give">{busy ?? (gone ? t('Somebody has this one. Change something') : spent ? t('No more free gifts today') : free ? t('Give it to {name}', { name: peer.name }) : t('Give it for {amount} USDC', { amount: usdcText(price) }))}</button></div>}
        <p className={s.public}>{free ? t('Ledger Chat keeps who gives it, who has it and since when. It is not on a blockchain yet. When they open it, it is shown on their profile with who gave it, and they can take it off. Your note only goes in this encrypted chat.') : t('One signature and no network fee. Gifts are public on Base: anyone can see who gave it, who has it and what was paid. Your note stays encrypted in this chat.')}</p>
      </div>
    </GiftSheet>
  );
}
