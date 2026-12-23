'use client';
/**
 * A gift in a conversation (lib/gifts/message.ts). The message only points at the chain: what the card says about
 * the gift (whose it is, its number) comes from the contract. For whoever gets it, it stays wrapped until opened.
 */
import React, { useMemo, useState } from 'react';
import { GIFTS, giftParts } from '@/lib/gifts/catalogue';
import { showGift } from '@/lib/gifts/client';
import { giftsConfig } from '@/lib/gifts/config';
import { isOurs, parseGiftMessage } from '@/lib/gifts/message';
import { nameOf } from '@/lib/gifts/names';
import { myAccount } from '@/lib/gifts/signer';
import { useLocale, useT } from '@/lib/i18n/client';
import { GiftDetail } from './GiftDetail';
import { GiftOpen } from './GiftOpen';
import { GiftArt, same } from './ui';
import { giftsChanged, useGift } from './useGift';
import s from './gifts.module.css';

const KEY = 'hl.gifts.opened';
const openedHere = (): string[] => { try { const v = JSON.parse(localStorage.getItem(KEY) ?? '[]') as unknown; return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []; } catch { return []; } };

export const GiftCard = React.memo(function GiftCard({ raw, isMe }: { raw: string; isMe: boolean }) {
  const t = useT(), locale = useLocale(), m = useMemo(() => parseGiftMessage(raw), [raw]), ours = !!m && isOurs(m, giftsConfig());
  const { view, failed } = useGift(ours ? m!.giftId : null), [opened, setOpened] = useState(() => !m || openedHere().includes(m.id)), [show, setShow] = useState<'open' | 'detail' | null>(null);
  if (!m || !ours) return <div className={s.unknown}>{t('A gift that this version of Ledger Chat cannot show.')}</div>;
  const g = giftParts(m.giftId)!, gift = GIFTS[g.gift], owned = !!view && Number(view.owner) !== 0, mine = owned && same(view!.owner, myAccount());
  const boxed = !isMe && !opened && !(mine && view!.opened); // opened on another device, or from the profile
  const state = !view ? (failed ? t('The network does not answer') : t('Checking')) : !owned ? t('On its way') : isMe ? (same(view.owner, myAccount()) ? t('You have it') : t('Given')) : mine ? t('Yours') : t('Somebody else has it now');
  const remember = (): void => { setOpened(true); if (mine) showGift(m.giftId, true).then(giftsChanged, () => { /* they can show it from its details */ }); try { localStorage.setItem(KEY, JSON.stringify([...openedHere().slice(-300), m.id])); } catch { /* private mode: it can be opened again */ } };
  return (
    <>
      <button type="button" className={s.card} data-boxed={boxed || undefined} onClick={() => setShow(boxed && owned ? 'open' : 'detail')} disabled={boxed && !owned} data-testid="gift-card" aria-label={boxed ? t('A gift. Open it') : `${t('Gift')}: ${t(gift.name)}. ${state}`}>
        <GiftArt gift={g} boxed={boxed} className={s.pic} />
        <span className={s.under}>
          {boxed ? <><strong>{t('A gift for you')}</strong><small>{owned ? t('Tap to open it') : state}</small></> : <><strong>{t(gift.name)}{view?.serial ? ` #${view.serial.toLocaleString(locale)}` : ''}</strong><small>{t(gift.finishes[g.finish].name)} · {state}</small></>}
          {m.note && !boxed && <span className={s.said}>{m.note}</span>}
        </span>
      </button>
      {show === 'open' && <GiftOpen id={m.giftId} from={nameOf(view?.hands && view.hands > 1 ? undefined : view?.giver, myAccount()) ?? undefined} note={m.note} serial={view?.serial} onOpened={remember} onClose={() => setShow(null)} onMore={() => setShow('detail')} />}
      {show === 'detail' && <GiftDetail id={m.giftId} note={m.note} onClose={() => setShow(null)} />}
    </>
  );
});
