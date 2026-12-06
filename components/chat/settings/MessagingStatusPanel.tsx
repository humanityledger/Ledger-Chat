'use client';
/**
 * Settings → Devices → Messaging status (2 Dec 2026). Runs lib/xmtp/health.ts on this device and
 * shows each check in plain words, with the account code to compare on the phone and the computer.
 * "Copy report" gives a text without addresses, ids, contacts or messages, to send to support.
 */
import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, AlertTriangle, XCircle, Copy, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { useT } from '@/lib/i18n/client';
import { copyText } from '@/lib/ui/copyText';
import { runMessagingHealth, reportText, type HealthReport, type Verdict } from '@/lib/xmtp/health';

const ICON: Record<Verdict, { Icon: typeof CheckCircle2; color: string }> = {
  ok: { Icon: CheckCircle2, color: '#1a7f37' },
  warn: { Icon: AlertTriangle, color: '#9a6700' },
  fail: { Icon: XCircle, color: '#cf222e' },
};

export function MessagingStatusPanel({ onClose }: { onClose: () => void }) {
  const t = useT();
  const [report, setReport] = useState<HealthReport | null>(null);
  const [busy, setBusy] = useState(false);

  const run = useCallback(async () => {
    setBusy(true);
    try {
      const x = await import('@/lib/xmtp/client');
      // Also raises the banner in Chats when this installation turns out to be revoked.
      void x.checkInstallationActive(x.peekActiveXmtpClient());
      const r = await runMessagingHealth({
        client: x.peekActiveXmtpClient(),
        env: x.xmtpEnvName(),
        lastClientError: x.messagingHealth.lastClientError,
        stream: x.messagingHealth.stream,
        streamSince: x.messagingHealth.streamSince,
        lastStreamMessageAt: x.messagingHealth.lastStreamMessageAt,
        contacts: async () => {
          const res = await fetch('/api/chat/contacts', { credentials: 'include', cache: 'no-store' });
          const d = await res.json().catch(() => ({}));
          return Array.isArray(d?.peers) ? d.peers.map((p: unknown) => String(p)) : [];
        },
        canMessage: (a) => x.canMessageMany(a),
        // Lets the check ask the network without this device's client, and see a second open client.
        selfAddress: String((x.peekActiveXmtpClient() as any)?.accountIdentifier?.identifier ?? '') || null,
        openClients: x.openClientCount(),
      });
      setReport(r);
    } catch {
      toast.error(t('The check could not run. Try again.'));
    } finally {
      setBusy(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { void run(); }, [run]);

  const copy = async () => {
    if (!report) return;
    if (await copyText(reportText(report, t))) toast.success(t('Report copied. It has no addresses, contacts or messages.'));
    else toast.error(t('Could not copy. Select the text and copy it by hand.'));
  };

  return (
    <div className="px-6 pb-6" data-testid="messaging-status">
      <h3 className="text-[20px] font-semibold text-[#15171c] mb-1">{t('Messaging status')}</h3>
      <p className="text-[13px] text-[#727a88] leading-snug mb-4">{t('Checks on this device whether messages can go out, come in and reach your other devices. Nothing is sent to our server.')}</p>

      {report && (
        <div className="rounded-2xl border border-[#e4e7ec] bg-[#f7f8fa] px-4 py-3 mb-4">
          <p className="text-[12px] uppercase tracking-wide text-[#727a88]">{t('Messaging account code')}</p>
          <p className="text-[24px] font-semibold tabular-nums tracking-[0.12em] text-[#15171c]" data-testid="account-code">{report.accountCode ?? '—'}</p>
          <p className="text-[12.5px] text-[#727a88] leading-snug">{t('Open this screen on your phone and on your computer: the code must be the same. If it is different, each device is signed in with a different wallet and nothing can sync between them.')}</p>
        </div>
      )}

      {busy && !report && <p className="text-[14px] text-[#727a88]" role="status">{t('Checking…')}</p>}

      {report && (
        <ul className="flex flex-col gap-2.5 mb-5" aria-live="polite">
          {report.checks.map((c) => {
            const { Icon, color } = ICON[c.verdict];
            return (
              <li key={c.key} className="flex items-start gap-2.5">
                <Icon size={18} color={color} aria-hidden="true" className="mt-[2px] shrink-0" />
                <span className="text-[14px] text-[#15171c] leading-snug">{t(c.text, c.vars)}</span>
              </li>
            );
          })}
        </ul>
      )}

      {report?.checks.some((c) => c.key === 'devices' && c.verdict === 'fail') && (
        <button
          type="button"
          data-testid="reconnect-device"
          onClick={async () => {
            const x = await import('@/lib/xmtp/client');
            const c: any = x.peekActiveXmtpClient();
            const address = String(c?.accountIdentifier?.identifier ?? '');
            if (!address) return;
            x.reportDelivery('installation_reconnected', new Error('reconnect requested'));
            x.reconnectThisDevice(address);
            setTimeout(() => window.location.reload(), 300);
          }}
          className="w-full h-12 mb-3 rounded-xl bg-[#cf222e] text-white text-[15px] font-semibold"
        >
          {t('Reconnect this device')}
        </button>
      )}

      {report?.checks.some((c) => c.action === 'restart') && (
        <button
          type="button"
          data-testid="restart-messaging"
          onClick={async () => {
            // Same installation and database, no signature: closes every client of this tab and
            // starts messaging again with the page.
            const x = await import('@/lib/xmtp/client');
            const c: any = x.peekActiveXmtpClient();
            const address = String(c?.accountIdentifier?.identifier ?? '');
            x.reportDelivery('messaging_restarted', new Error('restart requested'));
            if (address) x.destroyXMTPClient(address);
            setTimeout(() => window.location.reload(), 300);
          }}
          className="w-full h-12 mb-3 rounded-xl bg-[#15171c] text-white text-[15px] font-semibold"
        >
          {t('Restart messaging')}
        </button>
      )}

      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => void run()} disabled={busy} className="inline-flex items-center gap-2 h-11 px-4 rounded-xl bg-[#15171c] text-white text-[14px] font-semibold disabled:opacity-60">
          <RefreshCw size={16} aria-hidden="true" /> {busy ? t('Checking…') : t('Check again')}
        </button>
        <button type="button" onClick={() => void copy()} disabled={!report} className="inline-flex items-center gap-2 h-11 px-4 rounded-xl border-2 border-[#d4d8de] text-[#15171c] text-[14px] font-semibold disabled:opacity-60">
          <Copy size={16} aria-hidden="true" /> {t('Copy report')}
        </button>
        <button type="button" onClick={onClose} className="h-11 px-4 rounded-xl text-[#3c4350] text-[14px] font-semibold">{t('Close')}</button>
      </div>
    </div>
  );
}
