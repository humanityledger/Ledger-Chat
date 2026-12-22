'use client';

/**
 * A private agreement (escrow or payment stream) or an Aztec address
 * announcement, shown inside a Ledger Chat conversation.
 *
 * The card shows only the public fields of an invitation (summarizeInvite);
 * the contract secret and the claim secret never reach the screen.
 *
 * For the receiver, nothing is trusted until "Verify and accept": the
 * invitation must come from the peer's pinned Aztec address, name a genuine
 * instance of the recorded class for an accepted token, and match the
 * contract's own stored note (lib/aztec/chat-agreements.ts). Settlement
 * actions are real transactions on the Aztec test network, proven on this
 * device with the private wallet.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { singleFlight } from '@/lib/aztec/single-flight';
import { Lock, Waves, KeyRound, ShieldCheck, AlertTriangle } from 'lucide-react';
import { summarizeInvite, agreementMessageKind } from '@/lib/aztec/agreement-message';
import { localStoragePeerBindingStore, peerAztecAddress, recordPeerAnnouncement, sdkBindingCrypto, type AnnouncementResult } from '@/lib/aztec/peer-binding';
import { getPrivateWallet, humanError, type WalletSnapshot } from '@/lib/aztec/wallet/client';
import { formatUnits } from '@/lib/aztec/wallet/amounts';
import { AZTEC_WALLET_CONFIG, explorerTxUrl, networkLabel } from '@/lib/aztec/wallet/config';
import { ProvingStatus } from './ProvingStatus';
import { AlphaRiskAck, NO_ACK, acked } from './AlphaRiskAck';
import { ProvingMemoryNote } from './ProvingMemoryNote';
import { PaymentCard } from './PaymentCard';
import { PaymentRequestCard } from './PaymentRequestCard';
import { GiftCard } from '@/components/gifts/GiftCard';
import { useT } from '@/lib/i18n/client';
import { PEER_BINDING_EVENT, SHARE_ADDRESS_EVENT } from '@/lib/payments/address-request';

/* Rich cards in high-density porcelain glass (≥ 0.94 white): ink stays ≥ 10:1 on any chat theme. */
const CARD = 'rounded-2xl lg-card';
const BTN = 'h-9 px-3.5 rounded-full text-[13.5px] font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed';
const BTN_PRIMARY = `${BTN} bg-[#15171c] text-white hover:bg-[#2a2d35]`;
const BTN_SECONDARY = `${BTN} bg-[#eff1f4] text-[#15171c] hover:bg-[#e4e7ec]`;

const store = typeof window === 'undefined' ? null : localStoragePeerBindingStore();
const ALPHA = AZTEC_WALLET_CONFIG.network === 'mainnet';
const short = (v: string) => (v.length > 14 ? `${v.slice(0, 8)}…${v.slice(-4)}` : v);
const acceptedKey = (instance: string) => `hl.agreement.accepted.${instance.toLowerCase()}`;

function useWalletState(): WalletSnapshot | null {
  const [s, setS] = useState<WalletSnapshot | null>(() => (typeof window === 'undefined' ? null : getPrivateWallet().state));
  useEffect(() => (typeof window === 'undefined' ? undefined : getPrivateWallet().subscribe(setS)), []);
  return s;
}

function decimalsOf(token: string): number | null {
  const t = AZTEC_WALLET_CONFIG.tokens.find((x) => x.address.toLowerCase() === token.toLowerCase());
  return t ? t.decimals : null;
}

function amountText(units: bigint, token: string, symbol: string) {
  const d = decimalsOf(token);
  return d === null ? `${units.toString()} base units of ${symbol || 'an unknown token'}` : `${formatUnits(units, d)} ${symbol}`;
}

function Label({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <span className="flex items-center gap-2 text-[13px] text-[#5b606b]">
      <span className="icon-btn w-6 h-6 rounded-full lg-tile text-[#15171c] flex items-center justify-center" aria-hidden="true">{icon}</span>
      {children}
    </span>
  );
}

function Note({ tone, children }: { tone: 'info' | 'warn' | 'ok'; children: React.ReactNode }) {
  const cls =
    tone === 'warn'
      ? 'text-[#7a2e12] bg-[#fdf0eb] border-[#f5d3c4]'
      : tone === 'ok'
        ? 'text-[#14532d] bg-[#ecfdf3] border-[#c6f0d6]'
        : 'text-[#4a505c] bg-[#f7f8fa] border-[#eceef2]';
  return <p className={`mt-3 text-[13px] leading-snug border rounded-xl px-3 py-2 ${cls}`}>{children}</p>;
}

