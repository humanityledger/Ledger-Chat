'use client';
/**
 * Giving a gift to the person of this chat: choose it, make it unlike any other, sign once. Whoever gives sees
 * exactly what they pay for, there is nothing left to chance, and the gas is paid by Ledger Chat.
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronLeft, Copy, Check } from 'lucide-react';
import { BACKDROPS, GIFTS, SYMBOLS, giftId, share, usdcText, type GiftParts } from '@/lib/gifts/catalogue';
import { giftNumbers, giftsForSale, giveGift, look, salesAreOpen, usdcOf, type Step } from '@/lib/gifts/client';
import { giftsConfig } from '@/lib/gifts/config';
import type { GiftView } from '@/lib/gifts/contract';
import { GIFT_ERRORS, GiftError } from '@/lib/gifts/errors';
import { MAX_NOTE, buildGiftMessage } from '@/lib/gifts/message';
import { stillOf } from '@/lib/gifts/picture';
import { myAccount, useGiftSigner } from '@/lib/gifts/signer';
import { GlassTabs } from '@/components/ui/GlassTabs';
import { useLocale, useT } from '@/lib/i18n/client';
import { GiftDetail, type GiftPeer } from './GiftDetail';
import { GiftGrid, useGiftsOf } from './GiftShelf';
import { GiftStage } from './GiftStage';
import { GiftArt, GiftSheet, sceneOf, short } from './ui';
import { giftsChanged, useGiftsTick } from './useGift';
import s from './gifts.module.css';

/** What each gift is first shown with. */
const FIRST: readonly [backdrop: number, symbol: number][] = [[18, 2], [13, 18], [17, 4], [8, 6], [15, 23]];

export function GiftShop({ peer, onClose }: { peer: GiftPeer; onClose: () => void }) {
  const t = useT(), locale = useLocale(), me = myAccount(), signer = useGiftSigner(me), config = giftsConfig(), tick = useGiftsTick();
  const [tab, setTab] = useState<'new' | 'yours' | 'sale'>('new'), [g, setG] = useState<GiftParts | null>(null), [pick, setPick] = useState<bigint | null>(null);
  const [sales, setSales] = useState(false), [sale, setSale] = useState<bigint[]>([]), [numbers, setNumbers] = useState<Awaited<ReturnType<typeof giftNumbers>> | null>(null), mine = useGiftsOf(me);
  useEffect(() => { let dead = false; void Promise.all([salesAreOpen(), giftsForSale(), giftNumbers()]).then(([o, f, x]) => { if (!dead) { setSales(o); setSale(f.ids); setNumbers(x); } }, () => { /* it is only information */ }); return () => { dead = true; }; }, [tick]);
  if (!config) return null;
  if (g) return <Make key={g.gift} first={g} peer={peer} signer={signer} onBack={() => setG(null)} onClose={onClose} />;
  return (
    <GiftSheet label={t('Give a gift to {name}', { name: peer.name })} onClose={onClose} wide>
      <div className={s.body}>
        <h2 className={s.title}>{t('Give a gift to {name}', { name: peer.name })}</h2>
        {config.test && <p className={s.test}>{t('Test network: nothing here is worth money.')}</p>}
        <GlassTabs role="tablist" aria-label={t('Gifts')} className={`${s.tabs} rounded-full lg-recessed`}>{(['new', 'yours', ...(sales ? ['sale' as const] : [])] as const).map((k) => <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{k === 'new' ? t('New') : k === 'yours' ? t('Yours') : t('For sale')}</button>)}</GlassTabs>
        {tab === 'new' && <ul className={s.five}>{GIFTS.map((x, i) => <li key={x.kind}><button type="button" onClick={() => setG({ gift: i, finish: 0, backdrop: FIRST[i][0], symbol: FIRST[i][1] })} data-testid={`gift-${x.kind}`}><GiftArt gift={{ gift: i, finish: 0, backdrop: FIRST[i][0], symbol: FIRST[i][1] }} /><strong>{t(x.name)}</strong><small>{t('From {amount} USDC', { amount: usdcText(x.finishes[0].price) })}</small></button></li>)}</ul>}
        {tab === 'yours' && (mine?.ids.length ? <><p className={s.hint}>{t('Pass one on to {name}. It costs nothing.', { name: peer.name })}</p><GiftGrid ids={mine.ids} onPick={setPick} /></> : <p className={s.hint}>{t('You have no gifts yet.')}</p>)}
        {tab === 'sale' && (sale.length ? <GiftGrid ids={sale} onPick={setPick} /> : <p className={s.hint}>{t('Nobody is selling a gift right now.')}</p>)}
        {numbers && numbers.given > 0 && <p className={s.public}>{t('{a} gifts given, {b} USDC. Counted by the contract on Base.', { a: numbers.given.toLocaleString(locale), b: usdcText(numbers.paidForGifts + numbers.paidBetweenPeople) })}</p>}
      </div>
      {pick !== null && <GiftDetail id={pick} peer={peer} onClose={() => setPick(null)} />}
    </GiftSheet>
  );
}

