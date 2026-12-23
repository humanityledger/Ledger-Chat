'use client';
/**
 * The gifts of this account at the foot of its private wallet. They live on Base, a public network, and not in the
 * private balance, and this says so: the wallet must never let anybody think that a gift is private.
 */
import React, { useEffect, useState } from 'react';
import { Check, ChevronRight, Copy } from 'lucide-react';
import { getAddress, isAddress } from 'viem';
import { giftParts, usdcText } from '@/lib/gifts/catalogue';
import { usdcOf } from '@/lib/gifts/client';
import { giftsConfig, giftsOn } from '@/lib/gifts/config';
import { useLocale, useT } from '@/lib/i18n/client';
import { GiftPick, GiftRows, useGiftsOf } from './GiftShelf';
import { GiftArt, GiftSheet, short } from './ui';
import { useGiftsTick } from './useGift';
import s from './gifts.module.css';

export function GiftWallet({ address }: { address: string | null | undefined }) {
  const t = useT(), locale = useLocale(), got = useGiftsOf(address), tick = useGiftsTick(), [show, setShow] = useState(false), [pick, setPick] = useState<bigint | null>(null), [money, setMoney] = useState<bigint | null>(null), [copied, setCopied] = useState(false);
  const me = address && isAddress(address, { strict: false }) ? getAddress(address) : null;
  useEffect(() => { if (!show || !me) return; let dead = false; usdcOf(me).then((x) => { if (!dead) setMoney(x); }, () => { /* without network it is not shown */ }); return () => { dead = true; }; }, [show, me, tick]);
  if (!giftsOn() || !me || !got) return null;
  return (
    <>
      <button type="button" className={s.purse} onClick={() => setShow(true)} data-testid="gift-wallet">
        {got.ids.length > 0 && <span className={s.pile} aria-hidden="true">{got.ids.slice(0, 3).map((id) => <GiftArt key={id.toString()} gift={giftParts(id)!} boxed={got.sealed.has(id)} />)}</span>}
        <span><strong>{t('Gifts')}{got.total > 0 && ` · ${got.total.toLocaleString(locale)}`}</strong><small>{giftsConfig()?.free ? t('First edition, kept by Ledger Chat') : t('On Base, a public network')}</small></span><ChevronRight size={20} aria-hidden="true" />
      </button>
      {show && (
        <GiftSheet label={t('Gifts')} onClose={() => setShow(false)} wide>
          <div className={s.body}>
            <h2 className={s.title}>{t('Gifts')}</h2>
            {giftsConfig()?.test && <p className={s.test}>{t('Test network: nothing here is worth money.')}</p>}
            {got.total ? <GiftRows ids={got.ids} sealed={got.sealed} onPick={setPick} /> : <p className={s.hint}>{t('You have no gifts yet.')}</p>}
            {money !== null && !giftsConfig()?.free && <div className={s.funds}><p><span>{t('USDC on Base')}</span><strong>{usdcText(money)}</strong></p><button type="button" onClick={() => { void navigator.clipboard?.writeText(me).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1800); }, () => {}); }}>{short(me)}{copied ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}<span className="sr-only">{copied ? t('Copied') : t('Copy')}</span></button><small>{t('It is what you give gifts with.')}</small></div>}
            <p className={s.public}>{giftsConfig()?.free ? t('First edition, kept by Ledger Chat. It is not on a blockchain yet, it is not worth money, and it is not part of your private balance.') : t('Your gifts live on Base, a public network: anyone can see them. They are not part of your private balance, and what you do here does not change it.')}</p>
          </div>
          {pick !== null && <GiftPick id={pick} sealed={got.sealed.has(pick)} onClose={() => setPick(null)} />}
        </GiftSheet>
      )}
    </>
  );
}