/** An Aztec address the peer shared in this conversation; pinned on first use. */
function AddressAnnouncement({ raw, isMe, dmPeerInboxId, senderInboxId, selfInboxId }: { raw: string; isMe: boolean; dmPeerInboxId?: string; senderInboxId?: string; selfInboxId?: string }) {
  const tr = useT();
  const [result, setResult] = useState<AnnouncementResult | null>(null);
  const { address, signed } = useMemo(() => {
    try {
      const j = JSON.parse(raw);
      return { address: String(j.address || ''), signed: j.version === 2 };
    } catch {
      return { address: '', signed: false };
    }
  }, [raw]);

  useEffect(() => {
    if (isMe || !store || !dmPeerInboxId || !senderInboxId) return;
    // Signed (v2) announcements are checked with the Aztec SDK before anything is pinned (G7).
    (signed ? sdkBindingCrypto() : Promise.resolve(undefined))
      // A proof for another Aztec network is refused here when the wallet knows its own.
      .then((crypto) => recordPeerAnnouncement(store, { senderInboxId, peerInboxId: dmPeerInboxId, body: raw, selfInboxId }, crypto, { network: getPrivateWallet().bindingContext().network }))
      .then((r) => {
        setResult(r);
        // An open payment sheet looks at the saved address again (lib/payments/address-share.ts).
        if (r.status === 'pinned' || r.status === 'unchanged') window.dispatchEvent(new CustomEvent(PEER_BINDING_EVENT, { detail: { peerInboxId: dmPeerInboxId } }));
      })
      .catch(() => setResult({ status: 'ignored', reason: 'could not check the proof' }));
  }, [raw, isMe, dmPeerInboxId, senderInboxId, selfInboxId, signed]);

  return (
    <div className={`${CARD} min-w-[240px] max-w-[320px] p-4`}>
      <Label icon={<KeyRound size={13} strokeWidth={2} />}>{isMe ? tr("You shared your Aztec address") : tr("Shared their Aztec address")}</Label>
      <p className="mt-2 font-mono text-[12.5px] text-[#15171c] break-all">{address}</p>
      {!isMe && (result?.status === 'pinned' || result?.status === 'unchanged') && result.verified && (
        <Note tone="ok">{tr("Verified: this person proved they control this Aztec address. Saved for this chat.")}</Note>
      )}
      {!isMe && result?.status === 'pinned' && !result.verified && (
        <Note tone="info">{tr("Saved for this chat on trust: this address was shared without a proof, so it cannot receive payments on Aztec Alpha.")}</Note>
      )}
      {!isMe && result?.status === 'rejected' && (
        <Note tone="warn">{tr("Security warning: this address was NOT saved. Its proof failed ({reason}). Do not send funds to it, and check with this person another way.", { reason: result.reason })}</Note>
      )}
      {!isMe && result?.status === 'conflict' && (
        <Note tone="warn">{tr("This is not the address saved for this person ({short}). It was not saved. Confirm the change with them another way before trusting it.", { short: short(result.pinned) })}</Note>
      )}
      {!isMe && !dmPeerInboxId && <Note tone="info">{tr("Not saved yet: the other person in this conversation is still being confirmed.")}</Note>}
    </div>
  );
}

/**
 * The other person asked for this person's Aztec address so they can pay them privately. One
 * button shares it (signed, G7): LedgerChatV2 makes the announcement and posts it in this chat.
 */
function AddressRequestCard({ isMe }: { isMe: boolean }) {
  const tr = useT();
  const [sent, setSent] = useState(false);
  return (
    <div className={`${CARD} min-w-[240px] max-w-[320px] p-4`} data-testid="address-request-card">
      <Label icon={<KeyRound size={13} strokeWidth={2} />}>{isMe ? tr("You asked for their Aztec address") : tr("Asked for your Aztec address")}</Label>
      <p className="mt-2 text-[13.5px] leading-snug text-[#4a505c]">
        {isMe
          ? tr("When they share it, you can pay them privately from Pay, Private payment.")
          : tr("They want to pay you privately. Share your Aztec address so the payment can reach you. It is shared only in this chat.")}
      </p>
      {!isMe && (
        <button
          type="button"
          className="lg-ink mt-3 w-full min-h-[40px] rounded-full bg-[#15171c] text-white text-[13.5px] font-semibold disabled:opacity-60"
          disabled={sent}
          onClick={() => { setSent(true); window.dispatchEvent(new CustomEvent(SHARE_ADDRESS_EVENT)); window.setTimeout(() => setSent(false), 8000); }}
        >
          {sent ? tr("Sharing…") : tr("Share my Aztec address")}
        </button>
      )}
    </div>
  );
}

