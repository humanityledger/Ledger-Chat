'use client';
/**
 * The person's verified identity, in Ledger Chat's own design (G8 Level 2, docs/PERSONHOOD.md).
 * Shown in the first-run welcome and in Settings > Verified identity. Details come only from this
 * device (lib/personhood/identity-local.ts); on another device the card shows the verification date
 * from the server and nothing personal. It is labelled as not being an identity document.
 */
import React, { useState } from 'react';
import { Check, Eye, EyeOff, ShieldCheck } from 'lucide-react';
import { useT } from '@/lib/i18n/client';
import { displayName, type LocalIdentity } from '@/lib/personhood/identity-local';
import s from './IdentityCard.module.css';

function fmtDate(v: string | null | undefined, hideDay = false): string {
  if (!v) return '—';
  const d = new Date(v.length === 10 ? v + 'T00:00:00Z' : v);
  if (Number.isNaN(d.getTime())) return '—';
  if (hideDay) return `•• ••• ${d.getUTCFullYear()}`;
  return new Intl.DateTimeFormat(undefined, { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(d);
}

const short = (w: string) => (/^0x[0-9a-f]{40}$/i.test(w) ? `${w.slice(0, 6)}…${w.slice(-4)}` : w);

export function IdentityCard({ identity, wallet, verifiedSince, compact = false, large = false }: {
  identity: LocalIdentity | null;
  wallet: string;
  verifiedSince?: string | null;
  compact?: boolean;
  /** Settings > Verified identity: the full-size card. */
  large?: boolean;
}) {
  const t = useT();
  const [reveal, setReveal] = useState(false);
  const name = identity ? displayName(identity) : '';
  const since = identity?.verifiedAt || verifiedSince || null;

  return (
    <article className={s.card} data-compact={compact ? 'true' : undefined} data-large={large ? 'true' : undefined} aria-label={t('Verified identity')}>
      <header className={s.head}>
        <span className={s.emblem} aria-hidden="true"><ShieldCheck size={18} strokeWidth={1.9} /></span>
        <span className={s.headText}>
          <b>{t('Verified person')}</b>
          <span>{t('One person, one account')}</span>
        </span>
        <span className={s.source}>ZKPassport</span>
      </header>

      <div className={s.nameRow}>
        <p className={s.name}>{name || t('Verified person')}</p>
        <span className={s.ok}><Check size={13} strokeWidth={2.6} aria-hidden="true" />{t('Unique')}</span>
      </div>

      {identity ? (
        <dl className={s.fields}>
          <div><dt>{t('Given name')}</dt><dd>{identity.firstname || '—'}</dd></div>
          <div><dt>{t('Surname')}</dt><dd>{identity.lastname || '—'}</dd></div>
          <div><dt>{t('Date of birth')}</dt><dd>{fmtDate(identity.birthdate, !reveal)}</dd></div>
          <div><dt>{t('Nationality')}</dt><dd>{identity.nationality || '—'}</dd></div>
          <div><dt>{t('Verified')}</dt><dd>{fmtDate(since)}</dd></div>
          <div><dt>{t('Method')}</dt><dd>ZKPassport</dd></div>
        </dl>
      ) : (
        <dl className={s.fields}>
          <div><dt>{t('Verified')}</dt><dd>{fmtDate(since)}</dd></div>
          <div className={s.wide}><dt>{t('Details')}</dt><dd className={s.soft}>{t('Your name and date of birth stay on the device where you verified.')}</dd></div>
        </dl>
      )}

      <footer className={s.foot}>
        <span className={s.account}>{t('Account')} <code>{short(wallet)}</code></span>
        {identity ? (
          <button type="button" className={`${s.reveal} icon-btn`} onClick={() => setReveal((v) => !v)} aria-pressed={reveal} aria-label={reveal ? t('Hide details') : t('Show details')}>
            {reveal ? <EyeOff size={15} strokeWidth={1.9} /> : <Eye size={15} strokeWidth={1.9} />}
          </button>
        ) : null}
      </footer>
      <p className={s.note}>{t('Not an identity document. Shown only to you, on this device.')}</p>
    </article>
  );
}
