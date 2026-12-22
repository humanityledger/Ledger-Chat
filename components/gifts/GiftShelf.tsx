'use client';
/** The gifts of a person on their profile, read from the contract. For somebody with none, nothing is shown. */
import React, { useEffect, useState } from 'react';
import { getAddress, isAddress, type Address } from 'viem';
import { GIFTS, giftParts } from '@/lib/gifts/catalogue';
import { giftsOf } from '@/lib/gifts/client';
import { giftsOn } from '@/lib/gifts/config';
import { useLocale, useT } from '@/lib/i18n/client';
import { GiftDetail, type GiftPeer } from './GiftDetail';
import { GiftArt } from './ui';
import { useGiftsTick } from './useGift';
import s from './gifts.module.css';

export function useGiftsOf(address: string | null | undefined, count = 60): { ids: bigint[]; total: number } | null {
  const [got, setGot] = useState<{ ids: bigint[]; total: number } | null>(null), tick = useGiftsTick();
  useEffect(() => {
    if (!giftsOn() || !address || !isAddress(address, { strict: false })) { setGot(null); return; }
    let dead = false; giftsOf(getAddress(address) as Address, 0, count).then((r) => { if (!dead) setGot({ ids: r.ids.filter((x) => giftParts(x)), total: r.total }); }, () => { /* no network: the profile is shown without them */ }); return () => { dead = true; };
  }, [address, count, tick]);
  return got;
}

export function GiftGrid({ ids, onPick }: { ids: readonly bigint[]; onPick: (id: bigint) => void }) {
  const t = useT();
  return <ul className={s.grid}>{ids.map((id) => { const g = giftParts(id)!; return <li key={id.toString()}><button type="button" onClick={() => onPick(id)} aria-label={`${t(GIFTS[g.gift].name)}, ${t(GIFTS[g.gift].finishes[g.finish].name)}`} data-testid="gift-tile"><GiftArt gift={g} /></button></li>; })}</ul>;
}

export function GiftShelf({ address, own, peer }: { address: string | null | undefined; /** It is the person's own profile. */ own?: boolean; peer?: GiftPeer }) {
  const t = useT(), locale = useLocale(), got = useGiftsOf(address), [all, setAll] = useState(false), [pick, setPick] = useState<bigint | null>(null);
  if (!got || (!got.total && !own)) return null;
  return (
    <section className={s.shelf} aria-label={t('Gifts')} data-testid="gift-shelf">
      <h3>{t('Gifts')}{got.total > 0 && <span>{got.total.toLocaleString(locale)}</span>}</h3>
      {got.total ? <GiftGrid ids={all ? got.ids : got.ids.slice(0, 6)} onPick={setPick} /> : <p className={s.hint}>{t('The gifts people give you are shown here, for everyone.')}</p>}
      {!all && got.ids.length > 6 && <button type="button" className={s.alt} onClick={() => setAll(true)}>{t('See them all')}</button>}
      {pick !== null && <GiftDetail id={pick} peer={peer} onClose={() => setPick(null)} />}
    </section>
  );
}
