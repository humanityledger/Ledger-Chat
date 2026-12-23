'use client';

/**
 * "Request a payment": ask the person in this conversation for a private payment
 * (lib/payments/payment-message.ts, hl.payment_request). The request names a token, an amount, an
 * optional note and an expiry; it carries no address. Whoever pays, pays the address pinned for
 * this conversation, through the same checks as any private payment.
 */

import React, { useEffect, useMemo, useState } from 'react';
import { parseAmountText } from '@/lib/aztec/wallet/amounts';
import { cleanAmount } from '@/components/zk/wallet/walletLogic';
import { AZTEC_WALLET_CONFIG, NO_PRIVATE_TOKENS_MESSAGE, networkLabel, type TokenKey } from '@/lib/aztec/wallet/config';
import { getPrivateWallet, humanError, type WalletSnapshot } from '@/lib/aztec/wallet/client';
import { usePrivateTokens } from '@/hooks/usePrivateTokens';
import { addressAnnouncement } from '@/lib/payments/address-share';
import { MAX_MEMO, buildPaymentRequest } from '@/lib/payments/payment-message';
import { REQUEST_VALIDITY, requestDraftProblem } from '@/lib/payments/request-draft';
import { useT } from '@/lib/i18n/client';
import { TokenSelectMark } from '@/components/tokens/TokenLogo';

const field = 'lg-pill w-full h-11 rounded-xl border border-[#e8e8e6] px-3 text-[16px] text-[#141900] bg-white';

/** Remembers, per device, which address this wallet already shared in a chat, so a second request does not repeat it. */
const SHARED_KEY = (peer: string) => `hl_shared_aztec_${peer.toLowerCase()}`;

