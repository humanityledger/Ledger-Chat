'use client';

/**
 * HumanIdCard: your QR code as a business-grade credential (Settings → QR code or link, and the
 * Share screen in the chat). Redesigned 12 Dec 2026: a white card with a hairline border, the
 * brand and what the code is at the top, the code in its own frame, the @username (with the gold
 * tick when verified) and a footer. The colour you choose is the accent band at the top; the code
 * itself always stays dark on white so it scans everywhere.
 *
 * The card prints nothing of the wallet address unless it is the wallet address card: the
 * username code exists precisely so the address stays private (it used to print 4+4 characters
 * of the address in the footer).
 */
import React from 'react';
import { Copy } from 'lucide-react';
import { BrandedQr } from './BrandedQr';
import { GoldTickFor, VerifiedName } from '@/components/personhood/GoldTick';
import { t as tr } from '@/lib/i18n/client';
import s from './HumanIdCard.module.css';

export function HumanIdCard({ address, link, handle, card, kind = 'username', onCopyHandle }: {
  address: string;
  /** What the code encodes: the profile link, or the wallet address on the address card. */
  link: string;
  /** The @username without "@", or the shortened address on the address card. */
  handle: string;
  /** Accent colour from QR_COLORS (lib/chat/usernames.ts): the band at the top. */
  card: string;
  /** Text colour on the accent; kept for the saved image and the colour picker. */
  text?: string;
  kind?: 'username' | 'address';
  onCopyHandle: () => void;
}) {
  const isAddress = kind === 'address';
  const shown = isAddress ? handle : `@${handle}`;
  return (
    <figure className={s.card} style={{ '--accent': card } as React.CSSProperties} data-kind={kind}>
      <div className={s.band} aria-hidden="true" />
      <div className={s.head}>
        <span className={s.brand}>
          <span className={s.mark} aria-hidden="true" />
          Ledger Chat
        </span>
        <span className={s.label}>{isAddress ? tr('Wallet address') : tr('Personal code')}</span>
      </div>

      <div className={s.qr}>
        <BrandedQr value={link} title={isAddress ? tr('Wallet address') : tr('QR code for @{handle}', { handle })} />
      </div>

      <figcaption className={s.identity}>
        <span className={s.handleRow}>
          <span className={`${s.handle} ${isAddress ? s.mono : ''}`}>{shown}</span>
          <GoldTickFor address={address} size={17} />
          <button
            type="button"
            onClick={onCopyHandle}
            className={s.copy}
            aria-label={isAddress ? tr('Copy wallet address') : tr('Copy username @{handle}', { handle })}
          >
            <Copy size={15} strokeWidth={1.9} aria-hidden="true" />
          </button>
        </span>
        <VerifiedName address={address} fallback="" tickSize={0} className={s.name} />
      </figcaption>

      <div className={s.foot}>
        <span>ledgerchat.org</span>
        <span>{isAddress ? tr('Ethereum wallet') : tr('Scan to start a chat')}</span>
      </div>
    </figure>
  );
}
