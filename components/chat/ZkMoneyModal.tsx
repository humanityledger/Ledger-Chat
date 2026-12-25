'use client';

/**
 * ZkMoneyModal: "Private payment" from inside a conversation (R-11).
 *
 * In a DM the payee is the peer's pinned Aztec address, never typed, and the
 * payment goes through sendDirectPrivatePayment (lib/payments/direct-private.ts):
 * on Aztec Alpha it needs a G7 proof that verifies now, the risk
 * acknowledgement and a per-token cap. The posted message is a structured
 * payment (lib/payments/payment-message.ts) with the transaction hash, not the amount. Outside a DM (communities) the typed-address
 * wallet sheet is offered on the test network only; on Alpha it is refused.
 */

import { unconfirmedTxHash } from '@/lib/aztec/wallet/unconfirmed';
import { toast } from 'sonner';
import React, { useEffect, useRef, useState } from 'react';
import { singleFlight } from '@/lib/aztec/single-flight';
import { AnimatePresence, motion } from 'framer-motion';
import { Check } from 'lucide-react';
import { isPrivateFeeUnavailable } from '@/lib/aztec/private-fees';
import { PublicFeeConsent } from '@/components/zk/wallet/PublicFeeConsent';
import { PrivateWalletPanel } from '@/components/zk/PrivateWalletPanel';
import { getPrivateWallet, humanError, type WalletSnapshot } from '@/lib/aztec/wallet/client';
import { AZTEC_WALLET_CONFIG, NO_PRIVATE_TOKENS_MESSAGE, networkLabel, tokenConfig, type TokenConfig, type TokenKey } from '@/lib/aztec/wallet/config';
import { usePrivateTokens } from '@/hooks/usePrivateTokens';
import { PEER_BINDING_EVENT, payBlocker, saysBlocker } from '@/lib/payments/address-share';
import { VIEWING_WANTED_EVENT } from '@/lib/payments/viewing-signals';
import { buildPaymentMessage } from '@/lib/payments/payment-message';
import { rememberPaidRequest } from '@/lib/payments/paid-requests';
import { balanceProblem, recipientProblem } from '@/lib/payments/send-checks';
import { betaApplies, checkBetaRecipient, type RecipientAnswer } from '@/lib/beta/cusdc-beta-client';
import type { PayPrefill } from '@/lib/payments/request-draft';
import { AlphaRiskAck, NO_ACK, acked } from './AlphaRiskAck';
import { ProvingMemoryNote } from './ProvingMemoryNote';
import { ProvingStatus } from './ProvingStatus';
import { PaymentDisclosure } from './PaymentDisclosure';
import { paymentDisclosure } from '@/lib/payments/disclosure';
import { useAddressFingerprint } from './useAddressFingerprint';
import { useValueMode } from '@/lib/aztec/useValueMode';
import { cleanAmount, effectiveToken } from '@/components/zk/wallet/walletLogic';
import { pausedMessage } from '@/lib/aztec/value-mode';
import { useT } from '@/lib/i18n/client';
import { TokenSelectMark } from '@/components/tokens/TokenLogo';

const ALPHA = AZTEC_WALLET_CONFIG.network === 'mainnet';

interface ZkMoneyModalProps {
  isOpen: boolean;
  onClose: () => void;
  myAddress: string;
  recipientAddress?: string;
  recipientName?: string;
  communityName?: string;
  /** XMTP inbox of the DM peer; without it there is no pinned payee. */
  dmPeerInboxId?: string;
  /** Our own XMTP inbox, for the G7 proof check. */
  selfInboxId?: string;
  /** Paying a request (components/chat/PaymentRequestCard.tsx): token and amount fixed, the request named in the payment. */
  prefill?: PayPrefill;
  /** Receives the chat message to post once the payment is confirmed. */
  onSuccess: (message: string, result: { txHash: string; token: TokenKey }) => void;
  /** Posts an address request in this chat (lib/payments/address-share.ts); resolves true once handed to XMTP. */
  onAskAddress?: () => Promise<boolean | void> | boolean | void;
  /** Opens the private wallet when it is closed. */
  onOpenWallet?: () => void;
}

