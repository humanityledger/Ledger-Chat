'use client';

/**
 * On the phone: answers the signing requests of computers linked to this account
 * (lib/link/channel.ts, lib/auth/linkedDevices.ts). Each one is shown with what it is for,
 * and signed with this phone's wallet only after the person taps "Approve". Mounted in the
 * chat; it does nothing on a linked computer or on a phone that has linked none.
 *
 * 24 Dec 2026 (the operator, iPhone): the question waited behind Settings, where the person had just
 * scanned the code. It is drawn over everything now (TopSheet), it starts listening the moment a computer
 * is linked (before, only when the chat happened to redraw), and the same screen asks whether the earlier
 * messages go to that computer too (lib/sync/history-consent.ts), so its chats do not open empty.
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useAccount, useSignMessage, useSignTypedData } from 'wagmi';
import { useWalletWindow } from '@/lib/wallet/walletWindow';
import { ExternalLink, Laptop, Loader2, X } from 'lucide-react';
import { toast } from 'sonner';
import { getPeers, getSelfLink, hasPeers, open as openSealed, PEERS_CHANGED_EVENT, removePeer, seal, SIGN_PURPOSE, type SignPayload } from '@/lib/link/channel';
import { knownAsk, type KnownAsk } from '@/lib/link/known-asks';
import { walletTypedData } from '@/lib/aztec/wallet/config';
import { registerApprover, tellApproval } from '@/lib/link/approval-flow';
import { noteHistoryConsent } from '@/lib/sync/history-consent';
import { TopSheet } from '@/components/link/TopSheet';
import { LdSwitch } from '@/components/ledger-ds';
import { detectConnectedMobileWallet, isMobileDevice, openMobileWalletApp } from '@/lib/wallet/mobileWallet';
import { safeNativeWalletLink } from '@/lib/auth/wallet-links';
import { isPasskeySession, signTypedDataWithPasskey, signWithPasskey } from '@/lib/g8/passkeyAccount';
import { approvedIn, currentIds, noteApproved } from '@/lib/same-person/service';
import { useT } from '@/lib/i18n/client';
import { serverWords } from '@/lib/i18n/server-words';

interface Pending { id: string; deviceId: string; deviceLabel: string; kind: 'xmtp' | 'aztec'; ciphertext: string; iv: string; createdAt: number }

const POLL_MS = 4_000;
/** Just after linking a computer its question is seconds away: look more often for a while. */
export const POLL_LINKING_MS = 1_500;
export const LINKING_FOR_MS = 2 * 60_000;
/**
 * 18 Dec 2026: how long the phone waits for its wallet app. Before, a wallet that never showed the request
 * (iOS blocks opening an app from a timer, and a WalletConnect session can be stale) left Approve spinning
 * for ever with Decline disabled. Under the computer's own wait (remoteSign, 170 s).
 */
const WALLET_WAIT_MS = 150_000;

