'use client';
/** The gifts of a person on their profile, read from the contract. For somebody with none, nothing is shown. */
import React, { useEffect, useState } from 'react';
import { Gift as GiftIcon } from 'lucide-react';
import { getAddress, isAddress, type Address } from 'viem';
import { GIFTS, giftParts } from '@/lib/gifts/catalogue';
import { giftsOf, look, showGift } from '@/lib/gifts/client';
import { giftsConfig, giftsOn } from '@/lib/gifts/config';
import type { GiftView } from '@/lib/gifts/contract';
import { nameOf } from '@/lib/gifts/names';
import { myAccount } from '@/lib/gifts/signer';
import { useLocale, useT } from '@/lib/i18n/client';
import { GiftDetail, type GiftPeer } from './GiftDetail';
import { GiftOpen } from './GiftOpen';
import { GiftArt, same, short } from './ui';
import { giftsChanged, useGift, useGiftsTick } from './useGift';
import s from './gifts.module.css';

export interface Got { ids: bigint[]; total: number; /** Theirs, and not opened yet. */ sealed: ReadonlySet<bigint> }
export function useGiftsOf(address: string | null | undefined, count = 60): Got | null {
  const [got, setGot] = useState<Got | null>(null), tick = useGiftsTick();
  useEffect(() => {
    if (!giftsOn() || !address || !isAddress(address, { strict: false })) { setGot(null); return; }
    let dead = false; giftsOf(getAddress(address) as Address, 0, count).then((r) => { if (!dead) setGot({ ids: r.ids.filter((x) => giftParts(x)), total: r.total, sealed: new Set(r.sealed) }); }, () => { /* no network: the profile is shown without them */ }); return () => { dead = true; };
  }, [address, count, tick]);
  return got;
}

/** What opens on touching one: the box if it is still wrapped, or its details. */
export function GiftPick({ id, sealed, peer, onClose }: { id: bigint; sealed: boolean; peer?: GiftPeer; onClose: () => void }) {
  const [box, setBox] = useState(sealed), { view } = useGift(box ? id : null), from = view && nameOf(view.turn ? undefined : view.giver, myAccount());
  return box ? <GiftOpen id={id} from={from ?? undefined} serial={view?.serial} onOpened={() => void showGift(id, true).then(giftsChanged, () => { /* it stays wrapped, to open again */ })} onClose={onClose} onMore={() => setBox(false)} /> : <GiftDetail id={id} peer={peer} onClose={onClose} />;
}

export function GiftGrid({ ids, sealed, onPick }: { ids: readonly bigint[]; sealed?: ReadonlySet<bigint>; onPick: (id: bigint) => void }) {
  const t = useT();
  return <ul className={s.grid}>{ids.map((id) => { const g = giftParts(id)!; return <li key={id.toString()}><button type="button" onClick={() => onPick(id)} aria-label={sealed?.has(id) ? t('A gift. Open it') : `${t(GIFTS[g.gift].name)}, ${t(GIFTS[g.gift].finishes[g.finish].name)}`} data-testid="gift-tile"><GiftArt gift={g} boxed={sealed?.has(id)} /></button></li>; })}</ul>;
}

/** The same, with what each one says of itself: its number, its finish, who gave it and since when. */
export function GiftRows({ ids, sealed, onPick }: { ids: readonly bigint[]; sealed?: ReadonlySet<bigint>; onPick: (id: bigint) => void }) {
  const t = useT(), locale = useLocale(), me = myAccount(), tick = useGiftsTick(), [views, setViews] = useState<ReadonlyMap<string, GiftView>>(new Map()), key = ids.join();
  useEffect(() => { let dead = false; const list = key ? key.split(',').map(BigInt) : []; look(list).then((v) => { if (!dead) setViews(new Map(v.map((x, i) => [list[i].toString(), x]))); }, () => { /* the pictures are enough */ }); return () => { dead = true; }; }, [key, tick]);
  return <ul className={s.rows}>{ids.map((id) => { const g = giftParts(id)!, gift = GIFTS[g.gift], v = views.get(id.toString()), from = v && Number(v.giver) ? (same(v.giver, me) ? t('From you') : t('From {name}', { name: nameOf(v.giver, me) ?? short(v.giver) })) : null, date = v?.at ? new Date(v.at * 1000).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' }) : null;
    if (sealed?.has(id)) return <li key={id.toString()}><button type="button" onClick={() => onPick(id)} data-testid="gift-tile"><GiftArt gift={g} boxed /><span><strong>{t('A gift for you')}</strong><small>{t('Tap to open it')}</small>{date && <small>{date}</small>}</span></button></li>;
    return <li key={id.toString()}><button type="button" onClick={() => onPick(id)} data-testid="gift-tile"><GiftArt gift={g} /><span><strong>{t(gift.name)}{v?.serial ? ` #${v.serial.toLocaleString(locale)}` : ''}</strong><small>{t(gift.finishes[g.finish].name)}{from && <> · {from}</>}</small>{date && <small>{date}{v!.opened === false ? <> · {t('Not opened yet')}</> : v!.shown === false && <> · {t('Only you see it')}</>}</small>}</span></button></li>; })}</ul>;
}

export function GiftShelf({ address, own, peer, onGive }: { address: string | null | undefined; /** It is the person's own profile. */ own?: boolean; peer?: GiftPeer; /** Opens the gifts to give one to this person. */ onGive?: () => void }) {
  const t = useT(), locale = useLocale(), got = useGiftsOf(address), [all, setAll] = useState(false), [pick, setPick] = useState<bigint | null>(null);
  if (!got || (!got.total && !own && !onGive)) return null;
  return (
    <section className={s.shelf} aria-label={t('Gifts')} data-testid="gift-shelf">
      <h3>{t('Gifts')}{got.total > 0 && <span>{got.total.toLocaleString(locale)}</span>}</h3>
      {got.total ? <GiftRows ids={all ? got.ids : got.ids.slice(0, 4)} sealed={got.sealed} onPick={setPick} /> : <p className={s.hint}>{!own ? t('No gifts on their profile yet.') : giftsConfig()?.free ? t('The gifts people give you are kept here. Those you open are shown on your profile, and you can take them off.') : t('The gifts people give you are shown here, for everyone.')}</p>}
      {!all && got.ids.length > 4 && <button type="button" className={s.alt} onClick={() => setAll(true)}>{t('See them all')}</button>}
      {onGive && <button type="button" className={s.alt} onClick={onGive} data-testid="gift-from-profile"><GiftIcon size={18} strokeWidth={2} aria-hidden="true" />{t('Give a gift')}</button>}
      {pick !== null && <GiftPick id={pick} sealed={got.sealed.has(pick)} peer={peer} onClose={() => setPick(null)} />}
    </section>
  );
}
