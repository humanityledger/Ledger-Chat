'use client';
/** A gift up close: you turn it in 3D, and under it is what the contract says, with its whole history. */
import React, { useState } from 'react';
import { ArrowRight, ExternalLink } from 'lucide-react';
import type { Address } from 'viem';
import { BACKDROPS, GIFTS, SYMBOLS, extras, giftParts, share, usdcText } from '@/lib/gifts/catalogue';
import { askPrice, buyGift, passGiftOn, showGift, type Step } from '@/lib/gifts/client';
import { giftsConfig } from '@/lib/gifts/config';
import { GIFT_ERRORS, GiftError } from '@/lib/gifts/errors';
import { nameOf } from '@/lib/gifts/names';
import { dropOwed, keepOwed, messageOf, whereIs } from '@/lib/gifts/outbox';
import { myAccount, useGiftSigner } from '@/lib/gifts/signer';
import { stillOf } from '@/lib/gifts/picture';
import { useLocale, useT } from '@/lib/i18n/client';
import { GiftStage } from './GiftStage';
import { GiftSheet, same, sceneOf, short } from './ui';
import { giftsChanged, useGift } from './useGift';
import s from './gifts.module.css';

/** The person this chat is with, so a gift can be passed on to them. */
export interface GiftPeer { address: Address; name: string; /** Sends the message that brings the gift. False if it was not sent. */ send: (text: string) => Promise<boolean | void> | boolean | void }