function Make({ first, peer, signer, onBack, onClose }: { first: GiftParts; peer: GiftPeer; signer: ReturnType<typeof useGiftSigner>; onBack: () => void; onClose: () => void }) {
  const t = useT(), locale = useLocale(), config = giftsConfig()!, [g, setG] = useState(first), [note, setNote] = useState(''), gift = GIFTS[g.gift];
  const [views, setViews] = useState<GiftView[] | null>(null), [taken, setTaken] = useState<ReadonlySet<number>>(new Set()), [money, setMoney] = useState<bigint | null>(null), [busy, setBusy] = useState<string | null>(null), [error, setError] = useState<string | null>(null), [n, setN] = useState(0), [copied, setCopied] = useState(false), [owed, setOwed] = useState<string | null>(null);
  const id = giftId(g), me = signer?.address;
  // The finishes: price and how many are left. And, for this finish and backdrop, the symbols already taken.
  useEffect(() => { let dead = false; look(gift.finishes.map((_, i) => giftId({ ...first, finish: i }))).then((v) => { if (!dead) setViews(v); }, () => { if (!dead) setError(t(GIFT_ERRORS.NETWORK)); }); return () => { dead = true; }; }, [first, gift, n, t]);
  useEffect(() => { let dead = false; look(SYMBOLS.map((_, i) => giftId({ gift: g.gift, finish: g.finish, backdrop: g.backdrop, symbol: i }))).then((v) => { if (!dead) setTaken(new Set(v.flatMap((x, i) => (Number(x.owner) ? [i] : [])))); }, () => { /* checked again before paying */ }); return () => { dead = true; }; }, [g.gift, g.finish, g.backdrop, n]);
  useEffect(() => { if (!me) return; let dead = false; usdcOf(me).then((x) => { if (!dead) setMoney(x); }, () => { /* checked again before paying */ }); return () => { dead = true; }; }, [me, n]);
  const view = views?.[g.finish], price = view?.price ?? gift.finishes[g.finish].price, left = view ? view.modelCap - view.modelIssued : null, gone = taken.has(g.symbol), poor = money !== null && money < price, back = BACKDROPS[g.backdrop];
  const scene = useMemo(() => sceneOf(g), [g]);
  const step: Step = (x) => setBusy(x === 'sign' ? t('Sign to confirm') : x === 'send' ? t('Sending') : t('Waiting for the network'));
  const tell = useCallback(async (text: string): Promise<boolean> => (await peer.send(text)) !== false, [peer]);
  const give = async (): Promise<void> => {
    setError(null); setBusy(t('Checking'));
    try {
      const { txHash } = await giveGift({ id, to: peer.address, signer: signer!, expected: price, step }); giftsChanged();
      const text = buildGiftMessage({ config, gift: id, txHash, note }); if (await tell(text)) onClose(); else setOwed(text);
    } catch (e) { setError(e instanceof GiftError ? t(e.message) : t(GIFT_ERRORS.NETWORK)); setN((x) => x + 1); } finally { setBusy(null); }
  };
  return (
    <GiftSheet label={t(gift.name)} onClose={busy ? () => {} : onClose}>
      <button type="button" className={s.back} onClick={onBack} disabled={!!busy} aria-label={t('Back')}><ChevronLeft size={20} strokeWidth={2.2} /></button>
      <GiftStage className={s.stage} lift={0.42} what={scene} label={t('{gift}. Turn it with your finger or the arrow keys, touch it to see what it does.', { gift: t(gift.name) })} still={stillOf(g)} />
      <div className={s.name} style={{ color: back.ink }}><h2>{t(gift.name)}</h2><p>{t(gift.line)}</p></div>
      <div className={s.body}>
        <fieldset className={s.pick}><legend>{t('Finish')}<span>{t(gift.finishes[g.finish].name)}{view && <> · {share(view.modelCap, view.seriesCap)}</>}{left !== null && <> · {t('{n} left', { n: left.toLocaleString(locale) })}</>}</span></legend>
          <div className={s.row}>{gift.finishes.map((f, i) => { const v = views?.[i], out = !!v && v.modelIssued >= v.modelCap; return <button key={f.name} type="button" aria-pressed={g.finish === i} disabled={out} onClick={() => setG({ ...g, finish: i })} aria-label={`${t(f.name)}, ${out ? t('Sold out') : `${usdcText(v?.price ?? f.price)} USDC`}`}><GiftArt gift={{ ...g, finish: i }} bare /><small>{out ? t('Sold out') : usdcText(v?.price ?? f.price)}</small></button>; })}</div></fieldset>
        <fieldset className={s.pick}><legend>{t('Backdrop')}<span>{t(back.name)}</span></legend><div className={s.row}>{BACKDROPS.map((x, i) => <button key={x.name} type="button" className={s.dot} aria-pressed={g.backdrop === i} aria-label={t(x.name)} onClick={() => setG({ ...g, backdrop: i })}><i style={{ background: `radial-gradient(${x.center}, ${x.edge})` }} /></button>)}</div></fieldset>
        <fieldset className={s.pick}><legend>{t('Symbol')}<span>{t(SYMBOLS[g.symbol].name)}{gone && <> · {t('Taken')}</>}</span></legend><div className={s.row}>{SYMBOLS.map((x, i) => <button key={x.name} type="button" className={s.dot} data-taken={taken.has(i) || undefined} aria-pressed={g.symbol === i} aria-label={taken.has(i) ? `${t(x.name)}, ${t('Taken')}` : t(x.name)} onClick={() => setG({ ...g, symbol: i })}><svg viewBox="0 0 24 24" aria-hidden="true"><path d={x.path} fillRule="evenodd" /></svg></button>)}</div></fieldset>
        <label className={s.field}><span className="sr-only">{t('A note for {name}', { name: peer.name })}</span><input value={note} maxLength={MAX_NOTE} onChange={(e) => setNote(e.target.value)} placeholder={t('A note for {name}', { name: peer.name })} data-testid="gift-note" /></label>
        {poor && me && !busy && <div className={s.poor}><p>{t('You have {a} USDC on Base and it costs {b}. Send USDC on Base to this address:', { a: usdcText(money!), b: usdcText(price) })}</p><button type="button" onClick={() => { void navigator.clipboard?.writeText(me).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1800); }, () => {}); }}>{short(me)}{copied ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}<span className="sr-only">{copied ? t('Copied') : t('Copy')}</span></button></div>}
        {!signer && <p className={s.hint} role="status">{t('Connect the wallet of this account to give a gift.')}</p>}
        {error && <p role="alert" className={s.error}>{error}</p>}
        {owed ? <><p role="alert" className={s.error}>{t('The gift is already theirs, but the message did not go out. Send it again: you will not pay twice.')}</p><button type="button" className={s.go} onClick={() => void tell(owed).then((ok) => { if (ok) onClose(); })}>{t('Send the message again')}</button></>
          : <div className={s.stick}><button type="button" className={s.go} disabled={!!busy || !signer || gone || poor || !view || !left} onClick={() => void give()} data-testid="gift-give">{busy ?? (gone ? t('Somebody has this one. Change something') : t('Give it for {amount} USDC', { amount: usdcText(price) }))}</button></div>}
        <p className={s.public}>{t('One signature and no network fee. Gifts are public on Base: anyone can see who gave it, who has it and what was paid. Your note stays encrypted in this chat.')}</p>
      </div>
    </GiftSheet>
  );
}