export const ZkMoneyModal: React.FC<ZkMoneyModalProps> = ({ isOpen, onClose, myAddress, recipientAddress, recipientName, dmPeerInboxId, selfInboxId, prefill, onSuccess, onAskAddress }) => {
  const tr = useT();
  // cUSDC for beta members is listed as soon as the server confirms it, not at the next wallet refresh.
  const { tokens, checking } = usePrivateTokens();
  const [wallet, setWallet] = useState<WalletSnapshot | null>(() => (typeof window === 'undefined' ? null : getPrivateWallet().state));
  useEffect(() => getPrivateWallet().subscribe(setWallet), []);
  const ready = wallet?.phase === 'ready';
  // A structured payment (lib/payments/payment-message.ts): the chat shows it as a card whose status
  // comes from each person's own wallet. The amount is never in the message.
  const posted = (txHash: string, token: TokenKey) => {
    const t = tokenConfig(token);
    onSuccess(
      buildPaymentMessage({ network: AZTEC_WALLET_CONFIG.network, token: { symbol: t.symbol, address: t.address }, txHash, sender: getPrivateWallet().state.aztecAddress, requestId: prefill?.requestId }),
      { txHash, token },
    );
    if (prefill) rememberPaidRequest(prefill.requestId, txHash);
  };

  let body: React.ReactNode;
  if (dmPeerInboxId && ready && checking) {
    body = <div className="h-full bg-white p-5 pt-[max(1.25rem,env(safe-area-inset-top))] text-[14px] text-[#4b4f3b]" role="status">{tr("Checking your cUSDC access…")}</div>;
  } else if (dmPeerInboxId && ready && !tokens.length) {
    // Alpha with Fee Juice only: no token to pay with yet, so no payment form.
    body = (
      <div className="h-full bg-white p-5 pt-[max(1.25rem,env(safe-area-inset-top))] text-[14px] text-[#4b4f3b]">
        {NO_PRIVATE_TOKENS_MESSAGE}
        <button type="button" className="icon-btn mt-4 block h-10 px-4 rounded-full bg-[#141900] lg-ink text-white font-semibold" onClick={onClose}>{tr("Close")}</button>
      </div>
    );
  } else if (dmPeerInboxId && ready) {
    body = <DirectPaymentForm tokens={tokens} dmPeerInboxId={dmPeerInboxId} selfInboxId={selfInboxId ?? ''} peerName={recipientName} peerAddress={recipientAddress} balances={wallet?.balances} feeJuice={wallet?.feeJuice} prefill={prefill} onClose={onClose} onPaid={posted} onAskAddress={onAskAddress} />;
  } else if (dmPeerInboxId || !ALPHA) {
    // Wallet not open yet (DM: only to open it, no typed-address payment posted), or a test-network community.
    body = <PrivateWalletPanel address={myAddress} onClose={onClose} initialSheet={dmPeerInboxId ? null : 'send'} onPaymentSent={dmPeerInboxId ? undefined : ({ txHash, token }) => posted(txHash, token)} />;
  } else {
    body = (
      <div className="h-full bg-white p-5 pt-[max(1.25rem,env(safe-area-inset-top))] text-[14px] text-[#4b4f3b]">
        {tr("On")}{" "}{tr(networkLabel())}{tr(", private payments from a chat go only to a verified address, in a direct conversation.")}
        <button type="button" className="icon-btn mt-4 block h-10 px-4 rounded-full bg-[#141900] lg-ink text-white font-semibold" onClick={onClose}>{tr("Close")}</button>
      </div>
    );
  }

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          className="lg-scrim fixed inset-0 z-[600] flex items-stretch justify-end"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <div className="h-full w-full max-w-[420px]" onClick={(e) => e.stopPropagation()}>
            {body}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

function DirectPaymentForm({ tokens, dmPeerInboxId, selfInboxId, peerName, peerAddress, balances, feeJuice, prefill, onClose, onPaid, onAskAddress }: { tokens: readonly TokenConfig[]; dmPeerInboxId: string; selfInboxId: string; peerName?: string; peerAddress?: string; balances?: WalletSnapshot['balances']; feeJuice?: WalletSnapshot['feeJuice']; prefill?: PayPrefill; onClose: () => void; onPaid: (txHash: string, token: TokenKey) => void; onAskAddress?: ZkMoneyModalProps['onAskAddress'] }) {
  const tr = useT();
  const [payee, setPayee] = useState<{ address?: string; verified: boolean; viewing?: boolean } | null>(null);
  // Read on every render: cUSDC is listed for beta members once their membership is known (walletLogic.effectiveToken).
  const [chosen, setToken] = useState<TokenKey | null>(prefill?.token ?? null);
  const token = effectiveToken(chosen, tokens, balances ?? [], 'private', (tokens[0]?.key ?? 'CUSDC') as TokenKey);
  const [amount, setAmount] = useState(prefill?.amount ?? '');
  const [ack, setAck] = useState(NO_ACK);
  // E-412: a payment naming this request is already in the chat; paying again needs a deliberate yes.
  const [confirmedUnpaid, setConfirmedUnpaid] = useState(false);
  const needsUnpaidConfirm = !!prefill?.maybePaidElsewhere && !confirmedUnpaid;
  const [confirmedFingerprint, setConfirmedFingerprint] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [startedAt, setStartedAt] = useState(0);
  const fingerprint = useAddressFingerprint(payee?.address);

  // Read again when this chat records the other person's address (they shared it after being asked).
  const [bindingRev, setBindingRev] = useState(0);
  useEffect(() => {
    const on = () => setBindingRev((n) => n + 1);
    window.addEventListener(PEER_BINDING_EVENT, on);
    return () => window.removeEventListener(PEER_BINDING_EVENT, on);
  }, []);
  useEffect(() => {
    setAck(NO_ACK); // per payment and per chat, never persisted
    setConfirmedFingerprint(false);
  }, [dmPeerInboxId, selfInboxId]);
  useEffect(() => {
    let live = true;
    import('@/lib/aztec/peer-binding')
      .then(async (pb) => pb.verifiedPeerBinding(pb.localStoragePeerBindingStore(), dmPeerInboxId, selfInboxId, await pb.sdkBindingCrypto(), getPrivateWallet().bindingContext()))
      .then((b) => live && setPayee(b))
      .catch(() => live && setPayee({ verified: false }));
    return () => {
      live = false;
    };
  }, [dmPeerInboxId, selfInboxId, bindingRev]);
  // G7 v3 (hooks/useViewingTalk.ts): their device is asked while this form is open; undefined when the build does not ask.
  const unseen = payee?.viewing === false;
  useEffect(() => {
    if (!unseen) return;
    const ask = () => { window.dispatchEvent(new CustomEvent(VIEWING_WANTED_EVENT, { detail: { peerInboxId: dmPeerInboxId } })); };
    ask();
    const again = setInterval(ask, 60_000); // a question that still waits is not sent twice (viewing-talk.ts)
    return () => clearInterval(again);
  }, [unseen, dmPeerInboxId]);
  const [asked, setAsked] = useState<'no' | 'asking' | 'asked' | 'failed'>('no');
  const ask = async () => {
    if (!onAskAddress || asked === 'asking') return;
    setAsked('asking');
    try {
      const ok = await onAskAddress();
      setAsked(ok === false ? 'failed' : 'asked');
    } catch {
      setAsked('failed');
    }
  };

  // cUSDC in the closed beta: the recipient must be a member too, or they could not see the payment.
  const betaToken = token === 'CUSDC' && betaApplies();
  const [recipient, setRecipient] = useState<RecipientAnswer | null>(null);
  useEffect(() => {
    setRecipient(null);
    if (!betaToken) return;
    let live = true;
    checkBetaRecipient(peerAddress ?? '').then((a) => live && setRecipient(a));
    return () => {
      live = false;
    };
  }, [betaToken, peerAddress]);
  const recipientIssue = betaToken ? recipientProblem(recipient, peerName || 'This person') : null;
  const t = tokens.find((x) => x.key === token);
  const lowBalance = t ? balanceProblem(amount, t, balances?.find((b) => b.key === token)) : null;

  // G7 on every network; the fingerprint check is an extra out-of-band confirmation, never a substitute.
  const valueMode = useValueMode();
  const paused = pausedMessage(valueMode);
  // What the payment reveals and what its fee can be, before confirming (lib/payments/disclosure.ts).
  const disclosure = paymentDisclosure({ network: AZTEC_WALLET_CONFIG.network, peerName: peerName || '', fee: feeJuice ? { balance: feeJuice.balance, minForTx: feeJuice.minForTx, plan: feeJuice.plan } : undefined });
  const blockedFor = (a: typeof ack) => !!disclosure.feeProblem || !!paused || !!recipientIssue || !!lowBalance || !payee?.address || !payee.verified || !fingerprint || !confirmedFingerprint || (ALPHA && !acked(a));
  const blocked = blockedFor(ack);
  // Why the button is off, in one sentence, with the action that fixes it when there is one.
  const blocker = payBlocker({
    who: peerName || 'This person',
    payee,
    amount,
    amountProblem: lowBalance,
    otherProblem: paused ?? (recipientIssue && !recipientIssue.checking ? recipientIssue.text : null) ?? disclosure.feeProblem ?? null,
    fingerprintConfirmed: !!fingerprint && confirmedFingerprint,
    ackNeeded: ALPHA,
    acked: acked(ack),
  });
  const once = useRef(singleFlight()).current; // 4.19: a double tap never pays twice
  // A-9: the acknowledgement of the payment that stopped because private fees were unusable, kept so
  // the same payment can be sent again once the person confirms paying the fee from their account.
  const [feeAsk, setFeeAsk] = useState<{ ack: typeof ack } | null>(null);
  // The card answers for the payment that stopped: a new amount, token or chat takes it away, so the
  // kept acknowledgement can never send a different payment.
  useEffect(() => { setFeeAsk(null); }, [amount, token, dmPeerInboxId, selfInboxId]);
  const send = (publicFeePayerConfirmed = false) => once(async () => {
    if (publicFeePayerConfirmed !== true) publicFeePayerConfirmed = false; // never an event object
    const useAck = publicFeePayerConfirmed && feeAsk ? feeAsk.ack : ack;
    if (busy || blockedFor(useAck) || needsUnpaidConfirm) return;
    setBusy(true);
    setError(null);
    setFeeAsk(null);
    setStartedAt(Date.now());
    try {
      const { sendDirectPrivatePayment } = await import('@/lib/payments/direct-private');
      const { txHash } = await sendDirectPrivatePayment({ token, amount, dmPeerInboxId, selfInboxId, ack: useAck, publicFeePayerConfirmed, confirmedPayee: payee?.address });
      onPaid(txHash, token);
      onClose();
    } catch (e) {
      // W24: handed to the network but not confirmed in time. It may still go through: the payment
      // is announced with its hash (the cards on both sides follow the network) and the request is
      // marked as being paid, so nobody pays it twice.
      const pendingHash = unconfirmedTxHash(e);
      if (pendingHash) {
        onPaid(pendingHash, token);
        toast.info(tr("Sent, not confirmed yet. The chat shows it as waiting until the network includes it."));
        onClose();
      } else if (isPrivateFeeUnavailable(e)) setFeeAsk({ ack: useAck });
      else setError(tr("{humanError} Nothing was sent unless your wallet activity shows the transaction.", { humanError: humanError(e) }));
    } finally {
      setBusy(false);
      setAck(NO_ACK);
    }
  });

  const field = 'lg-pill w-full h-11 rounded-xl border border-[#e8e8e6] px-3 text-[16px] text-[#141900] bg-white';
  const who = peerName || 'This person';

  return (
    <div className="h-full overflow-y-auto overscroll-contain bg-white p-5 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-4" role="dialog" aria-label={tr("Private payment")}>
      <h2 className="text-[17px] font-semibold text-[#141900]">{tr("Private payment")}</h2>
      <p className="text-[13px] text-[#626554] leading-snug">
        {payee === null
          ? tr("Checking the saved address…")
          : !payee.address
            ? tr("{who} has not shared an Aztec address in this chat yet.", { who })
            : tr("To {who}:", { who })}
      </p>
      {payee && (!payee.address || !payee.verified) && onAskAddress && (
        <div className="rounded-xl border border-[#e8e8e6] bg-[#f9f3ea] p-3" data-testid="ask-address">
          <p className="text-[13px] text-[#4b4f3b] leading-snug">
            {asked === 'asked'
              ? tr("Asked. When {who} taps Share, this form updates by itself.", { who })
              : tr("Ask {who} for their address. They share it with one tap; nothing else is shared.", { who })}
          </p>
          <button type="button" className="lg-ink mt-2.5 w-full min-h-[40px] rounded-full bg-[#141900] text-white text-[13.5px] font-semibold disabled:opacity-60" disabled={asked === 'asking'} onClick={() => { void ask(); }}>
            {asked === 'asking' ? tr("Asking…") : asked === 'asked' ? tr("Ask again") : tr("Ask {who} for their address", { who })}
          </button>
          {asked === 'failed' && <p role="alert" className="mt-1.5 text-[12.5px] text-[#a82e25]">{tr("The request was not sent. Check your connection and try again.")}</p>}
        </div>
      )}

      {payee?.address && (
        <div className="rounded-xl border border-[#e8e8e6] bg-[#f9f3ea] p-3 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-medium text-[#4b4f3b]">{tr("Recipient Aztec Address")}</span>
            <span className={`text-[12px] font-semibold px-2 py-0.5 rounded-full ${payee.verified ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-amber-50 text-amber-700 border border-amber-200'}`}>
              {payee.verified ? <span className="inline-flex items-center gap-1"><Check className="w-3 h-3" aria-hidden="true" />{tr("Verified (G7)")}</span> : tr("Not verified: payment blocked")}
            </span>
          </div>
          <div className="flex items-center justify-between font-mono text-[12px] text-[#141900] lg-card rounded-lg px-2.5 py-1.5">
            <span className="truncate mr-2">{payee.address.slice(0, 14)}…{payee.address.slice(-10)}</span>
            {fingerprint && (
              <span className="font-bold px-1.5 py-0.5 rounded bg-gray-100 text-gray-800 flex-shrink-0" title={tr("Address fingerprint (SHA-256)")}>{tr("FP: {fingerprint}", { fingerprint })}
              </span>
            )}
          </div>
          <p className="text-[12px] text-[#626554] leading-tight">{tr("Verification confirms control of the signing key. For large amounts, always confirm this fingerprint directly with {who}.", { who })}</p>
          {payee.viewing && <p className="text-[12px] text-[#3d6b00] leading-tight" data-testid="viewing-shown">{tr("{who}'s device also showed that it can read what you send to this address.", { who })}</p>}
          <label className="flex items-start gap-2 pt-1 cursor-pointer select-none">
            <input
              type="checkbox"
              className="mt-0.5 rounded border-gray-300 text-black focus:ring-black"
              checked={confirmedFingerprint}
              onChange={(e) => setConfirmedFingerprint(e.target.checked)}
              disabled={busy}
            />
            <span className="text-[12px] text-[#4b4f3b]">{tr("I confirm the recipient fingerprint ({fingerprint}) matches {who}", { fingerprint, who })}
            </span>
          </label>
        </div>
      )}

      <label className="block text-[13px] text-[#4b4f3b]">
        {tr("Token")}
        <span className="block mt-1">
          <TokenSelectMark symbol={tokens.find((t) => t.key === token)?.symbol}>
            <select className={field} value={token} disabled={busy || !!prefill} onChange={(e) => setToken(e.target.value as TokenKey)}>
              {tokens.map((t) => (
                <option key={t.key} value={t.key}>{ALPHA ? tr(t.symbol) : tr("{symbol} (test)", { symbol: t.symbol })}</option>
              ))}
            </select>
          </TokenSelectMark>
        </span>
      </label>
      <label className="block text-[13px] text-[#4b4f3b]">
        {tr("Amount")}
        <input className={`${field} mt-1`} inputMode="decimal" autoComplete="off" placeholder="0.00" value={amount} disabled={busy || !!prefill} onChange={(e) => setAmount(cleanAmount(e.target.value))} />
      </label>
      {prefill?.maybePaidElsewhere && (
        <div role="status" data-testid="maybe-paid-elsewhere" className="rounded-xl bg-[#fdf5e6] border border-[#f1dcb0] px-3 py-2 text-[13px] text-[#8f5b00]">
          <p>{tr("This chat already has a payment for this request, maybe from another of your devices. Check it before paying again.")}</p>
          <label className="mt-2 flex items-start gap-2">
            <input type="checkbox" className="mt-0.5" checked={confirmedUnpaid} disabled={busy} onChange={(e) => setConfirmedUnpaid(e.target.checked)} />
            <span>{tr("I checked: it is not paid yet")}</span>
          </label>
        </div>
      )}
      <PaymentDisclosure d={disclosure} />
      <ProvingMemoryNote />
      {ALPHA && <AlphaRiskAck kind="payment" value={ack} onChange={setAck} disabled={busy} />}
      {busy && <ProvingStatus label={tr("Checking the address, then proving the payment on this device")} startedAt={startedAt || Date.now()} />}
      {paused && <p role="status" className="rounded-xl bg-[#fdeeec] border border-[#f1c7c3] px-3 py-2 text-[13px] text-[#a82e25]">{paused}</p>}
      {recipientIssue && (
        <p role="status" data-testid="beta-recipient" className={recipientIssue.checking ? 'text-[13px] text-[#4b4f3b]' : 'rounded-xl bg-[#fdeeec] border border-[#f1c7c3] px-3 py-2 text-[13px] text-[#a82e25]'}>
          {tr(recipientIssue.text)}
        </p>
      )}
      {lowBalance && !busy && <p role="status" data-testid="low-balance" className="rounded-xl bg-[#fdeeec] border border-[#f1c7c3] px-3 py-2 text-[13px] text-[#a82e25]">{lowBalance}</p>}
      {blocker && !busy && saysBlocker(blocker) && (
        <p role="status" data-testid="pay-blocker" data-kind={blocker.kind} className="text-[13px] text-[#4b4f3b] leading-snug">{tr(blocker.text, blocker.vars)}</p>
      )}
      <button type="button" className="w-full min-h-[44px] rounded-full bg-[#141900] lg-ink text-white text-[14.5px] font-semibold disabled:opacity-50" disabled={busy || blocked || !amount || needsUnpaidConfirm} onClick={() => { void send(false); }}>
        {busy ? tr("Proving on this device…") : tr("Send privately")}
      </button>
      {feeAsk && <PublicFeeConsent busy={busy} onConfirm={() => { void send(true); }} onCancel={() => setFeeAsk(null)} />}
      {error && <p className="text-[13px] text-[#a82e25] bg-[#fdeeec] border border-[#f1c7c3] rounded-xl px-3 py-2" role="alert">{error}</p>}
      <button type="button" className="w-full min-h-[44px] text-[13.5px] text-[#4b4f3b]" disabled={busy} onClick={onClose}>{tr("Cancel")}</button>
    </div>
  );
}

export default ZkMoneyModal;