export function GiftDetail({ id, onClose, peer, note }: { id: bigint; onClose: () => void; peer?: GiftPeer; note?: string }) {
  const t = useT(), locale = useLocale(), g = giftParts(id)!, gift = GIFTS[g.gift], finish = gift.finishes[g.finish], back = BACKDROPS[g.backdrop];
  const { view, hands, failed, sales, again } = useGift(id, true), me = myAccount(), signer = useGiftSigner(me), config = giftsConfig();
  const [busy, setBusy] = useState<string | null>(null), [error, setError] = useState<string | null>(null), [price, setPrice] = useState<string | null>(null), [ask, setAsk] = useState(false);
  const mine = same(view?.owner, me), n = (x: number): string => x.toLocaleString(locale), who = (a: string): string => (Number(a) === 0 ? t('A deleted account') : same(a, me) ? t('You') : peer && same(a, peer.address) ? peer.name : nameOf(a, me) ?? short(a));
  const day = (at: number): string => new Date(at * 1000).toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' });
  const step: Step = (x) => setBusy(x === 'sign' ? t('Sign to confirm') : x === 'send' ? t('Sending') : t('Waiting for the network'));
  const run = async (f: () => Promise<{ pending?: boolean } | void>): Promise<void> => { setError(null); setBusy(t('Checking')); try { const r = await f(); giftsChanged(); setPrice(null); setAsk(false); if (r?.pending) setError(t(GIFT_ERRORS.PENDING)); } catch (e) { setError(e instanceof GiftError ? t(e.message) : t(GIFT_ERRORS.NETWORK)); again(); } finally { setBusy(null); } };
  const units = price !== null && /^\d{1,7}([.,]\d{1,2})?$/.test(price.trim()) ? BigInt(Math.round(Number(price.trim().replace(',', '.')) * 100)) * 10_000n : null;

  const pass = (): Promise<void> => run(async () => {
    const it = { kind: 'pass', from: signer!.address, to: peer!.address, gift: id.toString() } as const; let kept = keepOwed(it);
    try { const { txHash } = await passGiftOn({ id, to: peer!.address, signer: signer!, step }); kept = keepOwed({ ...it, txHash }); } catch (e) { const lost = !(e instanceof GiftError) || e.code === 'NETWORK', now = lost && kept ? await whereIs(kept).catch(() => 'waiting' as const) : 'never'; if (now !== 'theirs') { if (!lost) dropOwed(kept); throw e; } }
    // If the message does not go out, it stays in the outbox and the chat offers to send it (GiftOwed)
    if (kept && (await peer!.send(messageOf(kept))) !== false) dropOwed(kept); onClose();
  });
  const row = (label: string, value: React.ReactNode, extra?: string) => <tr><th scope="row">{label}</th><td>{value}{extra && <em>{extra}</em>}</td></tr>;

  return (
    <GiftSheet label={`${t(gift.name)}, ${t(finish.name)}`} onClose={onClose} top={280_000}>
      <GiftStage className={s.stage} lift={0.42} what={sceneOf(g)} label={t('{gift}. Turn it with your finger or the arrow keys, touch it to see what it does.', { gift: t(gift.name) })} still={stillOf(g)} />
      <div className={s.name} style={{ color: back.ink }}><h2>{t(gift.name)}{view?.serial ? <span> #{n(view.serial)}</span> : null}</h2><p>{t(finish.name)}</p></div>
      <div className={s.body}>
        {note && <p className={s.note}>{note}</p>}
        {failed && !view && <p className={s.hint} role="status">{t(GIFT_ERRORS.NETWORK)}</p>}
        <table className={s.table}><tbody>
          {view && Number(view.owner) !== 0 && row(t('Owner'), who(view.owner))}
          {view && Number(view.giver) !== 0 && row(t('First given by'), who(view.giver))}
          {view?.at ? row(mine ? t('Yours since') : t('Theirs since'), day(view.at)) : null}
          {row(t('Finish'), t(finish.name), view ? share(view.modelCap, view.seriesCap) : undefined)}
          {extras(g.gift, g.finish).length > 0 && row(t('Details'), extras(g.gift, g.finish).map((x) => t(x)).join(' · '))}
          {row(t('Backdrop'), t(back.name))}
          {row(t('Symbol'), t(SYMBOLS[g.symbol].name))}
          {view && row(t('Given so far'), t('{a} of {b}', { a: n(view.seriesIssued), b: n(view.seriesCap) }))}
          {view && view.salePrice > 0n && row(t('For sale'), `${usdcText(view.salePrice)} USDC`)}
        </tbody></table>
        <p className={s.hint}>{t('There is only one with this finish, backdrop and symbol.')}</p>

        {mine && peer && !same(peer.address, me) && (ask
          ? <div className={s.confirm}><p>{t('{name} will have it and you will not. This cannot be undone.', { name: peer.name })}</p><button type="button" className={s.go} disabled={!!busy || !signer} onClick={() => void pass()}>{busy ?? t('Pass it on to {name}', { name: peer.name })}</button><button type="button" className={s.alt} disabled={!!busy} onClick={() => setAsk(false)}>{t('Keep it')}</button></div>
          : <button type="button" className={s.go} disabled={!!busy || !signer} onClick={() => setAsk(true)} data-testid="gift-pass">{t('Pass it on to {name}', { name: peer.name })}</button>)}
        {mine && view?.shown !== undefined && <button type="button" role="switch" aria-checked={view.shown} className={s.toggle} disabled={!!busy} onClick={() => void run(() => showGift(id, !view.shown))} data-testid="gift-show"><span>{t('Show it on my profile')}</span><i aria-hidden="true" /></button>}
        {mine && sales && (price === null
          ? <div className={s.two}><button type="button" className={s.alt} disabled={!!busy || !signer} onClick={() => setPrice(view!.salePrice ? usdcText(view!.salePrice) : '')} data-testid="gift-sell">{view!.salePrice ? t('Change the price') : t('Sell it')}</button>{view!.salePrice > 0n && <button type="button" className={s.alt} disabled={!!busy || !signer} onClick={() => void run(() => askPrice({ id, price: 0n, signer: signer!, step }))}>{busy ?? t('Take it off sale')}</button>}</div>
          : <form className={s.confirm} onSubmit={(e) => { e.preventDefault(); if (units) void run(() => askPrice({ id, price: units, signer: signer!, step })); }}>
              <label className={s.field}><span>{t('Price')}</span><input inputMode="decimal" autoComplete="off" autoFocus value={price} onChange={(e) => setPrice(e.target.value)} placeholder="0.00" /><b>USDC</b></label>
              {!!units && <p className={s.hint}>{t('You get {amount} USDC. Ledger Chat keeps 2%.', { amount: usdcText(units - (units * 200n) / 10_000n) })}</p>}
              <button type="submit" className={s.go} disabled={!units || !!busy}>{busy ?? t('Put it on sale')}</button><button type="button" className={s.alt} disabled={!!busy} onClick={() => setPrice(null)}>{t('Cancel')}</button>
            </form>)}
        {!mine && sales && view && view.salePrice > 0n && <button type="button" className={s.go} disabled={!!busy || !signer} onClick={() => void run(() => buyGift({ id, to: signer!.address, signer: signer!, expected: view.salePrice, step }))} data-testid="gift-buy">{busy ?? t('Buy it for {amount} USDC', { amount: usdcText(view.salePrice) })}</button>}
        {error && <p role="alert" className={s.error}>{error}</p>}

        {hands.length > 0 && <section className={s.story}><h3>{t('Its history')}</h3><ol>{hands.map((h, i) => (
          <li key={i}><time dateTime={new Date(h.at * 1000).toISOString()}>{day(h.at)}</time><p>{i === 0 ? <>{who(view?.giver ?? h.who)} <ArrowRight size={13} aria-hidden="true" /> {who(h.who)}</> : <>{who(hands[i - 1].who)} <ArrowRight size={13} aria-hidden="true" /> {who(h.who)}</>}<em>{i === 0 ? (config?.free ? t('Given') : t('Given, {amount} USDC', { amount: usdcText(h.paid) })) : h.paid ? t('Sold, {amount} USDC', { amount: usdcText(h.paid) }) : t('Passed on')}</em></p></li>))}</ol></section>}
        <p className={s.public}>{config?.free ? t('First edition, kept by Ledger Chat. It is not on a blockchain yet.') : t('Gifts are public on Base: anyone can see who has them and what was paid. Your messages stay encrypted.')}{config?.explorer && <> <a href={`${config.explorer}/nft/${config.contract}/${id}`} target="_blank" rel="noopener noreferrer">{t('See it on chain')}<ExternalLink size={13} aria-hidden="true" /></a></>}</p>
      </div>
    </GiftSheet>
  );
}
