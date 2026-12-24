'use client';
/**
 * Settings › Profile and devices › Who sees what (design 220, 16 Dec 2026): what our server cannot
 * read and what it can, each with a word and an icon, from lib/privacy/server-sees.ts. The row used
 * to open /docs/data-inventory in a new tab; that page is now the "Full list" link here.
 * What was left out of the board, and why, is written at the top of lib/privacy/server-sees.ts.
 */
import React from 'react';
import { ExternalLink, Eye, Info, Lock, X } from 'lucide-react';
import { useT } from '@/lib/i18n/client';
import { useMoneyInApp } from '@/components/edition/useMoneyInApp';
import { SERVER_CANNOT_READ, SERVER_CAN_READ, type ServerSeesRow } from '@/lib/privacy/server-sees';

function Rows({ rows, kind }: { rows: readonly ServerSeesRow[]; kind: 'encrypted' | 'seen' }) {
  const t = useT();
  return (
    <ul className="ld-card mb-4 list-none p-0">
      {rows.map((r) => (
        <li key={r.label} className="ld-row" style={{ alignItems: 'flex-start' }}>
          <span className="ld-row__text">
            <span className="ld-body block" style={{ fontWeight: 500 }}>{t(r.label)}</span>
            {r.note ? <span className="ld-small block">{t(r.note)}</span> : null}
          </span>
          {kind === 'encrypted' ? (
            <span className="ld-status ld-status--ok" style={{ flex: 'none' }}>
              <Lock size={16} aria-hidden="true" />
              {t('Encrypted')}
            </span>
          ) : (
            <span className="ld-status ld-status--muted" style={{ flex: 'none' }}>
              <Eye size={16} aria-hidden="true" />
              {t('Yes')}
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}

export function ServerSeesPanel({ onClose }: { onClose: () => void }) {
  const t = useT();
  const money = useMoneyInApp();
  return (
    <div className="px-6 pb-6" data-testid="server-sees">
      <div className="sticky top-0 z-10 -mx-6 mb-2 flex items-center justify-between gap-2 px-6 py-2" style={{ background: 'var(--ld-surface)' }}>
        <h3 className="ld-title">{t('What our server sees')}</h3>
        <button type="button" onClick={onClose} aria-label={t('Close')} className="ld-icon-btn" style={{ width: 44, height: 44 }}>
          <X size={16} style={{ color: 'var(--ld-text-3)' }} aria-hidden="true" />
        </button>
      </div>
      {money && (
        <a
          href="/docs/data-inventory"
          target="_blank"
          rel="noopener"
          className="ld-btn ld-btn--text mb-2"
          style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: 0, minHeight: 44, color: 'var(--ld-ink)', fontWeight: 600 }}
          data-testid="server-sees-full-list"
        >
          {t('Full list')}
          <ExternalLink size={14} aria-hidden="true" />
        </a>
      )}

      <p className="ld-label !mb-2">{t('It cannot read')}</p>
      <Rows rows={SERVER_CANNOT_READ} kind="encrypted" />

      <p className="ld-label !mb-2">{t('It can see')}</p>
      <Rows rows={SERVER_CAN_READ} kind="seen" />

      <div className="ld-note">
        <span style={{ flex: 'none', marginTop: 2 }}><Info size={16} aria-hidden="true" /></span>
        <span>{t('This list is written from the code and changes with it. The full list also says what XMTP and the Aztec network see.')}</span>
      </div>
    </div>
  );
}
