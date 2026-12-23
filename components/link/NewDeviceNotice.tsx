'use client';

/**
 * Design 037 (23 Dec 2026): "New device on your account". On a device that holds the account, when a
 * computer has been linked to it from another of your devices, a sheet says which computer and when,
 * with "It was me" and "Unlink". Only what the code does (ficha docs/plan/fichas/037-dispositivo-nuevo.md):
 * the list is the one Settings › Linked devices reads (GET /api/auth/link?devices=1), "Unlink" is that
 * screen's own revoke, after the same confirmation, and which computers were already shown is kept on
 * this device only (lib/link/new-device-notice.ts). A linked computer never shows it.
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Laptop } from 'lucide-react';
import { toast } from 'sonner';
import { getPeers, getSelfLink } from '@/lib/link/channel';
import { NOTICE_CHECK_MS, markLinkedComputerSeen, parseLinkedList, unseenLinkedComputers, type LinkedComputer } from '@/lib/link/new-device-notice';
import { useLocale, useT } from '@/lib/i18n/client';
import { LdSheet } from '@/components/ledger-ds';
import { ConfirmDialog } from '@/components/chat/ui/ConfirmDialog';

export function NewDeviceNoticeSheet({ device, busy, onItWasMe, onUnlink, onClose }: {
  device: LinkedComputer;
  busy: boolean;
  onItWasMe: () => void;
  onUnlink: () => void;
  onClose: () => void;
}) {
  const t = useT();
  const locale = useLocale();
  const [ask, setAsk] = useState(false);
  let when = '';
  try { when = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(device.createdAt); } catch { when = new Date(device.createdAt).toLocaleString(); }
  return (
    <>
      <LdSheet open title={t('New device on your account')} onClose={onClose}>
        <div data-testid="new-device-notice">
          <p className="ld-meta" style={{ margin: '0 0 12px' }}>{t('A computer has been linked to your account. If it was you, there is nothing to do.')}</p>
          <div className="ld-card" style={{ margin: '0 0 16px' }}>
            <div className="ld-row">
              <span className="ld-row__icon" aria-hidden="true"><Laptop size={18} /></span>
              <span className="ld-row__text">
                <span className="ld-small block">{t('Device')}</span>
                <span className="ld-body block" style={{ fontWeight: 500 }}>{device.label}</span>
              </span>
            </div>
            <div className="ld-row">
              <span className="ld-row__text">
                <span className="ld-small block">{t('When')}</span>
                <span className="ld-body block">{when}</span>
              </span>
            </div>
            <div className="ld-row">
              <span className="ld-row__text">
                <span className="ld-small block">{t('Approved from')}</span>
                <span className="ld-body block">{t('Another of your devices')}</span>
              </span>
            </div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <button type="button" className="ld-btn ld-btn--primary" onClick={onItWasMe} disabled={busy}>{t('It was me')}</button>
            <button type="button" className="ld-btn ld-btn--secondary ld-btn--danger" onClick={() => setAsk(true)} disabled={busy}>{busy ? t('Unlinking…') : t('Unlink')}</button>
          </div>
        </div>
      </LdSheet>
      {/* The same confirmation as Settings › Linked devices: unlinking signs it out at once. */}
      <ConfirmDialog
        open={ask}
        title={t('Unlink {label}?', { label: device.label })}
        text={t('That device is signed out at once. To use it again, scan the code from it with your phone.')}
        confirmLabel={t('Unlink')}
        onCancel={() => setAsk(false)}
        onConfirm={() => { setAsk(false); onUnlink(); }}
      />
    </>
  );
}

export function NewDeviceNotice({ wallet }: { wallet?: string | null }) {
  const t = useT();
  const me = String(wallet || '').toLowerCase();
  const [queue, setQueue] = useState<LinkedComputer[]>([]);
  const [busy, setBusy] = useState(false);
  const lastCheck = useRef(0);
  // Closed without an answer: not again in this session; it comes back the next time the app opens.
  const closed = useRef(new Set<string>());
  // A linked computer never looks: it is not the one that holds the account.
  const active = /^0x[0-9a-f]{40}$/.test(me) && !getSelfLink();

  useEffect(() => {
    if (!active) return;
    let stop = false;
    const check = async () => {
      if (stop || document.visibilityState !== 'visible' || Date.now() - lastCheck.current < NOTICE_CHECK_MS) return;
      lastCheck.current = Date.now();
      try {
        const r = await fetch('/api/auth/link?devices=1', { credentials: 'include', cache: 'no-store' });
        if (!r.ok || stop) return;
        const fresh = unseenLinkedComputers(me, parseLinkedList(await r.json()), Object.keys(getPeers()));
        if (!stop) setQueue(fresh.filter((d) => !closed.current.has(d.id)));
      } catch { /* offline: the next look */ }
    };
    void check();
    const onVis = () => { if (document.visibilityState === 'visible') void check(); };
    document.addEventListener('visibilitychange', onVis);
    return () => { stop = true; document.removeEventListener('visibilitychange', onVis); };
  }, [active, me]);

  const device = queue[0] ?? null;
  const next = useCallback(() => setQueue((q) => q.slice(1)), []);

  const itWasMe = useCallback(() => {
    if (!device) return;
    markLinkedComputerSeen(me, device.id);
    next();
  }, [device, me, next]);

  const close = useCallback(() => {
    if (!device) return;
    closed.current.add(device.id);
    next();
  }, [device, next]);

  const unlink = useCallback(async () => {
    if (!device) return;
    setBusy(true);
    try {
      const r = await fetch('/api/auth/link', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'revoke', id: device.id }) });
      if (!r.ok) throw new Error((await r.json().catch(() => ({})))?.error);
      markLinkedComputerSeen(me, device.id);
      toast.success(t('{label} was signed out.', { label: device.label }));
      next();
    } catch (e: unknown) {
      toast.error((e as Error)?.message || t('Could not unlink the device.'));
    } finally {
      setBusy(false);
    }
  }, [device, me, next, t]);

  if (!active || !device) return null;
  return <NewDeviceNoticeSheet key={device.id} device={device} busy={busy} onItWasMe={itWasMe} onUnlink={() => void unlink()} onClose={close} />;
}
