'use client';

/**
 * Settings → Linked devices (WhatsApp / Signal model), redesigned 29 Nov 2026.
 *
 * On the phone (the account opened with ZKPassport and a passkey): the computers linked to it, when
 * each was linked and last active, "Link a computer" (components/link/LinkComputerScanner.tsx) and
 * "Unlink" (signs that computer out at once: its session token is revoked on the server).
 * On a linked computer: which phone it depends on, and "Unlink this computer".
 * No wallet anywhere: the computer asks the phone, with Face ID, for the signatures it needs.
 * On the computer that holds the account (its own passkey): "Use Ledger Chat on your phone", a code the
 * phone scans to open the same account with its own passkey (components/link/PhoneLinkQr.tsx).
 * On a phone that holds the account (8 Dec 2026): the same code, for another phone, so a person moving from
 * an old phone adds the new one ("Create a passkey on this device" on /connect) without a computer.
 */

import React, { useCallback, useEffect, useState } from 'react';
import { Laptop, Loader2, QrCode, RefreshCw, ShieldCheck, Smartphone, X } from 'lucide-react';
import { toast } from 'sonner';
import { clearSelfLink, removePeer } from '@/lib/link/channel';
import { useT } from '@/lib/i18n/client';
import { LinkComputerScanner } from '@/components/link/LinkComputerScanner';
import { PhoneLinkQr } from '@/components/link/PhoneLinkQr';
import { isPasskeySession } from '@/lib/g8/passkeyAccount';
import { BackupPasskeyCard } from '@/components/link/BackupPasskeyCard';
import { backupDomain, isBackupHost } from '@/lib/auth/site-domains';
import { ConfirmDialog } from '@/components/chat/ui/ConfirmDialog';

interface Device { id: string; label: string; createdAt: number; lastSeenAt: number; expiresAt: number; current: boolean }

function useWhen() {
  const t = useT();
  return (ts: number) => {
    const d = Date.now() - ts;
    if (d < 90_000) return t('just now');
    if (d < 3_600_000) return t('{n} min ago', { n: Math.round(d / 60_000) });
    if (d < 86_400_000) return t('{n} h ago', { n: Math.round(d / 3_600_000) });
    return new Date(ts).toLocaleDateString();
  };
}

