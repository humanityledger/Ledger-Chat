'use client';
/**
 * Settings › Security › Last accesses (design 212, 16 Dec 2026): the devices of your account, the one
 * in your hand first, then by when each was last active (lib/link/last-access.ts). Read only: it
 * reads what Linked devices reads, and unlinking stays there.
 *
 * Not from the board: how each device signed in ("iCloud key", "Google key": the server does not
 * record which passkey or provider a device used) and "remove its key in Security" (the app has no
 * list of passkeys to remove one from). The note says what can be done: unlink in Linked devices.
 */
import React, { useCallback, useEffect, useState } from 'react';
import { History, Info, Laptop, Smartphone, X } from 'lucide-react';
import { useT } from '@/lib/i18n/client';
import { LdStatus } from '@/components/ledger-ds';
import { accessRows, whenLabel, type AccessDevice } from '@/lib/link/last-access';

export function LastAccessPanel({ onClose, onOpenDevices }: { onClose: () => void; onOpenDevices: () => void }) {
  const t = useT();
  const [data, setData] = useState<{ primary: boolean; devices: AccessDevice[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPhone, setIsPhone] = useState(true);

  useEffect(() => {
    try { setIsPhone(window.matchMedia('(pointer: coarse)').matches || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent)); } catch { /* keep */ }
  }, []);

  const load = useCallback(async () => {
    setError(null);
    try {
      const r = await fetch('/api/auth/link?devices=1', { credentials: 'include', cache: 'no-store' });
      if (r.status === 401) { setError(t('Your session has ended. Sign in again.')); return; }
      if (!r.ok) throw new Error();
      setData(await r.json());
    } catch {
      setError(t('Linked devices could not be loaded. Check your connection.'));
    }
  }, [t]);
  useEffect(() => { void load(); }, [load]);

  const now = Date.now();
  const when = (ts: number | null) => {
    if (ts === null) return t('Not known');
    const w = whenLabel(ts, now);
    if ('date' in w) return new Date(w.date).toLocaleDateString();
    if (w.key === '{n} min ago') return t('{n} min ago', { n: w.n ?? 0 });
    if (w.key === '{n} h ago') return t('{n} h ago', { n: w.n ?? 0 });
    return t('just now');
  };
  const rows = accessRows(data, now);

  return (
    <div className="px-6 pb-6" data-testid="last-access">
      <div className="sticky top-0 z-10 -mx-6 mb-2 flex items-center justify-between px-6 py-2" style={{ background: 'var(--ld-surface)' }}>
        <h3 className="ld-title">{t('Last accesses')}</h3>
        <button type="button" onClick={onClose} aria-label={t('Close')} className="ld-icon-btn" style={{ width: 44, height: 44 }}>
          <X size={16} style={{ color: 'var(--ld-text-3)' }} aria-hidden="true" />
        </button>
      </div>

      <p className="ld-label !mb-2 !mt-2">{t('Your account')}</p>
      {error && (
        <div className="ld-warn mb-3" role="alert">
          <span>{error}</span>
          <button type="button" onClick={() => void load()} className="ld-btn ld-btn--secondary ld-btn--compact" style={{ width: 'auto', minHeight: 44 }}>{t('Try again')}</button>
        </div>
      )}
      {/* Loading is a word, not a spinning wheel (NORMA §7). */}
      {!data && !error && <p className="ld-meta py-6 text-center" role="status">{t('Loading…')}</p>}

      {data && (
        <ul className="ld-card mb-4 list-none p-0" data-testid="last-access-list">
          {rows.map((r) => (
            <li key={r.id} className="ld-row">
              <span className="ld-row__icon" aria-hidden="true">
                {r.kind === 'holder' ? (isPhone ? <Smartphone size={18} /> : <Laptop size={18} />) : <Laptop size={18} />}
              </span>
              <span className="ld-row__text">
                <span className="ld-body block truncate" style={{ fontWeight: 500 }}>
                  {r.kind === 'holder' ? (isPhone ? t('This phone') : t('This computer')) : `${r.label || t('A computer')}${r.current ? t(' · this computer') : ''}`}
                </span>
                <span className="ld-small block">
                  {r.kind === 'holder'
                    ? t('Now · holds your account')
                    : r.current ? t('Now · linked to your phone') : t('Active {when} · linked computer', { when: when(r.at) })}
                </span>
              </span>
              {r.current ? <LdStatus kind="ok">{t('Now')}</LdStatus> : null}
            </li>
          ))}
          {rows.length === 0 && (
            <li className="ld-row"><span className="ld-row__text"><span className="ld-meta">{t('No computers linked yet.')}</span></span></li>
          )}
        </ul>
      )}

      <div className="ld-note mb-3">
        <span style={{ flex: 'none', marginTop: 2 }}><History size={16} aria-hidden="true" /></span>
        <span>{t('A computer’s time moves when it opens Linked devices or asks your phone for a signature. Places and IP addresses are not listed here.')}</span>
      </div>
      <div className="ld-note">
        <span style={{ flex: 'none', marginTop: 2 }}><Info size={16} aria-hidden="true" /></span>
        <span className="flex-1">
          {t('Don’t recognise one? Unlink it in Linked devices: it is signed out at once.')}
          <button type="button" onClick={onOpenDevices} className="ld-btn ld-btn--text" style={{ display: 'flex', padding: 0, color: 'var(--ld-ink)', fontWeight: 600 }} data-testid="last-access-open-devices">
            {t('Open Linked devices')}
          </button>
        </span>
      </div>
    </div>
  );
}
