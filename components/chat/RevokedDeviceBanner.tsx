'use client';

/**
 * components/chat/RevokedDeviceBanner.tsx — shown when this device's XMTP installation was revoked
 * by another device (lib/xmtp/client.ts checkInstallationActive). Until it reconnects, nothing it
 * sends reaches anyone and its actions do not reach the person's other devices, so it says so in
 * plain words and offers the one action that fixes it: start this device over with a new
 * installation (one wallet signature). Earlier messages stay on the person's other devices.
 */
import React, { useEffect, useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import { useT } from '@/lib/i18n/client';
import { messagingHealth, reconnectThisDevice, reportDelivery, REVOKED_EVENT } from '@/lib/xmtp/client';

export function RevokedDeviceBanner({ address }: { address?: string | null }) {
  const t = useT();
  const [revoked, setRevoked] = useState(() => messagingHealth.installationRevoked);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const on = () => setRevoked(true);
    window.addEventListener(REVOKED_EVENT, on);
    if (messagingHealth.installationRevoked) setRevoked(true);
    return () => window.removeEventListener(REVOKED_EVENT, on);
  }, []);
  if (!revoked || !address) return null;
  const reconnect = () => {
    setBusy(true);
    reportDelivery('installation_reconnected', new Error('reconnect requested'));
    reconnectThisDevice(address);
    setTimeout(() => window.location.reload(), 300);
  };
  return (
    // Design 012: the danger strip of the design standard, the one action in obsidian ink.
    <div role="alert" data-testid="revoked-device-banner" className="flex flex-col gap-2 px-4 py-3 border-b" style={{ background: '#fdf3f2', borderColor: 'var(--ld-danger-line)', color: 'var(--ld-danger)' }}>
      <div className="flex items-start gap-2.5">
        <ShieldAlert size={18} aria-hidden="true" className="mt-[1px] shrink-0" />
        <p className="text-[13px] leading-[19px]">
          {t('This device was signed out of your messaging account by another of your devices. What you send from here does not reach anyone, and your other devices do not see it.')}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2 pl-[28px]">
        <button type="button" onClick={reconnect} disabled={busy} className="ld-btn ld-btn--primary disabled:opacity-60" style={{ height: 40, fontSize: 14 }}>
          {busy ? t('Reconnecting…') : t('Reconnect this device')}
        </button>
        <span className="ld-small" style={{ color: 'var(--ld-danger)' }}>{t('Your wallet asks for one signature. New messages arrive here again; earlier ones stay on your other devices.')}</span>
      </div>
    </div>
  );
}
