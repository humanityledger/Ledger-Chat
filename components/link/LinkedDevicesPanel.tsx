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
import { Info, Laptop, QrCode, RefreshCw, ShieldCheck, Smartphone, X } from 'lucide-react';
import { toast } from 'sonner';
import { clearSelfLink, removePeer } from '@/lib/link/channel';
import { useT } from '@/lib/i18n/client';
import { LinkComputerScanner } from '@/components/link/LinkComputerScanner';
import { PhoneLinkQr } from '@/components/link/PhoneLinkQr';
import { isPasskeySession } from '@/lib/g8/passkeyAccount';
import { BackupPasskeyCard } from '@/components/link/BackupPasskeyCard';
import { backupDomain, isBackupHost } from '@/lib/auth/site-domains';
import { ConfirmDialog } from '@/components/chat/ui/ConfirmDialog';
import { LdStatus } from '@/components/ledger-ds';
import { NewDeviceCarry } from '@/components/link/NewDeviceCarry';
import { SamePersonCard } from '@/components/link/SamePersonCard';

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

/** Design 038 (14 Dec 2026): linked computers per account. Must equal MAX_DEVICES in lib/auth/linkedDevices.ts
 *  (server only), where linking one more signs out the one linked longest ago. */
export const LINKED_COMPUTERS_MAX = 5;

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
      {/* The title and Close stay in view while the list scrolls (visibility, 16 Dec 2026). */}
      <div className="sticky top-0 z-10 -mx-6 mb-4 flex items-center justify-between bg-white/95 px-6 py-2 backdrop-blur">
        <h3 className="text-[20px] font-semibold tracking-[-0.01em] text-[#141900]">{t('Linked devices')}</h3>
        <button type="button" onClick={onClose} aria-label={t('Close')} className="lg-recessed flex shrink-0 items-center justify-center rounded-full bg-[#f2ede4]" style={{ width: 44, height: 44 }}>
          <X size={16} className="text-[#626554]" />
        </button>
      </div>

      <SamePersonCard address={address} />
      {holdsHere ? (
        <PhoneLinkQr />
      ) : primary ? (
        <section className="relative overflow-hidden rounded-[24px] border border-[#e8e8e6] bg-gradient-to-b from-white to-[#f9f3ea] p-5">
          <div className="flex items-center gap-3" aria-hidden="true">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#141900] text-white"><Smartphone size={20} /></span>
            <span className="h-[2px] flex-1 rounded-full bg-[repeating-linear-gradient(90deg,#b6b8b0_0_6px,transparent_6px_12px)]" />
            <span className="lg-pill flex h-11 w-11 items-center justify-center rounded-2xl border border-[#e8e8e6] bg-white text-[#141900]"><Laptop size={20} /></span>
          </div>
          <p className="mt-4 text-[16px] font-semibold text-[#141900]">{t('Use Ledger Chat on your computer')}</p>
          <ol className="mt-3 space-y-2 text-[14px] leading-[1.5] text-[#4b4f3b]">
            <li className="flex gap-3"><span className="mt-[1px] flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white text-[12px] font-semibold text-[#141900] ring-1 ring-[#e8e8e6]">1</span><span>{t('On your computer, open ledgerchat.org/connect and choose "Use your phone".')}</span></li>
            <li className="flex gap-3"><span className="mt-[1px] flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white text-[12px] font-semibold text-[#141900] ring-1 ring-[#e8e8e6]">2</span><span>{t('Tap "Link a computer" here and scan the code.')}</span></li>
          </ol>
          {isPhone ? (
            <button type="button" onClick={() => setScan(true)} className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#141900] text-[15px] font-semibold text-white active:scale-[0.99]">
              <QrCode size={17} aria-hidden="true" />{t('Link a computer')}
            </button>
          ) : (
            <p className="mt-4 rounded-2xl bg-white px-4 py-3 text-[13.5px] leading-[1.5] text-[#4b4f3b] ring-1 ring-[#e8e8e6]">{t('Link computers from your phone: open Settings → Linked devices in Ledger Chat on your phone.')}</p>
          )}
          <p className="mt-3 flex items-start gap-2 text-[12.5px] leading-[1.5] text-[#626554]">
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
        <section className="rounded-[24px] border border-[#e8e8e6] bg-[#f9f3ea] p-5">
          <p className="text-[16px] font-semibold text-[#141900]">{t('This computer is linked to your phone')}</p>
          <p className="mt-1 text-[14px] leading-[1.5] text-[#4b4f3b]">{t('Your account and its keys live on your phone. When this computer needs a signature, your phone asks you for Face ID.')}</p>
        </section>
      )}

      {/* Design 024 (14 Dec 2026): one card of rows, each with a status in words, and what unlinking does. */}
      <div className="mb-2 mt-6 flex items-center justify-between">
        <p className="ld-label" data-testid="linked-count">{primary ? t('Linked computers') : t('Devices')}{data ? (primary ? ` · ${t('{count} of {max}', { count: data.devices.length, max: LINKED_COMPUTERS_MAX })}` : ` · ${data.devices.length}`) : ''}</p>
        <button type="button" onClick={() => void load()} aria-label={t('Refresh')} className="ld-icon-btn" style={{ width: 44, height: 44 }}>
          <RefreshCw size={14} className="text-[#626554]" />
        </button>
      </div>

      {error && <p className="mb-3 rounded-2xl bg-[#fdeeec] px-4 py-3 text-[13px] text-[#a82e25]" role="alert">{error}</p>}
      {/* Loading is a word, not a spinning wheel (NORMA §7). */}
      {!data && !error && <p className="ld-meta py-6 text-center" role="status">{t('Loading…')}</p>}

      {data && (
        <ul className="ld-card mb-4 list-none p-0" data-testid="linked-devices">
          {primary && (
            <li className="ld-row">
              <span className="ld-row__icon" aria-hidden="true">{isPhone ? <Smartphone size={18} /> : <Laptop size={18} />}</span>
              <span className="ld-row__text">
                <span className="ld-body block" style={{ fontWeight: 500 }}>{isPhone ? t('This phone') : t('This computer')}</span>
                <span className="ld-small block truncate">{t('Holds your account{value}', { value: short ? ` · ${short}` : '' })}</span>
              </span>
              <LdStatus kind="ok">{t('Main')}</LdStatus>
            </li>
          )}
          {data.devices.length === 0 && primary && (
            <li className="ld-row"><span className="ld-row__text"><span className="ld-meta">{t('No computers linked yet.')}</span></span></li>
          )}
          {data.devices.map((d) => {
            const live = Date.now() - d.lastSeenAt < 5 * 60_000;
            return (
              <li key={d.id} className="ld-row">
                <span className="ld-row__icon" aria-hidden="true"><Laptop size={18} /></span>
                <span className="ld-row__text">
                  <span className="ld-body block truncate" style={{ fontWeight: 500 }}>{d.label}{d.current ? t(' · this computer') : ''}</span>
                  <span className="ld-small block">{t('Linked {when} · active {when2}', { when: when(d.createdAt), when2: when(d.lastSeenAt) })}</span>
                  {/* A status is an icon and a word (NORMA §4): no green dot. */}
                  {live ? <span className="block mt-0.5"><LdStatus kind="ok">{t('Active now')}</LdStatus></span> : null}
                </span>
                {(primary || d.current) && (
                  <button type="button" onClick={() => setAskUnlink(d)} disabled={busyId === d.id} className="ld-btn ld-btn--secondary ld-btn--danger ld-btn--compact" style={{ width: 'auto', minHeight: 44 }}>
                    {busyId === d.id ? t('Unlinking…') : d.current ? t('Unlink this computer') : t('Unlink')}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {primary && data && data.devices.length >= LINKED_COMPUTERS_MAX && (
        <div className="ld-note mb-3" role="status" data-testid="linked-limit">
          <span style={{ flex: 'none', marginTop: 2 }}><Info size={16} aria-hidden="true" /></span>
          <span>{t('You have reached {max} linked computers. Linking another signs out the one linked longest ago; to choose which, unlink one first.', { max: LINKED_COMPUTERS_MAX })}</span>
        </div>
      )}

      {/* Design 039: what a new device of this account gets. */}
      <NewDeviceCarry />

      <div className="ld-note">
        <span style={{ flex: 'none', marginTop: 2 }}><ShieldCheck size={16} aria-hidden="true" /></span>
        <span>{t('Linking uses a one-time code encrypted end to end between the two devices. Unlinking signs the computer out immediately. A linked computer stays signed in for 7 days; scan again to renew it.')} {t('What it already downloaded stays on it: delete it there if you can.')}</span>
      </div>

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