export interface AgreementCardProps {
  raw: string;
  isMe: boolean;
  /** The XMTP inbox of the other person in this direct conversation (absent in groups). */
  dmPeerInboxId?: string;
  /** The XMTP inbox that sent this message. */
  senderInboxId?: string;
  /** Our own XMTP inbox (checks G7 proofs). */
  selfInboxId?: string;
  /** Network time of the message, ms: a payment request's lifetime is judged from it (W04). */
  sentAtMs?: number;
}

export const AgreementCard = React.memo(function AgreementCard({ raw, isMe, dmPeerInboxId, senderInboxId, selfInboxId, sentAtMs }: AgreementCardProps) {
  const kind = agreementMessageKind(raw);
  if (kind === 'payment') return <PaymentCard raw={raw} isMe={isMe} senderInboxId={senderInboxId} />;
  if (kind === 'request') return <PaymentRequestCard raw={raw} isMe={isMe} sentAtMs={sentAtMs} />;
  if (kind === 'address_request') return <AddressRequestCard isMe={isMe} />;
  if (kind === 'gift') return <GiftCard raw={raw} isMe={isMe} />;
  if (kind === 'address') return <AddressAnnouncement raw={raw} isMe={isMe} dmPeerInboxId={dmPeerInboxId} senderInboxId={senderInboxId} selfInboxId={selfInboxId} />;
  return <InviteCard raw={raw} isMe={isMe} dmPeerInboxId={dmPeerInboxId} senderInboxId={senderInboxId} selfInboxId={selfInboxId} />;
});

type Status = Awaited<ReturnType<typeof import('@/lib/aztec/chat-agreements')['agreementStatus']>>;

