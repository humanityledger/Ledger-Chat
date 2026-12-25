'use client';

/**
 * "Private agreement" from the chat's attach menu: share your Aztec address
 * with the person in this conversation, or open an escrow or a payment
 * stream to them on the Aztec test network.
 *
 * Opening an agreement needs the peer's Aztec address, pinned from their own
 * announcement in this DM (lib/aztec/peer-binding.ts); it is never typed by
 * hand here, so an invitation can only go to the address this person gave.
 * The invitation (which carries the agreement's secrets) is handed to the
 * chat to post in this DM only.
 */

import { FEE_PRIVACY } from '@/lib/landing/content';
import { PLANNED_TOKENS } from '@/lib/payments/assets';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { singleFlight } from '@/lib/aztec/single-flight';
import { X, KeyRound, Lock, Waves } from 'lucide-react';
import { localStoragePeerBindingStore, peerAztecAddress } from '@/lib/aztec/peer-binding';
import { getPrivateWallet, humanError, type WalletSnapshot } from '@/lib/aztec/wallet/client';
import { AZTEC_WALLET_CONFIG, NO_PRIVATE_TOKENS_MESSAGE, networkLabel, type TokenConfig } from '@/lib/aztec/wallet/config';
import { usePrivateTokens } from '@/hooks/usePrivateTokens';
import { PEER_BINDING_EVENT, addressAnnouncement } from '@/lib/payments/address-share';
import { AlphaRiskAck, NO_ACK, acked } from './AlphaRiskAck';
import { ProvingMemoryNote } from './ProvingMemoryNote';
import { ProvingStatus } from './ProvingStatus';
import { STREAM_START_SLACK, streamTerms } from '@/lib/aztec/stream-terms';
import { formatUnits, parseAmountText } from '@/lib/aztec/wallet/amounts';
import { cleanAmount } from '@/components/zk/wallet/walletLogic';
import { useValueMode } from '@/lib/aztec/useValueMode';
import { pausedMessage } from '@/lib/aztec/value-mode';
import { ALPHA_MAX_AMOUNT, TREASURY_ADDRESS_SET, contractQuote } from '@/lib/protocol/fees';
import { deployRefusal } from '@/lib/protocol/agreement-gate';
import { hasInternalRelease } from '@/lib/protocol/internal-release';
import mainnetRecord from '@/deployments/aztec-mainnet.json';
import pendingRecompile from '@/deployments/aztec-pending-recompile.json';
import { useT } from '@/lib/i18n/client';

const ALPHA = AZTEC_WALLET_CONFIG.network === 'mainnet';
/**
 * Real value (cUSDC) goes into escrow or stream contracts only with an audit or an internal
 * release of scope agreements-cusdc (lib/aztec/agreement-policy.ts, ADR 007). Read from the current list, so it follows the beta answer.
 */
export function agreementTokens(tokens: readonly TokenConfig[]): TokenConfig[] {
  return tokens.filter(
    (t) => !ALPHA || !!(mainnetRecord as { audit?: unknown }).audit || hasInternalRelease(mainnetRecord, 'agreements-cusdc') || !PLANNED_TOKENS.some((p) => p.address.toLowerCase() === t.address.toLowerCase()),
  );
}
const NO_AGREEMENT_TOKENS_MESSAGE = 'Escrows and streams in cUSDC are not open yet: their contracts must first be updated for cUSDC. Direct private payments work today.';
const PENDING_CONTRACTS = ((pendingRecompile as { pending?: Array<{ contract?: string }> }).pending ?? []).map((p) => String(p.contract ?? ''));

/** Why this kind of agreement cannot be deployed now (lib/protocol/agreement-gate.ts), or null. Same rule as assertCanOpen. */
function refusalFor(kind: 'escrow' | 'stream'): string | null {
  return deployRefusal({
    kind: kind === 'escrow' ? 'escrow' : 'streams',
    network: AZTEC_WALLET_CONFIG.network,
    audit: (mainnetRecord as { audit?: unknown }).audit ?? null,
    internalRelease: (mainnetRecord as { internalRelease?: unknown }).internalRelease,
    pendingContracts: PENDING_CONTRACTS,
    treasurySet: TREASURY_ADDRESS_SET,
  });
}