export function LinkedDeviceApprover({ wallet }: { wallet?: string | null }) {
  const tr = useT();
  const say = useRef(tr);
  say.current = tr;
  const { address, isConnected, connector } = useAccount();
  const { signMessageAsync } = useSignMessage();
  const { signTypedDataAsync } = useSignTypedData();
  const { open: openAppKit } = useWalletWindow();
  const [current, setCurrent] = useState<{ req: Pending; payload: SignPayload; ask: KnownAsk } | null>(null);
  const [busy, setBusy] = useState(false);
  // The wallet path: a request is out to the wallet app and we wait for its answer (18 Dec 2026).
  const [walletWait, setWalletWait] = useState(false);
  const attempt = useRef(0);
  const seen = useRef(new Set<string>());
  const linkingUntil = useRef(0);
  const onScreen = useRef(false); // known at once, and not at the next drawing: two looks can come back together
  onScreen.current = !!current;
  const [linked, setLinked] = useState(() => hasPeers());
  // The earlier messages go to the computer being approved; the person can turn it off before approving.
  const [sendHistory, setSendHistory] = useState(true);

  const me = (wallet || address || '').toLowerCase();
  // A linked computer never answers; this phone only if it linked one.
  const answers = !!me && !getSelfLink();
  const active = answers && linked;

  useEffect(() => {
    const onPeers = () => { linkingUntil.current = Date.now() + LINKING_FOR_MS; setLinked(hasPeers()); };
    setLinked(hasPeers());
    window.addEventListener(PEERS_CHANGED_EVENT, onPeers);
    return () => window.removeEventListener(PEERS_CHANGED_EVENT, onPeers);
  }, []);
  useEffect(() => (answers ? registerApprover() : undefined), [answers]);

  useEffect(() => {
    if (!active) return;
    let stop = false;
    const tick = async () => {
      if (stop || document.visibilityState !== 'visible' || current) return;
      try {
        const r = await fetch('/api/auth/link?pending=1', { credentials: 'include', cache: 'no-store' });
        if (!r.ok) return;
        const { requests = [] } = (await r.json()) as { requests: Pending[] };
        const peers = getPeers();
        for (const req of requests) {
          if (stop) return;
          if (seen.current.has(req.id)) continue;
          const peer = peers[req.deviceId];
          if (!peer) continue;
          seen.current.add(req.id);
          try {
            const payload = await openSealed<SignPayload>(peer.key, `req|${req.deviceId}|${req.kind}`, req.ciphertext, req.iv);
            // Another account by now, or a question that is on the screen already: this one waits, and never takes its place under the finger.
            if (stop || onScreen.current) { seen.current.delete(req.id); return; }
            if (payload.kind !== req.kind) throw new Error('kind mismatch');
            const ask = knownAsk(payload, { owner: me, wallet: walletTypedData(), inbox: currentIds()?.inbox, device: currentIds()?.id });
            if (!ask) { toast.error(say.current("{deviceLabel} asked for something that Ledger Chat does not sign, so it was refused. If you do not know why, unlink it in Settings → Linked devices.", { deviceLabel: req.deviceLabel }), { duration: 20_000 }); throw new Error('unknown request'); }
            onScreen.current = true;
            setSendHistory(true);
            setCurrent({ req, payload, ask });
            return;
          } catch {
            // Not sealed with this device's key, or not one of the things a computer can ask for: refuse it.
            await fetch('/api/auth/link', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'decline', id: req.id }) }).catch(() => {});
          }
        }
      } catch { /* offline: next tick */ }
    };
    let t: ReturnType<typeof setTimeout>;
    let turn = 0; // one loop at a time: a newly linked computer starts it again
    const loop = async () => {
      const mine = ++turn;
      await tick();
      if (!stop && mine === turn) t = setTimeout(loop, Date.now() < linkingUntil.current ? POLL_LINKING_MS : POLL_MS);
    };
    void loop();
    // A second computer linked while this one waits its four seconds.
    const onPeers = () => { clearTimeout(t); t = setTimeout(loop, POLL_LINKING_MS); };
    window.addEventListener(PEERS_CHANGED_EVENT, onPeers);
    const onVis = () => { if (document.visibilityState === 'visible') tick(); };
    document.addEventListener('visibilitychange', onVis);
    return () => { stop = true; clearTimeout(t); window.removeEventListener(PEERS_CHANGED_EVENT, onPeers); document.removeEventListener('visibilitychange', onVis); };
  }, [active, current, me]);

  const post = (body: unknown) => fetch('/api/auth/link', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

  const decline = useCallback(async () => {
    if (!current) return;
    attempt.current += 1; // a late answer from the wallet is ignored
    setWalletWait(false);
    setBusy(false);
    await post({ action: 'decline', id: current.req.id }).catch(() => {});
    tellApproval({ deviceId: current.req.deviceId, kind: current.req.kind, ok: false, history: false });
    setCurrent(null);
  }, [current]);

  /** Kept before the answer leaves: the computer asks for the messages as soon as it has the signature. */
  const keepHistoryChoice = useCallback((payload: SignPayload) => {
    if (payload.kind === 'xmtp') noteHistoryConsent(me, approvedIn(payload.message), sendHistory);
  }, [me, sendHistory]);

  /** True when the computer has the answer. Answered already (sent twice) is an answer; a question that ran out is said calmly. */
  const took = async (r: Response): Promise<boolean> => {
    if (r.ok || r.status === 409) return true;
    if (r.status === 410) { toast(tr("That request ran out of time. Try again on your computer.")); setCurrent(null); return false; }
    throw new Error(serverWords((await r.json().catch(() => ({})))?.error, tr("The answer could not be sent. Check your connection and tap Approve again."), tr));
  };

  /** Stop waiting for the wallet without declining: Approve can be tapped again. */
  const stopWaiting = useCallback(() => {
    attempt.current += 1;
    setWalletWait(false);
    setBusy(false);
  }, []);

  const approve = useCallback(async () => {
    if (!current || busy) return;
    const { req, payload, ask } = current;
    const peer = getPeers()[req.deviceId];
    if (!peer) { setCurrent(null); return; }
    // 29 Nov 2026: accounts opened with ZKPassport have no wallet: the passkey of this phone signs,
    // after Face ID. Only accounts made with a wallet before ZKPassport reach the wallet path below.
    const passkey = isPasskeySession(me);
    if (passkey) {
      setBusy(true);
      try {
        const signature = payload.kind === 'xmtp'
          ? await signWithPasskey(me, payload.message)
          : await signTypedDataWithPasskey(me, (ask.what === 'wallet' ? ask.typedData : null) as any);
        const sealed = await seal(peer.key, `ans|${req.id}|${req.kind}`, { signature });
        keepHistoryChoice(payload);
        const r = await post({ action: 'answer', id: req.id, ...sealed });
        if (!(await took(r))) return;
        if (payload.kind === 'xmtp') noteApproved(me, payload.message); // the contacts are told that it is you (lib/same-person)
        toast.success(tr("Approved on {deviceLabel}.", { deviceLabel: req.deviceLabel }));
        tellApproval({ deviceId: req.deviceId, kind: payload.kind, ok: true, history: ask.what === 'chats' && sendHistory });
        setCurrent(null);
      } catch (e: any) {
        const m = String(e?.message || '');
        const cancelled = e?.name === 'NotAllowedError' || e?.name === 'AbortError' || /not allowed|cancel|abort/i.test(m);
        // Codes of our own (NO_PRF, DEVICE_RECORD…) are for the log, never for the person.
        const say = !m || /^[A-Z_]+$/.test(m) ? tr("This phone could not unlock your account. Close Ledger Chat, open it again and tap Approve.") : m;
        toast.error(cancelled ? tr("Face ID was cancelled. Tap Approve to try again.") : say);
      } finally {
        setBusy(false);
      }
      return;
    }
    if (!isConnected || !address) {
      // The wallet session on this phone has ended: reconnect it, then tap Approve again.
      toast.message(tr("Reconnect your wallet, then tap Approve again."));
      try { openAppKit(); } catch { /* no modal */ }
      return;
    }
    if (address.toLowerCase() !== me) {
      toast.error(tr("The wallet connected on this phone is not the one of this account. Switch accounts in your wallet."));
      return;
    }
    const mine = ++attempt.current;
    setBusy(true);
    setWalletWait(true);
    try {
      // Start the request, then try to open the wallet app from this tap. iOS often blocks that from a timer,
      // so the sheet also shows an "Open <wallet>" link the person taps themselves (a real tap always works).
      const pending = payload.kind === 'xmtp'
        ? signMessageAsync({ message: payload.message })
        : signTypedDataAsync((ask.what === 'wallet' ? ask.typedData : null) as any);
      const injected = typeof window !== 'undefined' && !!(window as any).ethereum;
      if (isMobileDevice() && !injected) setTimeout(() => openMobileWalletApp(connector?.name), 150);
      let timer: ReturnType<typeof setTimeout> | undefined;
      const timeout = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('WALLET_TIMEOUT')), WALLET_WAIT_MS); });
      const signature = await Promise.race([pending, timeout]).finally(() => clearTimeout(timer));
      if (mine !== attempt.current) return; // cancelled or declined meanwhile
      const sealed = await seal(peer.key, `ans|${req.id}|${req.kind}`, { signature });
      keepHistoryChoice(payload);
      const r = await post({ action: 'answer', id: req.id, ...sealed });
      if (!(await took(r))) return;
      if (payload.kind === 'xmtp') noteApproved(me, payload.message);
      toast.success(tr("Approved on {deviceLabel}.", { deviceLabel: req.deviceLabel }));
      tellApproval({ deviceId: req.deviceId, kind: payload.kind, ok: true, history: ask.what === 'chats' && sendHistory });
      setCurrent(null);
    } catch (e: any) {
      if (mine !== attempt.current) return;
      const m = String(e?.shortMessage || e?.message || '');
      if (m === 'WALLET_TIMEOUT') toast.error(tr("Your wallet did not answer. Open it, check for a signature request from ledgerchat.org, or reconnect it, then tap Approve again."));
      else toast.error(/reject|denied|cancel/i.test(m) ? tr("You declined in your wallet.") : m || tr("Could not sign."));
      if (/reject|denied|cancel/i.test(m)) await decline();
    } finally {
      if (mine === attempt.current) { setBusy(false); setWalletWait(false); }
    }
  }, [current, busy, isConnected, address, me, signMessageAsync, signTypedDataAsync, connector, decline, openAppKit, tr, keepHistoryChoice, sendHistory]);

  if (!current) return null;
  const { ask } = current;
  const purpose = ask.what === 'remove'
    ? { title: 'Sign other devices out of your chats', body: 'Your computer asks to remove other devices of yours from your encrypted chats. How many: {n}. Your account can have ten at a time. If you did not ask for this on your computer, decline it.' }
    : SIGN_PURPOSE[current.req.kind];
  const passkey = isPasskeySession(me);
  // The wallet this account signs with, and a link that opens it (an app scheme only, lib/auth/wallet-links).
  const walletApp = passkey ? null : detectConnectedMobileWallet(connector?.name);
  const walletName = walletApp?.name && walletApp.name !== 'Wallet App' ? walletApp.name : tr('your wallet');
  const walletHref = walletApp && isMobileDevice() ? safeNativeWalletLink(walletApp.deepLink) : null;
  return (
    <TopSheet labelledBy="link-approve-title" testId="link-approve">
        <div className="flex items-start justify-between gap-3">
          <span className="lg-recessed w-10 h-10 rounded-xl bg-[#f2ede4] flex items-center justify-center"><Laptop size={19} /></span>
          <button type="button" aria-label={tr("Decline")} onClick={decline} className="w-8 h-8 rounded-full hover:bg-[#f2ede4] flex items-center justify-center"><X size={16} /></button>
        </div>
        <h2 id="link-approve-title" className="mt-3 text-[17px] font-semibold text-[#141900]">{tr(purpose.title)}</h2>
        <p className="mt-1 text-[13px] text-[#4b4f3b]">{tr("{0} · linked computer", { 0: <strong>{current.req.deviceLabel}</strong> })}</p>
        {walletWait ? (
          <div data-testid="link-wallet-wait" aria-live="polite">
            <p className="mt-3 text-[15px] font-medium text-[#141900]">{tr("Accept the request in {wallet}", { wallet: walletName })}</p>
            <ol className="mt-2 space-y-1.5 text-[14px] leading-[1.5] text-[#4b4f3b] list-decimal pl-5">
              <li>{tr("Open {wallet}.", { wallet: walletName })}</li>
              <li>{tr("Accept the signature request from ledgerchat.org. It is a message, not a payment.")}</li>
              <li>{tr("Come back to Ledger Chat. Your computer opens its chats by itself.")}</li>
            </ol>
            {walletHref ? (
              <a href={walletHref} className="lg-ink mt-4 w-full h-11 rounded-xl bg-[#141900] text-white text-[14px] font-medium flex items-center justify-center gap-2">
                <ExternalLink size={15} aria-hidden="true" />{tr("Open {wallet}", { wallet: walletName })}
              </a>
            ) : null}
            <div className="mt-2 flex gap-2">
              <button type="button" onClick={stopWaiting} className="flex-1 h-11 rounded-xl border border-[#e8e8e6] text-[14px] hover:bg-[#f2ede4]">{tr("Cancel")}</button>
              <button type="button" onClick={() => { stopWaiting(); try { openAppKit(); } catch { /* no modal */ } }} className="flex-1 h-11 rounded-xl border border-[#e8e8e6] text-[14px] hover:bg-[#f2ede4]">{tr("Reconnect wallet")}</button>
            </div>
            <p className="mt-3 flex items-center gap-2 text-[12px] text-[#626554]"><Loader2 size={13} className="animate-spin" aria-hidden="true" />{tr("Waiting for your wallet…")}</p>
          </div>
        ) : (
          <>
            <p className="mt-3 text-[14px] leading-[1.55] text-[#4b4f3b]">{tr(purpose.body, { n: ask.what === 'remove' ? ask.devices : 0 })}</p>
            {ask.what === 'remove' && ask.thisPhone ? <p className="mt-2 text-[14px] font-medium leading-[1.55] text-[#141900]">{tr('This phone is one of them: its chats would close.')}</p> : null}
            {passkey ? null : (
              <p className="mt-3 rounded-xl bg-[#f9f3ea] px-3 py-2.5 text-[13px] leading-[1.5] text-[#292e17]">
                {tr("Your account signs with {wallet}. After you tap Approve, open {wallet}, accept the signature request and come back here.", { wallet: walletName })}
              </p>
            )}
            {ask.what === 'chats' ? (
              <div className="mt-4 flex items-center gap-3 rounded-2xl border border-[#e8e8e6] px-4 py-3" data-testid="link-send-history">
                <span className="min-w-0 flex-1">
                  <span className="block text-[14px] font-medium text-[#141900]">{tr("Send my earlier messages too")}</span>
                  <span className="mt-0.5 block text-[12.5px] leading-[1.45] text-[#626554]">{tr("They go from this phone to your computer, end-to-end encrypted. Without them, your chats open empty there.")}</span>
                </span>
                <LdSwitch checked={sendHistory} onChange={setSendHistory} label={tr("Send my earlier messages too")} disabled={busy} />
              </div>
            ) : null}
            <p className="mt-3 text-[12px] text-[#626554]">{tr("Sent end-to-end encrypted. Not this computer? Decline and unlink it in Settings → Linked devices.")}</p>
            <div className="mt-5 flex gap-2">
              <button type="button" onClick={decline} className="flex-1 h-11 rounded-xl border border-[#e8e8e6] text-[14px] hover:bg-[#f2ede4]">{tr("Decline")}</button>
              <button type="button" onClick={approve} disabled={busy} className="lg-ink flex-1 h-11 rounded-xl bg-[#141900] text-white text-[14px] font-medium flex items-center justify-center gap-2">
                {busy ? <Loader2 size={15} className="animate-spin" aria-hidden="true" /> : null}
                {passkey ? tr("Approve with Face ID") : tr("Approve")}</button>
            </div>
          </>
        )}
    </TopSheet>
  );
}

/** Forget a computer on this phone after unlinking it. */
export function forgetPeer(deviceId: string) { removePeer(deviceId); }