export function PaymentRequestComposer({ peerName, initialAmount, dmPeerInboxId, selfInboxId, onClose, onSend, onOpenWallet }: {
  peerName?: string;
  /** From "/request 10". */
  initialAmount?: string;
  /** The other person's XMTP inbox and ours: the requester's address goes with the request, signed for this chat (G7). */
  dmPeerInboxId?: string;
  selfInboxId?: string;
  onClose: () => void;
  /** Resolves false when the message was not handed to XMTP. */
  onSend: (message: string) => Promise<boolean | void> | boolean | void;
  onOpenWallet?: () => void;
}) {
  const tr = useT();
  // cUSDC for beta members appears as soon as the server confirms it (hooks/usePrivateTokens.ts).
  const { tokens, checking } = usePrivateTokens();
  const alpha = AZTEC_WALLET_CONFIG.network === 'mainnet';
  const [wallet, setWallet] = useState<WalletSnapshot>(() => getPrivateWallet().state);
  useEffect(() => getPrivateWallet().subscribe(setWallet), []);
  const ready = wallet.phase === 'ready' && !!wallet.aztecAddress;
  // The choice holds while listed; cUSDC first when it is.
  const [chosenKey, setKey] = useState<TokenKey | ''>('');
  const key: TokenKey | '' = tokens.some((t) => t.key === chosenKey) ? chosenKey : (tokens.find((t) => t.key === 'CUSDC')?.key ?? tokens[0]?.key ?? '');
  const [amount, setAmount] = useState(initialAmount ?? '');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [memo, setMemo] = useState('');
  const [validity, setValidity] = useState<number>(REQUEST_VALIDITY[1].ms);
  const token = tokens.find((t) => t.key === key);

  const units = useMemo(() => {
    if (!token || !amount.trim()) return null;
    try {
      return parseAmountText(amount, token.decimals);
    } catch {
      return null;
    }
  }, [amount, token]);
  const cap = token ? AZTEC_WALLET_CONFIG.agreementCaps[token.address.toLowerCase()] : undefined;
  const problem = token ? requestDraftProblem({ units, cap, alpha }) : checking ? null : NO_PRIVATE_TOKENS_MESSAGE;

  // The payer pays the address shared in this chat: the requester's goes first, unless this device
  // already shared the same one here. Then the request itself.
  const send = async () => {
    if (problem || !token || units === null || sending || !ready) return;
    setSending(true);
    setError(null);
    try {
      const peer = dmPeerInboxId ?? '';
      let already: string | null = null;
      try { already = peer ? localStorage.getItem(SHARED_KEY(peer)) : null; } catch { /* private mode */ }
      if (peer && already !== wallet.aztecAddress?.toLowerCase()) {
        const ann = await addressAnnouncement(getPrivateWallet(), selfInboxId, dmPeerInboxId);
        if ((await onSend(ann)) === false) throw new Error(tr('Your address could not be shared. Check your connection and try again.'));
        try { localStorage.setItem(SHARED_KEY(peer), String(wallet.aztecAddress).toLowerCase()); } catch { /* private mode */ }
      }
      const sent = await onSend(buildPaymentRequest({ network: AZTEC_WALLET_CONFIG.network, token: { symbol: token.symbol, address: token.address }, amount: units, memo, validForMs: validity }));
      if (sent === false) throw new Error(tr('The request was not sent. Check your connection and try again.'));
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : humanError(e));
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="lg-scrim fixed inset-0 z-[600] flex items-stretch justify-end" onClick={onClose}>
      <div
        className="h-full w-full max-w-[420px] overflow-y-auto bg-white p-5 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-4"
        role="dialog"
        aria-label={tr("Request a payment")}
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="text-[17px] font-semibold text-[#141900]">{tr("Request a payment")}</h2>
        <p className="text-[13px] text-[#626554] leading-snug">
          {tr("{value} can pay it privately on {networkLabel}. The payment goes to the address verified in this chat.", { value: peerName || tr("This person"), networkLabel: tr(networkLabel()) })}</p>
        <label className="block text-[13px] text-[#4b4f3b]">
          {tr("Token")}
          <span className="block mt-1">
            <TokenSelectMark symbol={token?.symbol}>
              <select className={field} value={key} onChange={(e) => setKey(e.target.value as TokenKey)} disabled={!tokens.length || sending}>
                {tokens.map((t) => <option key={t.key} value={t.key}>{alpha ? t.symbol : tr("{symbol} (test)", { symbol: t.symbol })}</option>)}
              </select>
            </TokenSelectMark>
          </span>
        </label>
        <label className="block text-[13px] text-[#4b4f3b]">
          {tr("Amount")}
          <input className={`${field} mt-1`} inputMode="decimal" autoComplete="off" placeholder="0.00" value={amount} onChange={(e) => setAmount(cleanAmount(e.target.value))} />
        </label>
        <label className="block text-[13px] text-[#4b4f3b]">
          {tr("Note (optional)")}
          <input className={`${field} mt-1`} maxLength={MAX_MEMO} autoComplete="off" value={memo} onChange={(e) => setMemo(e.target.value)} />
        </label>
        <label className="block text-[13px] text-[#4b4f3b]">
          {tr("Valid for")}
          <select className={`${field} mt-1`} value={validity} onChange={(e) => setValidity(Number(e.target.value))}>
            {REQUEST_VALIDITY.map((v) => <option key={v.ms} value={v.ms}>{tr(v.label)}</option>)}
          </select>
        </label>
        {checking && <p role="status" className="text-[13px] text-[#4b4f3b]">{tr("Checking your cUSDC access…")}</p>}
        {!token && !checking && <p role="status" data-testid="request-no-token" className="text-[13px] text-[#7a2d24]">{tr(NO_PRIVATE_TOKENS_MESSAGE)}</p>}
        {token && amount.trim() && problem && <p role="status" className="text-[13px] text-[#7a2d24]">{tr(problem)}</p>}
        {token && !ready && (
          <div className="rounded-xl border border-[#e8e8e6] bg-[#f9f3ea] p-3" data-testid="request-open-wallet">
            <p className="text-[13px] text-[#4b4f3b] leading-snug">{tr("Open your private wallet first: your Aztec address goes with the request, so {value} can pay you.", { value: peerName || tr("This person") })}</p>
            {onOpenWallet && (
              <button type="button" className="lg-ink mt-2.5 h-10 px-4 rounded-full bg-[#141900] text-white text-[13.5px] font-semibold" onClick={onOpenWallet}>{tr("Open private wallet")}</button>
            )}
          </div>
        )}
        {error && <p role="alert" className="text-[13px] text-[#7a2e12] bg-[#fdf0eb] border border-[#f5d3c4] rounded-xl px-3 py-2">{error}</p>}
        <button type="button" className="w-full min-h-[44px] rounded-full bg-[#141900] lg-ink text-white text-[14.5px] font-semibold disabled:opacity-50" disabled={!!problem || !token || !amount.trim() || !ready || sending} onClick={() => { void send(); }}>
          {sending ? tr("Sending…") : tr("Send request")}
        </button>
        <button type="button" className="w-full min-h-[44px] text-[13.5px] text-[#4b4f3b]" onClick={onClose}>{tr("Cancel")}</button>
      </div>
    </div>
  );
}

export default PaymentRequestComposer;