function InviteCard({ raw, isMe, dmPeerInboxId, senderInboxId, selfInboxId }: AgreementCardProps) {
  const tr = useT();
  const summary = useMemo(() => summarizeInvite(raw), [raw]);
  const wallet = useWalletState();
  const ready = wallet?.phase === 'ready';
  const me = wallet?.aztecAddress?.toLowerCase();
  const [accepted, setAccepted] = useState<boolean>(() => {
    try {
      return !!summary && localStorage.getItem(acceptedKey(summary.instanceAddress)) === 'confirmed';
    } catch {
      return false;
    }
  });
  const [status, setStatus] = useState<Status | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mismatches, setMismatches] = useState<string[] | null>(null);
  const [ack, setAck] = useState(NO_ACK);
  useEffect(() => setAck(NO_ACK), [raw, dmPeerInboxId]); // per invitation, never persisted
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));

  useEffect(() => {
    const t = setInterval(() => setNow(Math.floor(Date.now() / 1000)), 15_000);
    return () => clearInterval(t);
  }, []);

  const role: 'sender' | 'recipient' | 'other' | null = !summary || !me ? null : me === summary.sender.toLowerCase() ? 'sender' : me === summary.recipient.toLowerCase() ? 'recipient' : 'other';
  const canRead = ready && (role === 'sender' || (role === 'recipient' && accepted));

  const refresh = useCallback(async () => {
    if (!summary || !canRead) return;
    try {
      const { agreementStatus } = await import('@/lib/aztec/chat-agreements');
      setStatus(await agreementStatus(JSON.parse(raw)));
    } catch (e) {
      setError(tr(humanError(e)));
    }
  }, [raw, summary, canRead]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  // The other side settles from their own device: re-read while the agreement can still change,
  // every 30 s and when this tab becomes visible. Reads are local simulations; nothing is sent.
  const open_ = !status || (status.kind === 'escrow' ? status.found && !status.settled : status.found && status.live);
  useEffect(() => {
    if (!canRead || !open_) return;
    const tick = () => {
      if (document.visibilityState === 'visible') refresh();
    };
    const id = setInterval(tick, 30_000);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [canRead, open_, refresh]);

  const [lastTx, setLastTx] = useState<string | null>(null);
  const [busySince, setBusySince] = useState(0);

  // Before the early return: hooks must run in the same order on every render.
  const once = useRef(singleFlight()).current; // 4.19: one accept or settlement action at a time per card

  if (!summary) {
    return <div className={`${CARD} p-4 max-w-[300px] text-[13.5px] text-[#5b606b]`}>{tr("This agreement message is not valid and was ignored.")}</div>;
  }

  const isEscrow = summary.kind === 'escrow';
  const amount = amountText(summary.amount, summary.token, summary.tokenSymbol);

  const accept = () => once(async () => {
    setError(null);
    setMismatches(null);
    if (!store || !dmPeerInboxId || !selfInboxId || senderInboxId !== dmPeerInboxId) {
      setError(tr("Agreements can only be accepted in a direct conversation, from the other person."));
      return;
    }
    const pinned = await peerAztecAddress(store, dmPeerInboxId);
    if (!pinned) {
      setError(tr("Ask this person to share their Aztec address in this chat first (Private agreement, Share my Aztec address)."));
      return;
    }
    setBusySince(0);
    setBusy('Checking the invitation');
    try {
      const { acceptChatAgreement } = await import('@/lib/aztec/chat-agreements');
      const r = await acceptChatAgreement(raw, pinned, dmPeerInboxId, selfInboxId, ack, setBusy);
      if (!r.ok) setError(tr("Refused: {reason}.", { reason: r.reason }));
      else if (!r.confirmed) setMismatches(r.mismatches);
      else {
        try {
          localStorage.setItem(acceptedKey(summary.instanceAddress), 'confirmed');
        } catch {}
        setAccepted(true);
      }
    } catch (e) {
      setError(tr(humanError(e)));
    } finally {
      setBusy(null);
      setAck(NO_ACK);
    }
  });

  const act = (action: 'claim' | 'refund' | 'withdraw' | 'cancel') => once(async () => {
    setError(null);
    setBusySince(Date.now());
    setBusy(action === 'claim' ? 'Claiming: proving on this device' : action === 'refund' ? 'Refunding: proving on this device' : action === 'withdraw' ? 'Withdrawing: proving on this device' : 'Cancelling: proving on this device');
    try {
      const { actOnAgreement } = await import('@/lib/aztec/chat-agreements');
      const amountUnits = action === 'withdraw' && status?.kind === 'stream' ? status.available : undefined;
      const tx = await actOnAgreement(JSON.parse(raw), action, amountUnits);
      if (tx && /^0x[0-9a-fA-F]{64}$/.test(tx)) setLastTx(tx);
      await refresh();
      // The view can lag the inclusion block by one; read once more shortly after.
      setTimeout(() => void refresh(), 20_000);
    } catch (e) {
      setError(tr(humanError(e)));
    } finally {
      setBusy(null);
    }
  });

  const deadlinePassed = isEscrow && summary.deadline !== undefined && now > summary.deadline;
  let line: string;
  let actions: React.ReactNode = null;

  if (!ready) {
    line = 'Open your private wallet (Private payment) to see and settle this agreement.';
  } else if (role === 'other') {
    line = 'This agreement is between other Aztec accounts.';
  } else if (role === 'recipient' && !accepted) {
    line = isEscrow ? `${isMe ? 'You' : 'They'} offered you ${amount} in escrow.` : `${isMe ? 'You' : 'They'} opened a payment stream to you: ${amount}.`;
    actions = (
      <div className="space-y-2">
        {ALPHA && <AlphaRiskAck value={ack} onChange={setAck} disabled={!!busy} />}
        <button type="button" className={BTN_PRIMARY} disabled={!!busy || (ALPHA && !acked(ack))} onClick={accept}>
          {tr("Verify and accept")}
        </button>
      </div>
    );
  } else if (!status) {
    line = 'Reading the agreement from the contract.';
  } else if (status.kind === 'escrow') {
    if (status.role === 'recipient') {
      if (!status.found) line = 'Claimed, or not yet visible to your wallet.';
      else if (status.settled) line = 'Settled.';
      else if (!deadlinePassed) {
        line = `You can claim ${amount} until ${new Date(summary.deadline! * 1000).toLocaleString()}.`;
        actions = <button type="button" className={BTN_PRIMARY} disabled={!!busy} onClick={() => act('claim')}>{tr("Claim")}</button>;
      } else line = 'The claim window has closed. The sender can take the funds back.';
    } else {
      if (!status.found) line = 'Not funded, refunded, or not yet visible to your wallet. Never fund it again: open a new agreement instead.';
      else if (status.settled) line = 'Settled: claimed by the recipient or refunded to you.';
      else if (deadlinePassed) {
        line = `Not claimed in time. You can take back ${amount}.`;
        actions = <button type="button" className={BTN_PRIMARY} disabled={!!busy} onClick={() => act('refund')}>{tr("Refund")}</button>;
      } else line = `Waiting for the recipient to claim, until ${new Date(summary.deadline! * 1000).toLocaleString()}.`;
    }
  } else {
    const d = decimalsOf(summary.token);
    const fmt = (u: bigint) => (d === null ? u.toString() : `${formatUnits(u, d)} ${summary.tokenSymbol}`);
    if (!status.found) line = status.role === 'sender' ? 'Not funded, or not yet visible to your wallet. Never fund it again: open a new stream instead.' : 'Not yet visible to your wallet.';
    else if (!status.live) line = `Ended. ${fmt(status.withdrawn)} of ${fmt(status.total)} withdrawn before the end.`;
    else if (status.role === 'recipient') {
      line = `${fmt(status.withdrawn)} withdrawn of ${fmt(status.total)}. Available now: ${fmt(status.available)}.`;
      actions = <button type="button" className={BTN_PRIMARY} disabled={!!busy || status.available <= 0n} onClick={() => act('withdraw')}>{tr("Withdraw")}</button>;
    } else {
      line = `${fmt(status.withdrawn)} withdrawn of ${fmt(status.total)}. Cancelling pays the recipient what has accrued and returns the rest to you.`;
      actions = <button type="button" className={BTN_SECONDARY} disabled={!!busy} onClick={() => act('cancel')}>{tr("Cancel stream")}</button>;
    }
  }

  return (
    <div className={`${CARD} min-w-[260px] max-w-[340px] p-4`}>
      <Label icon={isEscrow ? <Lock size={13} strokeWidth={2} /> : <Waves size={13} strokeWidth={2} />}>
        {isEscrow ? tr("Private escrow") : tr("Private payment stream")}
      </Label>
      <p className="text-[22px] font-semibold tracking-[-0.02em] tabular-nums text-[#15171c] mt-2.5">{amount}</p>
      {!isEscrow && summary.rate !== undefined && decimalsOf(summary.token) !== null && (
        <p className="text-[13px] text-[#5b606b] mt-0.5">
          {tr("{formatUnits} {tokenSymbol} per second", { formatUnits: formatUnits(summary.rate, decimalsOf(summary.token)!), tokenSymbol: summary.tokenSymbol })}</p>
      )}
      <p className="text-[13.5px] text-[#4a505c] mt-2 leading-snug">{line}</p>
      {accepted && role === 'recipient' && (
        <p className="mt-2 flex items-center gap-1.5 text-[12.5px] text-[#14532d]">
          <ShieldCheck size={13} strokeWidth={2} aria-hidden="true" />{" "}{tr("Verified against the contract")}
        </p>
      )}
      {mismatches && (
        <Note tone="warn">
          <AlertTriangle size={13} strokeWidth={2} className="inline mr-1 -mt-0.5" aria-hidden="true" />
          {mismatches.every((m) => m.includes('not found'))
            ? tr("No deposit is visible for this agreement yet. Invitations are posted before they are funded: try Verify and accept again in a few minutes, and do not rely on it until it is confirmed.")
            : tr("The contract does not hold what the invitation says ({join}). Do not rely on it.", { join: mismatches.join(', ') })}
        </Note>
      )}
      {error && <Note tone="warn">{error}</Note>}
      {busy && (
        <div className="mt-3">
          <ProvingStatus label={busy} startedAt={busySince || Date.now()} proving={busySince > 0} />
        </div>
      )}
      {lastTx && !busy && (
        <p className="mt-2 text-[12.5px] text-[#4a505c]">{tr("Included on Aztec ·{value}{value2}", { value: ' ', value2: explorerTxUrl(lastTx) ? (
            <a href={explorerTxUrl(lastTx)} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">
              {tr("view transaction")}
            </a>
          ) : (
            <span className="font-mono">{short(lastTx)}</span>
          ) })}
        </p>
      )}
      {actions && !busy && <div className="mt-3 flex gap-2">{actions}</div>}
      {/* Claim, refund, withdraw and cancel prove on this device; accepting does not. */}
      {actions && !busy && (accepted || role === 'sender') && <div className="mt-2"><ProvingMemoryNote /></div>}
      <p className="mt-3 text-[12px] text-[#9aa0ab]">
        {tr("{value} · contract{value2}{short}", { value: AZTEC_WALLET_CONFIG.network === 'mainnet' ? tr("{networkLabel} · real funds, not audited", { networkLabel: networkLabel() }) : tr("Aztec test network · test tokens with no value"), value2: ' ', short: short(summary.instanceAddress) })}
      </p>
    </div>
  );
}

export default AgreementCard;