export function LinkedDevicesPanel({ address, onClose }: { address?: string | null; onClose: () => void }) {
  const t = useT();
  const when = useWhen();
  const [data, setData] = useState<{ primary: boolean; devices: Device[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [scan, setScan] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  // Unlinking signs that device out at once, so it asks first (design 033).
  const [askUnlink, setAskUnlink] = useState<Device | null>(null);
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

  const unlink = useCallback(async (d: Device) => {
    setBusyId(d.id);
    try {
      const r = await fetch('/api/auth/link', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'revoke', id: d.id }) });
      if (!r.ok) throw new Error((await r.json().catch(() => ({})))?.error);
      if (d.current) {
        clearSelfLink();
        window.location.replace('/connect');
        return;
      }
      removePeer(d.id);
      toast.success(t('{label} was signed out.', { label: d.label }));
      await load();
    } catch (e: any) {
      toast.error(e?.message || t('Could not unlink the device.'));
    } finally {
      setBusyId(null);
    }
  }, [load, t]);

  const primary = data?.primary ?? true;
  // A computer that holds the account itself (signed in with its own passkey) adds phones.
  const holdsHere = primary && !isPhone && isPasskeySession(address ?? null);
  // A second passkey on another domain (docs/design/BACKUP_DOMAIN.md): only if this build names one, and not from it.
  const backup = typeof window !== 'undefined' && !isBackupHost(window.location.hostname) ? backupDomain() : null;
  const short = address ? `${address.slice(0, 6)}…${address.slice(-4)}` : '';

  return (
    <div className="px-6 pb-6">
      <ConfirmDialog
        open={!!askUnlink}
        title={askUnlink?.current ? t('Unlink this computer?') : t('Unlink {label}?', { label: askUnlink?.label ?? '' })}
        text={askUnlink?.current
          ? t('This computer is signed out at once and its chats close here. You can link it again by scanning the code with your phone.')
          : t('That device is signed out at once. To use it again, scan the code from it with your phone.')}
        confirmLabel={t('Unlink')}
        onCancel={() => setAskUnlink(null)}
        onConfirm={() => { const d = askUnlink; setAskUnlink(null); if (d) void unlink(d); }}
      />
      <div className="mb-4 flex items-center justify-between">
        <h3 className="text-[20px] font-semibold tracking-[-0.01em] text-[#0b0d12]">{t('Linked devices')}</h3>
        <button type="button" onClick={onClose} aria-label={t('Close')} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#f2f4f7]">
          <X size={16} className="text-[#5b606b]" />
        </button>
      </div>

      {holdsHere ? (
        <PhoneLinkQr />
      ) : primary ? (
        <section className="relative overflow-hidden rounded-[24px] border border-[#eceef2] bg-gradient-to-b from-white to-[#f6f7f9] p-5">
          <div className="flex items-center gap-3" aria-hidden="true">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#0b0d12] text-white"><Smartphone size={20} /></span>
            <span className="h-[2px] flex-1 rounded-full bg-[repeating-linear-gradient(90deg,#c9ced8_0_6px,transparent_6px_12px)]" />
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl border border-[#e4e7ec] bg-white text-[#0b0d12]"><Laptop size={20} /></span>
          </div>
          <p className="mt-4 text-[16px] font-semibold text-[#0b0d12]">{t('Use Ledger Chat on your computer')}</p>
          <ol className="mt-3 space-y-2 text-[14px] leading-[1.5] text-[#4a505c]">
            <li className="flex gap-3"><span className="mt-[1px] flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white text-[12px] font-semibold text-[#0b0d12] ring-1 ring-[#e4e7ec]">1</span><span>{t('On your computer, open ledgerchat.org/connect and choose "Use your phone".')}</span></li>
            <li className="flex gap-3"><span className="mt-[1px] flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white text-[12px] font-semibold text-[#0b0d12] ring-1 ring-[#e4e7ec]">2</span><span>{t('Tap "Link a computer" here and scan the code.')}</span></li>
          </ol>
          {isPhone ? (
            <button type="button" onClick={() => setScan(true)} className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#0b0d12] text-[15px] font-semibold text-white active:scale-[0.99]">
              <QrCode size={17} aria-hidden="true" />{t('Link a computer')}
            </button>
          ) : (
            <p className="mt-4 rounded-2xl bg-white px-4 py-3 text-[13.5px] leading-[1.5] text-[#4a505c] ring-1 ring-[#eceef2]">{t('Link computers from your phone: open Settings → Linked devices in Ledger Chat on your phone.')}</p>
          )}
          <p className="mt-3 flex items-start gap-2 text-[12.5px] leading-[1.5] text-[#5b606b]">
            <ShieldCheck size={15} className="mt-[1px] shrink-0" aria-hidden="true" />
            <span>{t('The computer opens this same account, verified with ZKPassport. Your keys stay on this phone, which approves with Face ID.')}</span>
          </p>
        </section>
      ) : null}
      {primary && isPhone && isPasskeySession(address ?? null) ? (
        <div className="mt-4"><PhoneLinkQr onPhone /></div>
      ) : null}
      {backup && data?.primary && address && isPasskeySession(address) ? <BackupPasskeyCard key={address} address={address} domain={backup} /> : null}
      {holdsHere || primary ? null : (
        <section className="rounded-[24px] border border-[#eceef2] bg-[#f6f7f9] p-5">
          <p className="text-[16px] font-semibold text-[#0b0d12]">{t('This computer is linked to your phone')}</p>
          <p className="mt-1 text-[14px] leading-[1.5] text-[#4a505c]">{t('Your account and its keys live on your phone. When this computer needs a signature, your phone asks you for Face ID.')}</p>
        </section>
      )}

      <div className="mb-2 mt-6 flex items-center justify-between">
        <p className="text-[13px] font-semibold uppercase tracking-[0.06em] text-[#8a909c]">{primary ? t('Linked computers') : t('Devices')}</p>
        <button type="button" onClick={() => void load()} aria-label={t('Refresh')} className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-[#f2f4f7]">
          <RefreshCw size={14} className="text-[#5b606b]" />
        </button>
      </div>

      {error && <p className="mb-3 rounded-2xl bg-[#fff4f2] px-4 py-3 text-[13px] text-[#8a2a17]">{error}</p>}
      {!data && !error && <div className="flex justify-center py-6"><Loader2 className="animate-spin text-[#5b606b]" size={20} /></div>}

      {data && (
        <ul className="mb-4 space-y-2">
          {primary && (
            <li className="flex items-center gap-3 rounded-2xl bg-[#f7f8fa] p-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white ring-1 ring-[#eceef2]">{isPhone ? <Smartphone size={18} className="text-[#0b0d12]" /> : <Laptop size={18} className="text-[#0b0d12]" />}</span>
              <div className="min-w-0 flex-1">
                <p className="text-[14px] font-medium text-[#0b0d12]">{isPhone ? t('This phone') : t('This computer')}</p>
                <p className="truncate text-[12px] text-[#5b606b]">{t('Holds your account{value}', { value: short ? ` · ${short}` : '' })}</p>
              </div>
              <span className="rounded-full bg-white px-2.5 py-1 text-[12px] font-semibold text-[#0b0d12] ring-1 ring-[#e4e7ec]">{t('Main')}</span>
            </li>
          )}
          {data.devices.length === 0 && primary && (
            <li className="rounded-2xl border border-dashed border-[#e4e7ec] px-4 py-5 text-center text-[13px] text-[#5b606b]">{t('No computers linked yet.')}</li>
          )}
          {data.devices.map((d) => {
            const live = Date.now() - d.lastSeenAt < 5 * 60_000;
            return (
              <li key={d.id} className="flex items-center gap-3 rounded-2xl border border-[#eceef2] p-3">
                <span className="relative flex h-10 w-10 items-center justify-center rounded-xl bg-[#f7f8fa]">
                  <Laptop size={18} className="text-[#0b0d12]" />
                  {live ? <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-[#12b76a] ring-2 ring-white" aria-hidden="true" /> : null}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[14px] font-medium text-[#0b0d12]">{d.label}{d.current ? t(' · this computer') : ''}</p>
                  <p className="text-[12px] text-[#5b606b]">{t('Linked {when} · active {when2}', { when: when(d.createdAt), when2: when(d.lastSeenAt) })}</p>
                </div>
                {(primary || d.current) && (
                  <button type="button" onClick={() => setAskUnlink(d)} disabled={busyId === d.id} className="min-h-[44px] rounded-xl px-3 text-[13px] font-medium text-[#d93036] hover:bg-[#fdf2f2] disabled:opacity-50">
                    {busyId === d.id ? <Loader2 size={14} className="animate-spin" /> : d.current ? t('Unlink this computer') : t('Unlink')}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <p className="text-[12px] leading-relaxed text-[#5b606b]">
        {t('Linking uses a one-time code encrypted end to end between the two devices. Unlinking signs the computer out immediately. A linked computer stays signed in for 7 days; scan again to renew it.')}
      </p>

      {primary && (
        <LinkComputerScanner
          isOpen={scan}
          onClose={() => setScan(false)}
          address={address ?? null}
          onLinked={() => { setTimeout(() => void load(), 1200); toast.success(t('Computer linked.')); }}
        />
      )}
    </div>
  );
}
