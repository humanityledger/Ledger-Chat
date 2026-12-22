'use client';
/** Opening a gift: the box fills the screen, a touch lifts the lid, and then you read who it is from. */
import React, { useEffect, useState } from 'react';
import { BACKDROPS, GIFTS, giftParts } from '@/lib/gifts/catalogue';
import { stillOf } from '@/lib/gifts/picture';
import { useLocale, useT } from '@/lib/i18n/client';
import { BodyPortal } from '@/components/chat/ui/BodyPortal';
import { GiftStage } from './GiftStage';
import { sceneOf } from './ui';
import s from './gifts.module.css';

export function GiftOpen({ id, from, note, serial, onOpened, onClose, onMore }: { id: bigint; from?: string; note?: string; serial?: number; onOpened: () => void; onClose: () => void; /** Without a gift on the chain there is nothing more to see. */ onMore?: () => void }) {
  const t = useT(), locale = useLocale(), g = giftParts(id)!, gift = GIFTS[g.gift], [open, setOpen] = useState(false), [told, setTold] = useState(false);
  useEffect(() => { if (!open) return; const k = setTimeout(() => setTold(true), 1500); return () => clearTimeout(k); }, [open]);
  useEffect(() => { const f = (e: KeyboardEvent): void => { if (e.key === 'Escape') onClose(); }; window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f); }, [onClose]);
  return (
    <BodyPortal>
      <div className={s.open} role="dialog" aria-modal="true" aria-label={t('A gift')} style={{ color: BACKDROPS[g.backdrop].ink, background: BACKDROPS[g.backdrop].edge }} data-testid="gift-open">
        <GiftStage className={s.full} what={sceneOf(g)} wrapped label={open ? t(gift.name) : t('A wrapped gift. Press Enter to open it.')} still={stillOf(g)} words={note} onOpen={() => { setOpen(true); onOpened(); }} />
        {!open && <p className={s.tap}>{from ? t('From {name}', { name: from }) : t('A gift')}<span>{t('Tap to open it')}</span></p>}
        {told && <div className={s.told}><h2>{t(gift.name)}{serial ? <span> #{serial.toLocaleString(locale)}</span> : null}</h2><p>{t(gift.finishes[g.finish].name)}</p>{note && <blockquote>{note}</blockquote>}<div className={s.two}><button type="button" className={s.go} onClick={onClose} autoFocus>{t('Done')}</button>{onMore && <button type="button" className={s.alt} onClick={onMore}>{t('See its details')}</button>}</div></div>}
        {!told && <button type="button" className={s.later} onClick={onClose}>{t('Later')}</button>}
      </div>
    </BodyPortal>
  );
}