const DURATIONS = {
  escrow: [
    { label: '1 hour', s: 3600 },
    { label: '1 day', s: 86400 },
    { label: '1 week', s: 604800 },
  ],
  stream: [
    { label: '1 hour', s: 3600 },
    { label: '1 day', s: 86400 },
    { label: '30 days', s: 2592000 },
  ],
};

export interface AgreementComposerProps {
  /** XMTP inbox of the other person in this DM. */
  dmPeerInboxId: string;
  /** Our own XMTP inbox, to bind the address proof to this conversation (G7). */
  selfInboxId?: string;
  peerName: string;
  onClose: () => void;
  /** Posts a message in this DM (an invitation or an announcement). */
  /** Resolves true only when the message was handed to XMTP. */
  onSend: (message: string) => Promise<boolean | void> | boolean | void;
  /** Opens the private wallet when it is closed. */
  onOpenWallet?: () => void;
}

export function AgreementComposer({ dmPeerInboxId, selfInboxId, peerName, onClose, onSend, onOpenWallet }: AgreementComposerProps) {
  const tr = useT();
  const [wallet, setWallet] = useState<WalletSnapshot>(() => getPrivateWallet().state);
  useEffect(() => getPrivateWallet().subscribe(setWallet), []);
  const [peer, setPeer] = useState<string | undefined>();
  const [peerVerified, setPeerVerified] = useState(false);
  const valueMode = useValueMode();
  const { tokens } = usePrivateTokens();
  const AGREEMENT_TOKENS = useMemo(() => agreementTokens(tokens), [tokens]);
  // No configured token (Alpha, Fee Juice only): nothing to fund an agreement with; sharing the address still works.
  const paused = !tokens.length
    ? NO_PRIVATE_TOKENS_MESSAGE
    : !AGREEMENT_TOKENS.length
      ? NO_AGREEMENT_TOKENS_MESSAGE
      : pausedMessage(valueMode);
  const [bindingRev, setBindingRev] = useState(0);
  useEffect(() => {
    const on = () => setBindingRev((n) => n + 1);
    window.addEventListener(PEER_BINDING_EVENT, on);
    return () => window.removeEventListener(PEER_BINDING_EVENT, on);
  }, []);
  useEffect(() => {
    setPeerVerified(false);
    peerAztecAddress(localStoragePeerBindingStore(), dmPeerInboxId).then(setPeer).catch(() => setPeer(undefined));
    // Fresh G7 check (stored Schnorr proof re-verified); chat-agreements repeats it before any value moves.
    let live = true;
    import('@/lib/aztec/peer-binding')
      .then(async (pb) => pb.verifiedPeerBinding(pb.localStoragePeerBindingStore(), dmPeerInboxId, selfInboxId ?? '', await pb.sdkBindingCrypto(), getPrivateWallet().bindingContext()))
      .then((b) => live && setPeerVerified(b.verified))
      .catch(() => live && setPeerVerified(false));
    return () => {
      live = false;
    };
  }, [dmPeerInboxId, selfInboxId, bindingRev]);

  const [kind, setKind] = useState<'escrow' | 'stream'>('escrow');
  const [chosenToken, setToken] = useState('');
  const token = AGREEMENT_TOKENS.some((t) => t.address === chosenToken) ? chosenToken : (AGREEMENT_TOKENS[0]?.address ?? '');
  const [amount, setAmount] = useState('');
  const [duration, setDuration] = useState(DURATIONS.escrow[1].s);
  const [step, setStep] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [startedAt, setStartedAt] = useState(0);
  const [ack, setAck] = useState(NO_ACK);
  // The acknowledgement is per agreement: never carried across conversations or attempts, never persisted.
  useEffect(() => setAck(NO_ACK), [dmPeerInboxId]);
  const ready = wallet.phase === 'ready';

  const share = async () => {
    setError(null);
    if (!wallet.aztecAddress) return;
    // Signed (version 2, G7) when both inbox IDs are known (lib/payments/address-share.ts).
    try {
      await onSend(await addressAnnouncement(getPrivateWallet(), selfInboxId, dmPeerInboxId));
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : tr("Could not share your address."));
    }
  };

  const quote = useMemo(() => {
    const t = AGREEMENT_TOKENS.find((x) => x.address === token);
    if (!t || !amount.trim()) return null;
    try {
      const units = parseAmountText(amount, t.decimals);
      // The alpha classes (OD-2, OD-7): no protocol fee, at most 100 tokens per agreement.
      return { symbol: t.symbol, decimals: t.decimals, q: contractQuote(units, kind) };
    } catch {
      return null;
    }
  }, [amount, token, kind, AGREEMENT_TOKENS]);

  const once = useRef(singleFlight()).current; // 4.19: a double tap never funds two agreements
  const open = () => once(async () => {
    setError(null);
    setStartedAt(Date.now());
    if (!peer) return;
    const refused = refusalFor(kind);
    if (refused) {
      setError(tr(refused));
      setStartedAt(0);
      return;
    }
    if (kind === 'escrow' && quote && !quote.q.ok) {
      setError(tr("This amount is refused. The contract would not accept the fee."));
      setStartedAt(0);
      return;
    }
    setStep('Preparing');
    try {
      const { openChatAgreement } = await import('@/lib/aztec/chat-agreements');
      // 4.13: the invitation is posted before funding; a send that XMTP did not take aborts before any deposit.
      const post = async (raw: string) => {
        if ((await onSend(raw)) !== true) throw new Error('not handed to XMTP');
      };
      await openChatAgreement({ kind, peerAztecAddress: peer, dmPeerInboxId, selfInboxId: selfInboxId ?? '', ack, post, tokenAddress: token, amount, durationSeconds: duration, onStep: setStep });
      onClose();
    } catch (e) {
      const name = (e as Error)?.name;
      // These two carry what the user must do next; humanError would replace them with a generic line.
      setError(name === 'FundingAfterPostError' || name === 'InvitationNotPostedError' ? (e as Error).message : humanError(e));
      if (name === 'FundingAfterPostError') {
        // Plain text, no secrets: the peer learns not to rely on the card until it shows the funds.
        await Promise.resolve(onSend('The deposit for the agreement I just sent did not complete. Do not rely on it unless its card shows the funds.')).catch(() => {});
      }
    } finally {
      setStep(null);
      setAck(NO_ACK);
    }
  });

  const field = 'lg-pill w-full h-10 rounded-xl border border-[#e8e8e6] px-3 text-[14px] text-[#141900] bg-white focus:outline-none focus:ring-2 focus:ring-[#141900]/15';
  const seg = (on: boolean) => `flex-1 h-9 rounded-full text-[13.5px] font-semibold flex items-center justify-center gap-1.5 ${on ? 'bg-[#141900] text-white' : 'bg-[#f2ede4] text-[#141900]'}`;

  return (
    <div className="lg-scrim fixed inset-0 z-[600] flex items-end sm:items-center justify-center p-0 sm:p-4" onClick={() => !step && onClose()}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={tr("Private agreement")}
        className="w-full sm:max-w-[420px] lg-sheet rounded-t-3xl sm:rounded-3xl border border-black/10 p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] max-h-[92vh] supports-[height:100dvh]:max-h-[92dvh] overflow-y-auto overscroll-contain"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-[17px] font-semibold text-[#141900]">{tr("Private agreement with {peerName}", { peerName })}</h2>
          <button type="button" aria-label={tr("Close")} disabled={!!step} onClick={onClose} className="icon-btn w-8 h-8 rounded-full hover:bg-[#f2ede4] flex items-center justify-center">
            <X size={16} />
          </button>
        </div>
        <p className="text-[13px] text-[#626554] mt-1 leading-snug">
          {ALPHA
            ? tr("An escrow or a payment stream in its own contract on {networkLabel}. The network fee is paid in Fee Juice. {short} The contracts have no external audit.", { networkLabel: networkLabel(), short: FEE_PRIVACY.short })
            : tr("An escrow or a payment stream in its own contract on the Aztec test network. Amounts and parties stay private. Test tokens only, no value. The contracts have no external audit.")}
        </p>
        {/* Shown first, before any field and before any transaction: the same refusal assertCanOpen enforces. */}
        {(() => {
          const notice = refusalFor(kind) ?? refusalFor(kind === 'escrow' ? 'stream' : 'escrow');
          return notice ? (
            <p role="status" className="mt-3 rounded-xl bg-[#fdeeec] border border-[#f1c7c3] px-3 py-2 text-[13px] text-[#a82e25] leading-snug">
              {tr("{notice} You can still share your Aztec address.", { notice })}</p>
          ) : null;
        })()}

        {!ready ? (
          <div className="mt-4">
            <p className="text-[14px] text-[#4b4f3b]">{tr("Open your private wallet first.")}</p>
            {onOpenWallet && (
              <button type="button" className="icon-btn mt-3 h-10 px-4 rounded-full bg-[#141900] lg-ink text-white text-[14px] font-semibold" onClick={onOpenWallet}>
                {tr("Open private wallet")}
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="mt-4 rounded-2xl border border-[#e8e8e6] p-3.5">
              <p className="flex items-center gap-2 text-[13.5px] font-semibold text-[#141900]">
                <KeyRound size={14} />{" "}{tr("Aztec addresses")}
              </p>
              <p className="text-[13px] text-[#626554] mt-1 leading-snug">
                {peer
                  ? peerVerified
                    ? tr("{peerName}'s address is saved and verified for this chat: {slice}…{slice2}.", { peerName, slice: peer.slice(0, 10), slice2: peer.slice(-4) })
                    : tr("{peerName}'s address {slice}…{slice2} is not verified. Ask them to share it again from an up-to-date Ledger Chat; agreements need a verified address.", { peerName, slice: peer.slice(0, 10), slice2: peer.slice(-4) })
                  : tr("{peerName} has not shared an Aztec address in this chat yet. Share yours and ask them to share theirs.", { peerName })}
              </p>
              <button type="button" className="icon-btn mt-2.5 h-9 px-3.5 rounded-full lg-recessed text-[13.5px] font-semibold text-[#141900]" disabled={!!step} onClick={share}>
                {tr("Share my Aztec address")}
              </button>
            </div>

            {peer && (
              <div className="mt-4 space-y-3">
                <div className="flex gap-2">
                  <button type="button" className={seg(kind === 'escrow')} onClick={() => { setKind('escrow'); setDuration(DURATIONS.escrow[1].s); }}>
                    <Lock size={14} />{" "}{tr("Escrow")}
                  </button>
                  <button type="button" className={seg(kind === 'stream')} onClick={() => { setKind('stream'); setDuration(DURATIONS.stream[1].s); }}>
                    <Waves size={14} />{" "}{tr("Stream")}
                  </button>
                </div>
                <p className="text-[12.5px] text-[#626554] leading-snug">
                  {kind === 'escrow'
                    ? tr("{peerName} can claim the amount until the deadline; after it, you can take it back.", { peerName })
                    : tr("The amount is paid out second by second over the duration; {peerName} withdraws what has accrued, and you can cancel at any time.", { peerName })}
                </p>
                <label className="block text-[13px] text-[#4b4f3b]">
                  {tr("Token")}
                  <select className={`${field} mt-1`} value={token} onChange={(e) => setToken(e.target.value)}>
                    {AGREEMENT_TOKENS.map((t) => (
                      <option key={t.address} value={t.address}>{ALPHA ? tr(t.symbol) : tr("{symbol} (test)", { symbol: t.symbol })}</option>
                    ))}
                  </select>
                </label>
                <label className="block text-[13px] text-[#4b4f3b]">
                  {tr("Amount")}
                  <input className={`${field} mt-1`} inputMode="decimal" placeholder="0.00" value={amount} onChange={(e) => setAmount(cleanAmount(e.target.value))} />
                </label>
                <label className="block text-[13px] text-[#4b4f3b]">
                  {kind === 'escrow' ? tr("Time to claim") : tr("Duration")}
                  <select className={`${field} mt-1`} value={duration} onChange={(e) => setDuration(Number(e.target.value))}>
                    {DURATIONS[kind].map((d) => (
                      <option key={d.s} value={d.s}>{tr(d.label)}</option>
                    ))}
                  </select>
                </label>
                {kind === 'stream' && (() => {
                  // Gap 2.5: the upfront part is shown before anything is proven, never left implicit.
                  const t = AGREEMENT_TOKENS.find((x) => x.address === token);
                  if (!t || !amount) return null;
                  try {
                    const { upfront } = streamTerms(parseAmountText(amount, t.decimals), duration, 0);
                    return (
                      <p className="text-[12.5px] text-[#4b4f3b] leading-snug" role="note">{tr("A stream starts {value} minutes in the past, so the network can accept it: {peerName} can withdraw at least {formatUnits} {symbol} as soon as it lands (plus what accrues while it is proven), and the rest over the duration.", { value: STREAM_START_SLACK / 60, peerName, formatUnits: formatUnits(upfront, t.decimals), symbol: t.symbol })}</p>
                    );
                  } catch {
                    return null;
                  }
                })()}
                {quote?.q.ok && (
                  <p className="text-[12.5px] text-[#4b4f3b] leading-snug" role="note">{tr("No protocol fee during the closed alpha. {value}: {formatUnits} {symbol}. The network fee is paid separately, in Fee Juice.", { value: kind === 'escrow' ? tr("Recipient") : tr("The recipient can receive up to"), formatUnits: formatUnits(quote.q.net, quote.decimals), symbol: quote.symbol })}</p>
                )}
                {quote && !quote.q.ok && (
                  <p role="status" className="text-[12.5px] text-[#a82e25] leading-snug">
                    {quote.q.reason === 'above-alpha-maximum'
                      ? tr("Refused: the closed alpha accepts at most {formatUnits} {symbol} per {value}. The contract refuses more.", { formatUnits: formatUnits(ALPHA_MAX_AMOUNT, quote.decimals), symbol: quote.symbol, value: kind === 'escrow' ? 'escrow' : 'stream' })
                      : tr("Enter an amount above zero.")}
                  </p>
                )}
                <p className="text-[12.5px] text-[#626554] leading-snug">
                  {tr("The amount comes from your private balance. Proving runs on this device and can take a few minutes.")}
                </p>
                <ProvingMemoryNote />
                {ALPHA && <AlphaRiskAck value={ack} onChange={setAck} disabled={!!step} />}
                {paused && <p role="status" className="rounded-xl bg-[#fdeeec] border border-[#f1c7c3] px-3 py-2 text-[13px] text-[#a82e25]">{paused}</p>}
                <button type="button" className="w-full h-11 rounded-full bg-[#141900] lg-ink text-white text-[14.5px] font-semibold disabled:opacity-50" disabled={!!step || !!paused || !amount || !token || !peerVerified || !!refusalFor(kind) || (!!quote && !quote.q.ok) || (ALPHA && !acked(ack))} onClick={open}>
                  {kind === 'escrow' ? tr("Open escrow") : tr("Open stream")}
                </button>
              </div>
            )}
          </>
        )}

        {step && (
          <div className="mt-4">
            <ProvingStatus label={step} startedAt={startedAt || Date.now()} />
          </div>
        )}
        {error && <p className="mt-4 text-[13px] text-[#a82e25] bg-[#fdeeec] border border-[#f1c7c3] rounded-xl px-3 py-2">{error}</p>}
      </div>
    </div>
  );
}

export default AgreementComposer;
