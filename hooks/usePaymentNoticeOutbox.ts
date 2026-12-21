'use client';
/**
 * E-314: drives lib/payments/notice-outbox.ts from the chat. The first notice is the one ZkMoneyModal built; later
 * attempts rebuild it from this account's Activity. Retries run when the XMTP client becomes ready, when the browser
 * comes back online, when the private wallet opens an account, on a backoff timer, and on a manual Retry.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { getPrivateWallet } from '@/lib/aztec/wallet/client';
import { loadLocalActivity } from '@/lib/aztec/wallet/history';
import { AZTEC_WALLET_CONFIG, tokenConfig } from '@/lib/aztec/wallet/config';
import { ownRequestIdForTx } from '@/lib/payments/paid-requests';
import { NoticeOutbox, rebuildPaymentNotice, type NoticeRecord } from '@/lib/payments/notice-outbox';

type Send = (content: string, to: string) => Promise<boolean>;

const storage = () => (typeof localStorage === 'undefined' ? null : localStorage);

export function usePaymentNoticeOutbox(clientReady: boolean, send: Send) {
  const [account, setAccount] = useState<string | undefined>(() => (typeof window === 'undefined' ? undefined : getPrivateWallet().state.aztecAddress));
  const [records, setRecords] = useState<NoticeRecord[]>([]);
  const sendRef = useRef(send);
  sendRef.current = send;
  const draining = useRef(false);

  useEffect(() => getPrivateWallet().subscribe((s) => setAccount(s.aztecAddress?.toString())), []);

  const box = useCallback(() => (account ? new NoticeOutbox(storage(), account) : null), [account]);
  const refresh = useCallback(() => setRecords(box()?.list() ?? []), [box]);

  const attempt = useCallback(async (o: NoticeOutbox, rec: NoticeRecord, content?: string) => {
    let text = content;
    if (!text) {
      const tokenOf = (key: string) => {
        try { const t = tokenConfig(key as never); return { symbol: t.symbol, address: t.address }; } catch { return null; }
      };
      const out = rebuildPaymentNotice(rec, {
        activity: loadLocalActivity(account!),
        network: AZTEC_WALLET_CONFIG.network,
        tokenOf,
        sender: account,
        requestIdFor: (tx) => ownRequestIdForTx(tx),
      });
      if ('abandon' in out) { o.abandon(rec.txHash, out.abandon); return; }
      text = out.message;
    }
    let ok = false;
    try { ok = await sendRef.current(text, rec.conversationRef); } catch { ok = false; }
    if (ok) o.succeed(rec.txHash);
    else o.fail(rec.txHash, 'E-314-send');
  }, [account]);

  const drain = useCallback(async () => {
    const o = box();
    if (!o || !clientReady || draining.current) return;
    draining.current = true;
    try {
      for (const r of o.due()) {
        const claimed = o.claim(r.txHash);
        if (claimed) await attempt(o, claimed);
      }
    } finally {
      draining.current = false;
      refresh();
    }
  }, [box, clientReady, attempt, refresh]);

  /** The payment has a hash: record it, then send the notice ZkMoneyModal built. */
  const enqueueAndSend = useCallback(async (content: string, txHash: string, peer: string) => {
    const o = box();
    if (!o) { await sendRef.current(content, peer).catch(() => false); return; }
    o.enqueue(txHash, peer);
    const claimed = o.claim(txHash, { manual: true });
    if (claimed) await attempt(o, claimed, content);
    refresh();
  }, [box, attempt, refresh]);

  const retry = useCallback(async (txHash: string) => {
    const o = box();
    if (!o) return;
    const claimed = o.claim(txHash, { manual: true });
    if (claimed) await attempt(o, claimed);
    refresh();
  }, [box, attempt, refresh]);

  // Account load and client (re)connect.
  useEffect(() => { refresh(); void drain(); }, [refresh, drain]);

  // Back online.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const on = () => { void drain(); };
    window.addEventListener('online', on);
    return () => window.removeEventListener('online', on);
  }, [drain]);

  // Backoff timer, only while something is waiting for an automatic attempt.
  useEffect(() => {
    const waiting = records.filter((r) => r.state === 'pending' || r.state === 'sending');
    if (!waiting.length) return;
    const now = Date.now();
    const next = Math.min(...waiting.map((r) => Math.max(1000, (r.leaseUntil ?? now) - now)));
    const t = setTimeout(() => { void drain(); }, Math.min(next, 60_000));
    return () => clearTimeout(t);
  }, [records, drain]);

  /** What the chat with `peer` should show: notices that failed at least once and are not sent. */
  const problemsFor = useCallback(
    (peer: string | null | undefined) => {
      const p = String(peer || '').toLowerCase();
      return records.filter((r) => r.conversationRef === p && (r.state === 'abandoned' || (r.state !== 'sent' && !!r.lastErrorId)));
    },
    [records],
  );

  return { enqueueAndSend, retry, problemsFor };
}
