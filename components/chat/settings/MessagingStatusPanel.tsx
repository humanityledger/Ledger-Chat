'use client';
/**
 * Settings → Devices → Messaging status (2 Dec 2026). Runs lib/xmtp/health.ts on this device and
 * shows each check in plain words, with the account code to compare on the phone and the computer.
 * "Copy report" gives a text without addresses, ids, contacts or messages, to send to support.
 */
import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, AlertTriangle, XCircle, Copy, RefreshCw, ShieldCheck } from 'lucide-react';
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

  // Design 211 (14 Dec 2026): the board structure. Each check is a row with its icon and its words
  // (never a colour alone), the account code in a card, and what the report holds before Copy.
  return (
    <div className="px-5 pb-5 flex flex-col gap-3" data-testid="messaging-status">
      <div>
        <h3 className="ld-title">{t('Messaging status')}</h3>
        <p className="ld-meta" style={{ marginTop: 2 }}>{t('For support')}</p>
      </div>
      <p className="ld-small">{t('Checks on this device whether messages can go out, come in and reach your other devices. Nothing is sent to our server.')}</p>

      {report && (
        <div className="ld-card ld-card--pad">
          <p className="ld-meta">{t('Messaging account code')}</p>
          <p className="tabular-nums" style={{ fontSize: 24, fontWeight: 600, letterSpacing: '0.12em', color: 'var(--ld-ink)' }} data-testid="account-code">{report.accountCode ?? '—'}</p>
          <p className="ld-small">{t('Open this screen on your phone and on your computer: the code must be the same. If it is different, each device is signed in with a different wallet and nothing can sync between them.')}</p>
        </div>
      )}

      {busy && !report && <p className="ld-meta" role="status">{t('Checking…')}</p>}

      {report && (
        <ul className="ld-card list-none m-0 p-0" aria-live="polite" data-testid="messaging-checks">
          {report.checks.map((c) => {
            const { Icon, color } = ICON[c.verdict];
            return (
              <li key={c.key} className="ld-row" style={{ alignItems: 'flex-start' }}>
                <span className="ld-row__icon" aria-hidden="true"><Icon size={18} color={color} /></span>
                <span className="ld-row__text"><span className="ld-body">{t(c.text, c.vars)}</span></span>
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
          className="ld-btn ld-btn--danger"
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
          className="ld-btn ld-btn--primary"
        >
          {t('Restart messaging')}
        </button>
      )}

      <div className="ld-note">
        <span style={{ flex: 'none', marginTop: 2 }}><ShieldCheck size={16} aria-hidden="true" /></span>
        <span>{t('This report has no messages, contacts or addresses. You can read all of it before you send it.')}</span>
      </div>

      <button type="button" onClick={() => void copy()} disabled={!report} className="ld-btn ld-btn--primary">
        <Copy size={16} aria-hidden="true" /> {t('Copy report')}
      </button>
      <div className="flex gap-2">
        <button type="button" onClick={() => void run()} disabled={busy} className="ld-btn ld-btn--secondary">
          <RefreshCw size={16} aria-hidden="true" /> {busy ? t('Checking…') : t('Check again')}
        </button>
        <button type="button" onClick={onClose} className="ld-btn ld-btn--text">{t('Close')}</button>
      </div>
    </div>
  );
}
