'use client';

/**
 * components/zk/wallet/WalletSheets.tsx — Send, Receive, Shield and Unshield.
 *
 * Every sheet calls the wallet in lib/aztec/wallet/client.ts and nothing else:
 *   Send      wallet.send(token, amount, to)        a private transfer, proven on this device
 *   Shield    wallet.shield(token, amount)           public Aztec balance → private notes
 *   Unshield  wallet.unshield(token, amount)         private notes → public Aztec balance
 *   Receive   encodePaymentRequest(...) in a QR code; wallet.addSender(...) for a new sender
 *
 * Send has two steps: the details, then a review that says exactly what is
 * public (on Alpha, the Fee Juice fee your account pays, which links its transactions) and
 * what is not (amount, recipient), from lib/privacy/disclosure.ts. The payment itself then
 * runs in PaymentProgress (stages from the wallet's own activity record). A payment
 * cannot be reversed; the review says so before the button.
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { BrandedQr } from '@/components/chat/profile/BrandedQr';
import { toast } from 'sonner';
import { ArrowDown, ArrowRight, ClipboardPaste, Lock, ScanLine, Share2, LockOpen, UserPlus } from 'lucide-react';
import { useAztecWallet } from '@/lib/aztec/wallet/useAztecWallet';
import { decodePaymentRequest, encodePaymentRequest, humanError, isAztecAddress, isUnconfirmedError, paymentRequestIssue } from '@/lib/aztec/wallet/client';
import { AZTEC_WALLET_CONFIG, explorerTxUrl, networkLabel, type TokenKey } from '@/lib/aztec/wallet/config';
import { formatUnits, parseUnits } from '@/lib/aztec/wallet/amounts';
import { amountProblem, cleanAmount, effectiveToken, recipientProblem } from './walletLogic';
import { useT } from '@/lib/i18n/client';
import { isPrivateFeeUnavailable } from '@/lib/aztec/private-fees';
import { PublicFeeConsent } from './PublicFeeConsent';
import { ReceiveIdentityCard } from './WalletCard';
import { emitWalletBurst } from './WalletParticles';
import { usePersonhoodIdentity } from '@/components/personhood/useIdentity';
import { displayName } from '@/lib/personhood/identity-local';

export { amountProblem, recipientProblem };
import { PaymentProgress, type PaymentStage } from '@/components/zk/PaymentProgress';
import { usePaymentProofActivity } from '@/lib/activities/hooks';
import {
  AddressAvatar, AddressBox, AmountInput, BAD, Card, FOCUS, INK, INK_2, INK_3, KV, Notice, OK, PrimaryButton, SecondaryButton, StepDots, TextButton, TokenChips, TokenMark, groupHex, shortHex,
} from './WalletUI';
import { isTestToken, TEST_TOKEN_NOTE } from '@/lib/payments/assets';
import { buildPayerShareLink } from '@/lib/payments/payer-link';
import { DisclosurePanel } from '@/components/privacy/DisclosurePanel';
import { disclosureFor, feeModeFor } from '@/lib/privacy/disclosure';

const QrScanner = dynamic(() => import('@/components/terminal/QrScanner').then((m) => m.QrScanner), { ssr: false });

const ALPHA = AZTEC_WALLET_CONFIG.network === 'mainnet';
/** What a send reveals on this network (lib/privacy/disclosure.ts): one source for every sentence below. */
const SEND_DISCLOSURE = disclosureFor('send', feeModeFor(AZTEC_WALLET_CONFIG.network));
export const symbolOf = (key: TokenKey) => AZTEC_WALLET_CONFIG.tokens.find((t) => t.key === key)?.symbol ?? key;
/** Read on every render: cUSDC is listed for beta members only once their membership is known. */
const listedTokens = () => AZTEC_WALLET_CONFIG.tokens.map((t) => ({ key: t.key, symbol: t.symbol }));

async function readClipboard(): Promise<string | null> {
  try {
    return (await navigator.clipboard.readText()).trim();
  } catch {
    return null;
  }
}

/* ─── Send ─────────────────────────────────────────────────────────────────── */

export function SendFlow({
  onDone,
  onPaymentSent,
  onStepChange,
}: {
  onDone: () => void;
  onPaymentSent?: (info: { txHash: string; token: TokenKey }) => void;
  /** Lets the sheet show a Back arrow on the review step. */
  onStepChange?: (step: 'details' | 'review' | 'running', back?: () => void) => void;
}) {
  const tr = useT();
  const { state, wallet } = useAztecWallet('');
  const [chosen, setToken] = useState<TokenKey | null>(null);
  const tokens = listedTokens();
  const token = effectiveToken(chosen, tokens, state.balances, 'private', 'USDC' as TokenKey);
  const [amount, setAmount] = useState('');
  const [to, setTo] = useState('');
  const [scanning, setScanning] = useState(false);
  const [step, setStepState] = useState<'details' | 'review'>('details');
  const [busy, setBusy] = useState(false);
  // The payment in flight: its stage is read from the wallet's own activity record.
  const [run, setRun] = useState<{ startedAt: number; amount: string; symbol: string; to: string; error?: string; txHash?: string; done?: boolean; unconfirmed?: boolean } | null>(null);

  const bal = state.balances.find((b) => b.key === token);
  const decimals = bal?.decimals ?? AZTEC_WALLET_CONFIG.tokens.find((t) => t.key === token)?.decimals ?? 18;
  const symbol = bal?.symbol ?? symbolOf(token);
  const max = bal?.privateUnits ?? 0n;
  const amountErr = amountProblem(amount, decimals, max);
  const toErr = recipientProblem(to, state.aztecAddress);
  const canReview = !!amount && !!to && !amountErr && !toErr && max > 0n;

  const setStep = (s: 'details' | 'review') => {
    setStepState(s);
    onStepChange?.(s, s === 'review' ? () => setStep('details') : undefined);
  };

  const entry = useMemo(() => {
    if (!run) return undefined;
    return state.activity
      .filter((a) => a.kind === 'send' && a.createdAt >= run.startedAt - 2000 && (!a.counterparty || a.counterparty.toLowerCase() === run.to.toLowerCase()))
      .sort((a, b) => b.createdAt - a.createdAt)[0];
  }, [run, state.activity]);
  // wallet.send resolves only once the transaction is mined (client.ts run/sendAndWait): from then
  // on the payment is settled, even if the activity entry has not been matched yet. Before, a missed
  // match left the progress on "preparing" for good (3 Dec 2026).
  // W29 (18 Dec 2026): sent but not confirmed in time is not a failure: the payment may still go
  // through, and showing "failed" invited a second payment. It stays "sending" until the activity
  // entry (reconciled with the node) says settled or failed.
  const stage: PaymentStage = run?.error
    ? 'failed'
    : run?.unconfirmed && entry?.status === 'failed'
      ? 'failed'
      : run?.unconfirmed && entry?.status !== 'settled'
        ? 'sending'
        : run?.done || entry?.status === 'settled'
      ? 'settled'
      : entry?.status === 'failed'
        ? 'failed'
        : entry?.status === 'pending'
          ? 'sending'
          : entry?.status === 'proving'
            ? 'proving'
            : 'preparing';
  // Settled: the money leaves in an arc of gold dust, once per payment (WalletParticles).
  const burstFor = useRef<number | null>(null);
  useEffect(() => {
    if (stage !== 'settled' || !run || burstFor.current === run.startedAt) return;
    burstFor.current = run.startedAt;
    const card = document.querySelector('[data-wallet-card]')?.getBoundingClientRect();
    const x = card && card.width ? card.left + card.width / 2 : window.innerWidth / 2;
    const y = card && card.height && card.bottom > 0 ? card.top + card.height / 2 : window.innerHeight * 0.35;
    emitWalletBurst({ kind: 'send', x, y, label: `−${run.amount} ${run.symbol}` });
  }, [stage, run]);
  const txHash = entry?.txHash ?? run?.txHash;
  // The same stage in the island, so the payment can be followed after this sheet is closed or
  // while a call is on screen. Recipient as a short address and the amount only.
  usePaymentProofActivity({
    key: run ? String(run.startedAt) : null,
    step: stage,
    toName: run ? `${run.to.slice(0, 6)}…${run.to.slice(-4)}` : '',
    amount: run?.amount ?? '',
    symbol: run?.symbol ?? '',
  });

  const applyRequest = (text: string): boolean => {
    // C21/C22: a request for another network, or in a token not listed here, fills in nothing and
    // says why (it used to keep the sheet's own token and fill the amount: the wrong token paid).
    const issue = paymentRequestIssue(text, tokens.map((t) => t.key));
    if (issue) { toast.error(tr(issue)); setScanning(false); return true; }
    const req = decodePaymentRequest(text);
    if (!req) return false;
    setTo(req.address);
    if (req.token) setToken(req.token);
    if (req.amount) setAmount(cleanAmount(req.amount, decimals));
    setScanning(false);
    return true;
  };

  const paste = async () => {
    const text = await readClipboard();
    if (!text) {
      toast.error(tr("This browser did not allow reading the clipboard. Paste into the field instead."));
      return;
    }
    if (!applyRequest(text)) setTo(text);
  };

  // A-9: the build offers fee privacy but this payment could not use it; nothing was sent. Ask before paying publicly.
  const [feeAsk, setFeeAsk] = useState(false);
  const sendingRef = useRef(false);
  const submit = async (publicFeePayerConfirmed: boolean = false) => {
    if (publicFeePayerConfirmed !== true) publicFeePayerConfirmed = false; // never an event object
    // C17: a second tap while the first payment is proving does nothing. It used to fail with "Another
    // private transaction…" and that error replaced the progress of the payment that went through.
    if (!wallet || !canReview || busy || sendingRef.current) return;
    sendingRef.current = true;
    setBusy(true);
    setFeeAsk(false);
    setRun({ startedAt: Date.now(), amount, symbol, to });
    onStepChange?.('running');
    try {
      const receipt: any = await wallet.send(token, amount, to, { publicFeePayerConfirmed });
      const hash = String(receipt?.txHash ?? '');
      setRun((r) => (r ? { ...r, txHash: hash || r.txHash, done: true } : r));
      onPaymentSent?.({ txHash: hash, token });
    } catch (err) {
      if (isPrivateFeeUnavailable(err)) {
        setRun(null);
        setFeeAsk(true);
        setStep('review');
      } else if (isUnconfirmedError(err)) {
        setRun((r) => (r ? { ...r, unconfirmed: true } : r));
      } else {
        setRun((r) => (r ? { ...r, error: humanError(err) } : r));
      }
    } finally {
      sendingRef.current = false;
      setBusy(false);
    }
  };

  if (feeAsk && !run) {
    return (
      <PublicFeeConsent
        busy={busy}
        onConfirm={() => { void submit(true); }}
        onCancel={() => setFeeAsk(false)}
      />
    );
  }

  if (run) {
    const payerLink = stage === 'settled' && state.aztecAddress ? buildPayerShareLink(state.aztecAddress) : null;
    return (
      <div className="space-y-3">
        <PaymentProgress
          stage={stage}
          amount={run.amount}
          symbol={run.symbol}
          recipient={run.to}
          network={networkLabel()}
          startedAt={run.startedAt}
          txHash={txHash}
          blockNumber={entry?.blockNumber}
          error={run.error ?? entry?.error}
          explorerUrl={txHash ? explorerTxUrl(txHash) : undefined}
          onDone={() => {
            setRun(null);
            // A payment still waiting for the network closes the sheet: going back to the review would
            // put a second payment one tap away (W29).
            if (stage === 'settled' || run?.unconfirmed) onDone();
            else setStep('review');
          }}
          onRetry={() => {
            setRun(null);
            setStep('review');
          }}
        />
        {payerLink && (
          <SecondaryButton
            onClick={() => {
              void navigator.clipboard?.writeText(payerLink).then(
                () => toast.success(tr("Payer link copied")),
                () => toast.error(tr("Could not copy")),
              );
            }}
          >
            {tr("Share link so recipient sees this payment")}
          </SecondaryButton>
        )}
      </div>
    );
  }

  if (step === 'review') {
    return (
      <div className="space-y-4" data-testid="send-review">
        <StepDots steps={['Details', 'Review']} at={1} />
        <div className="relative pt-1 pb-2 flex flex-col items-center text-center">
          {/* From your private balance to this address: the two ends of the payment. */}
          <div className="flex items-center gap-3" aria-hidden="true">
            <TokenMark symbol={symbol} size={44} />
            <ArrowRight size={18} strokeWidth={1.8} style={{ color: '#a3a9b4' }} />
            <AddressAvatar address={to} size={44} />
          </div>
          <p className="mt-4 text-[14px] font-medium" style={{ color: INK_3 }}>
            {tr("You send privately")}
          </p>
          <p className="mt-1 text-[44px] font-semibold tracking-[-0.045em] tabular-nums leading-tight" style={{ color: INK }}>
            {amount} <span className="text-[20px]" style={{ color: INK_2 }}>{symbol}</span>
          </p>
        </div>
        <Card as="div" className="px-5 py-1">
          <KV
            k="To"
            v={
              <span className="inline-flex items-center gap-2 max-w-full">
                <AddressAvatar address={to} size={20} />
                <span className="truncate">{shortHex(to, 8)}</span>
              </span>
            }
            mono
          />
          <KV k="From" v="Your private balance" />
          <KV k="Network" v={networkLabel()} />
          {isTestToken(symbol) && <KV k="Asset" v={`${symbol}, ${TEST_TOKEN_NOTE.toLowerCase()}`} />}
          <KV k="Network fee" v={ALPHA ? 'Fee Juice' : 'Sponsored'} hint={ALPHA ? tr("Paid by your account, in public.") : tr("Paid by the network’s sponsored fee contract.")} />
        </Card>
        <p className="font-mono text-[12.5px] leading-[1.6] break-all rounded-[20px] bg-[#f7f8fa] px-4 py-3" style={{ color: INK_2 }} aria-label={tr("Full recipient address")}>
          {groupHex(to)}
        </p>
        <DisclosurePanel action="send" />
        <Notice tone="warn">{tr("Check the address. A payment cannot be reversed.")}</Notice>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
          <SecondaryButton onClick={() => setStep('details')}>{tr("Edit")}</SecondaryButton>
          <PrimaryButton onClick={() => { void submit(false); }} busy={busy}>
            {tr("Send privately")}
          </PrimaryButton>
        </div>
      </div>
    );
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (canReview) setStep('review');
      }}
      className="space-y-4"
    >
      <StepDots steps={['Details', 'Review']} at={0} />
      <TokenChips tokens={tokens} value={token} onChange={setToken} />
      <AmountInput
        value={amount}
        onChange={setAmount}
        symbol={symbol}
        decimals={decimals}
        available={formatUnits(max, decimals)}
        availableLabel="Private balance"
        onMax={() => setAmount(formatUnits(max, decimals, decimals).replace(/,/g, ''))}
        invalid={amountErr}
        autoFocus
      />

      <div>
        <div className="flex items-center justify-between">
          <label htmlFor="wallet-send-to" className="text-[14px] font-medium" style={{ color: INK_3 }}>
            {tr("Recipient's Aztec address")}
          </label>
          <div className="flex items-center gap-1">
            <TextButton onClick={paste} label={tr("Paste the address")}>
              <span className="inline-flex items-center gap-1.5">
                <ClipboardPaste size={15} strokeWidth={1.9} aria-hidden="true" />{" "}{tr("Paste")}
              </span>
            </TextButton>
            <TextButton onClick={() => setScanning((v) => !v)} label={scanning ? tr("Stop scanning") : tr("Scan a QR code")}>
              <span className="inline-flex items-center gap-1.5">
                <ScanLine size={15} strokeWidth={1.9} aria-hidden="true" /> {scanning ? tr("Stop") : tr("Scan")}
              </span>
            </TextButton>
          </div>
        </div>
        <textarea
          id="wallet-send-to"
          rows={2}
          value={to}
          onChange={(e) => setTo(e.target.value.replace(/\s+/g, ''))}
          onBlur={() => {
            if (to.startsWith('aztec:')) applyRequest(to);
          }}
          placeholder={tr("0x… (64 characters)")}
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          aria-invalid={toErr ? true : undefined}
          className={`mt-1.5 w-full rounded-[20px] border px-4 py-3 font-mono text-[14px] leading-[1.5] resize-none outline-none break-all ${
            toErr ? 'border-[#f3c9c4] bg-[#fffafa]' : 'border-transparent bg-[#f7f8fa] focus:bg-white focus:border-[#e4e7ec]'
          }`}
          style={{ color: INK }}
        />
        {toErr && (
          <p className="mt-1.5 text-[13px]" style={{ color: '#b42318' }} role="alert">
            {toErr}
          </p>
        )}
        {!toErr && isAztecAddress(to) && (
          <p className="mt-2 flex items-center gap-2 text-[13px] font-medium" style={{ color: INK_2 }}>
            <AddressAvatar address={to} size={22} />
            <span className="font-mono tabular-nums" style={{ color: INK }}>{shortHex(to, 6)}</span>
            <span style={{ color: OK }}>{tr("Valid Aztec address")}</span>
          </p>
        )}
      </div>

      {scanning && (
        <div className="overflow-hidden rounded-2xl border border-[#e4e7ec]">
          <QrScanner
            onScanSuccess={(text: string) => {
              if (!applyRequest(text)) toast.error(tr("That QR code is not an Aztec payment request."));
            }}
          />
        </div>
      )}

      {ALPHA && token === 'CUSDC' && (
        <Notice tone="warn">{tr("Only closed-beta members can see cUSDC yet. Confirm this person is in the beta before sending.")}</Notice>
      )}
      {max === 0n && (
        <Notice tone="info">{tr("Your private balance is empty. {value}", { value: ALPHA ? tr("Shield tokens first, or ask someone to pay you.") : tr("Get test tokens and shield them first.") })}
        </Notice>
      )}

      <PrimaryButton type="submit" disabled={!canReview}>
        {tr("Review")}
      </PrimaryButton>
      <p className="text-[13px] leading-relaxed text-center" style={{ color: INK_3 }}>{tr("Paid from your private balance. {summary}", { summary: tr(SEND_DISCLOSURE.summary) })}
      </p>
    </form>
  );
}

/* ─── Receive ──────────────────────────────────────────────────────────────── */

export function ReceiveView({ aztecAddress, owner }: { aztecAddress: string; owner?: string }) {
  const tr = useT();
  // The verified name around the code (visual only: the code holds the payment request, not the name).
  const person = usePersonhoodIdentity(owner);
  const holder = person.name || (person.identity ? displayName(person.identity) : null);
  const { state, wallet } = useAztecWallet('');
  const [chosen, setToken] = useState<TokenKey | null>(null);
  const tokens = listedTokens();
  const token = effectiveToken(chosen, tokens, state.balances, 'any', 'USDC' as TokenKey);
  const [amount, setAmount] = useState('');
  const [sender, setSender] = useState('');
  const [adding, setAdding] = useState(false);
  const decimals = AZTEC_WALLET_CONFIG.tokens.find((t) => t.key === token)?.decimals ?? 18;
  const amountOk = /^\d+(\.\d+)?$/.test(amount) && amountProblem(amount, decimals, 2n ** 127n) === null;
  // W30 (18 Dec 2026): a typed amount that is not valid hides the code. The code used to drop the
  // amount without a word: the person asked for 1.5 and the code asked for nothing.
  const amountInvalid = amount.trim() !== '' && !amountOk;
  const request = encodePaymentRequest(aztecAddress, token, amountOk ? amount : undefined);
  const canShare = typeof navigator !== 'undefined' && typeof (navigator as any).share === 'function';
  const senderErr = sender && !isAztecAddress(sender) ? 'An Aztec address is 0x and 64 characters' : null;

  const addSender = async () => {
    if (!wallet || senderErr) return;
    setAdding(true);
    try {
      await wallet.addSender(sender);
      toast.success(tr("Sender added. Payments from this address will now appear."));
      setSender('');
    } catch (err) {
      toast.error(tr(humanError(err)));
    } finally {
      setAdding(false);
    }
  };

  return (
    <div className="space-y-4">
      <ReceiveIdentityCard
        holder={holder}
        verified={person.verified}
        note={tr("Show this code to the person paying you. It contains your Aztec address{value}.", { value: amountOk ? tr(", {symbolOf} and {amount}", { symbolOf: symbolOf(token), amount }) : '' })}
        small={person.verified && holder ? tr("Your verified name is shown here, not inside the code.") : undefined}
      >
        {amountInvalid ? (
          <p className="w-[220px] py-16 text-center text-[14px] leading-snug" style={{ color: INK_2 }} role="status">
            {tr("Fix the amount below to show the code.")}
          </p>
        ) : (
          <BrandedQr value={request} title={tr("Payment request QR code")} style={{ width: 220, display: 'block' }} />
        )}
      </ReceiveIdentityCard>
      <div className="flex justify-center">
        {canShare && !amountInvalid && (
          <button
            type="button"
            onClick={() => (navigator as any).share({ text: request }).catch(() => {})}
            className={`min-h-[44px] px-4 rounded-full text-[14px] font-semibold bg-white border border-[#d4d8de] hover:bg-[#f2f4f7] inline-flex items-center gap-2 ${FOCUS}`}
            style={{ color: INK }}
          >
            <Share2 size={16} strokeWidth={1.9} aria-hidden="true" />{" "}{tr("Share request")}
          </button>
        )}
      </div>

      <AddressBox label={tr("Your Aztec address")} value={aztecAddress} />

      <TokenChips tokens={tokens} value={token} onChange={setToken} />
      <label className="block">
        <span className="text-[14px] font-medium" style={{ color: INK_3 }}>
          {tr("Amount to request (optional)")}
        </span>
        <input
          inputMode="decimal"
          value={amount}
          onChange={(e) => {
            // W30: once an amount is typed, the token of the code is fixed (it no longer follows
            // balances that change while the code is on screen).
            if (!chosen) setToken(token);
            setAmount(cleanAmount(e.target.value, decimals));
          }}
          aria-invalid={amountInvalid ? true : undefined}
          placeholder={tr("Any amount")}
          className="mt-1.5 w-full min-h-[52px] rounded-2xl border-2 border-[#e4e7ec] px-4 text-[17px] tabular-nums outline-none focus:border-[#15171c] placeholder:text-[#8a909c]"
          style={{ color: INK }}
        />
        {amountInvalid && (
          <span className="mt-1.5 block text-[13px]" style={{ color: BAD }} role="alert">
            {tr("This amount is not valid for {symbol}. Use digits and one point, with at most {decimals} decimals.", { symbol: symbolOf(token), decimals })}
          </span>
        )}
      </label>

      <Card as="div" className="p-5">
        <div className="flex items-center gap-2 text-[15px] font-semibold" style={{ color: INK }}>
          <UserPlus size={17} strokeWidth={1.9} aria-hidden="true" />{" "}{tr("Not seeing a payment?")}
        </div>
        <p className="mt-1.5 text-[14px] leading-relaxed" style={{ color: INK_2 }}>
          {tr("Aztec wallets find incoming payments through tags shared with the sender. If a payment from someone new does not appear after a sync, add their Aztec address here or ask them for their payer link.")}
        </p>
        <div className="mt-3 flex flex-col sm:flex-row gap-2">
          <input
            value={sender}
            onChange={(e) => setSender(e.target.value.trim())}
            placeholder={tr("Sender's Aztec address")}
            spellCheck={false}
            aria-invalid={senderErr ? true : undefined}
            aria-label={tr("Sender's Aztec address")}
            className="min-w-0 flex-1 min-h-[48px] rounded-2xl border-2 border-[#e4e7ec] px-4 font-mono text-[13.5px] outline-none focus:border-[#15171c] placeholder:text-[#8a909c]"
            style={{ color: INK }}
          />
          <button
            type="button"
            onClick={addSender}
            disabled={!sender || !!senderErr || adding}
            className={`min-h-[48px] px-5 rounded-2xl text-white text-[15px] font-semibold bg-[#15171c] hover:bg-[#262932] disabled:bg-[#e4e7ec] disabled:text-[#5b606b] ${FOCUS}`}
          >
            {adding ? tr("Adding…") : tr("Add")}
          </button>
        </div>
        {senderErr && (
          <p className="mt-1.5 text-[13px]" style={{ color: '#b42318' }} role="alert">
            {senderErr}
          </p>
        )}
      </Card>
    </div>
  );
}

/* ─── Shield and Unshield ──────────────────────────────────────────────────── */

export function ShieldFlow({ mode, onDone }: { mode: 'shield' | 'unshield'; onDone: () => void }) {
  const tr = useT();
  const { state, wallet } = useAztecWallet('');
  const [chosen, setToken] = useState<TokenKey | null>(null);
  const tokens = listedTokens();
  const token = effectiveToken(chosen, tokens, state.balances, mode === 'shield' ? 'public' : 'private', 'USDC' as TokenKey);
  const [amount, setAmount] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bal = state.balances.find((b) => b.key === token);
  const decimals = bal?.decimals ?? 18;
  const symbol = bal?.symbol ?? symbolOf(token);
  const publicUnits = bal?.publicUnits ?? 0n;
  const privateUnits = bal?.privateUnits ?? 0n;
  const max = mode === 'shield' ? publicUnits : privateUnits;
  const amountErr = amountProblem(amount, decimals, max);
  // What each balance becomes, shown while typing. Only for an amount the wallet would accept.
  const moving = useMemo(() => {
    if (!amount || amountErr) return null;
    try {
      const u = parseUnits(amount, decimals);
      return u > 0n && u <= max ? u : null;
    } catch {
      return null;
    }
  }, [amount, amountErr, decimals, max]);

  // A-9: the build offers fee privacy but this transaction could not use it; nothing was sent. Ask before paying publicly.
  const [feeAsk, setFeeAsk] = useState(false);
  // The card answers for the transaction that stopped: any change to it takes the card away.
  useEffect(() => { setFeeAsk(false); }, [amount, token, mode]);
  const movingRef = useRef(false);
  const run = async (publicFeePayerConfirmed: boolean) => {
    if (publicFeePayerConfirmed !== true) publicFeePayerConfirmed = false; // never an event object
    if (!wallet || amountErr || !amount || busy || movingRef.current) return; // C17: one at a time
    movingRef.current = true;
    setBusy(true);
    setError(null);
    setFeeAsk(false);
    const id = toast.loading(tr("Making the proof on this device. This can take up to a minute."));
    try {
      if (mode === 'shield') await wallet.shield(token, amount, { publicFeePayerConfirmed });
      else await wallet.unshield(token, amount, undefined, { publicFeePayerConfirmed });
      toast.success(mode === 'shield' ? tr("Shielded. The amount is now private.") : tr("Unshielded to your public balance."), { id });
      onDone();
    } catch (err) {
      if (isPrivateFeeUnavailable(err)) {
        toast.dismiss(id);
        setFeeAsk(true);
      } else {
        const m = humanError(err);
        setError(tr(m));
        toast.error(tr(m), { id });
      }
    } finally {
      movingRef.current = false;
      setBusy(false);
    }
  };
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    void run(false);
  };

  const from = mode === 'shield' ? { label: tr("Public balance"), units: publicUnits, icon: <LockOpen size={16} strokeWidth={2} aria-hidden="true" /> } : { label: tr("Private balance"), units: privateUnits, icon: <Lock size={16} strokeWidth={2} aria-hidden="true" /> };
  const to = mode === 'shield' ? { label: tr("Private balance"), units: privateUnits, icon: <Lock size={16} strokeWidth={2} aria-hidden="true" /> } : { label: tr("Public balance"), units: publicUnits, icon: <LockOpen size={16} strokeWidth={2} aria-hidden="true" /> };

  return (
    <form onSubmit={submit} className="space-y-4">
      <p className="text-[14px] leading-relaxed" style={{ color: INK_2 }}>
        {mode === 'shield' ? tr("Moves tokens from your public Aztec balance into private notes.") : tr("Moves tokens from your private notes to your public Aztec balance.")}
      </p>
      <DisclosurePanel action={mode} />

      <div className="relative" aria-label={tr("{label} to {label2}", { label: from.label, label2: to.label })}>
        <BalanceLeg title={tr("From")} {...from} decimals={decimals} symbol={symbol} after={moving !== null ? from.units - moving : undefined} />
        <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-10 h-10 rounded-[14px] bg-white border border-[#e4e7ec] shadow-[0_4px_12px_-6px_rgba(16,24,40,0.25)] flex items-center justify-center z-[1]" aria-hidden="true">
          <ArrowDown size={17} strokeWidth={2.2} style={{ color: INK }} />
        </span>
        <div className="h-2" />
        <BalanceLeg title={tr("To")} {...to} decimals={decimals} symbol={symbol} after={moving !== null ? to.units + moving : undefined} gains={moving !== null} />
      </div>

      <TokenChips tokens={tokens} value={token} onChange={setToken} />
      <AmountInput
        value={amount}
        onChange={setAmount}
        symbol={symbol}
        decimals={decimals}
        available={formatUnits(max, decimals)}
        onMax={() => setAmount(formatUnits(max, decimals, decimals).replace(/,/g, ''))}
        invalid={amountErr}
        autoFocus
      />
      {error && <Notice tone="bad">{error}</Notice>}
      {feeAsk && <PublicFeeConsent subject="transaction" busy={busy} onConfirm={() => { void run(true); }} onCancel={() => setFeeAsk(false)} />}
      <PrimaryButton type="submit" busy={busy} disabled={!amount || !!amountErr || max === 0n}>
        {mode === 'shield' ? tr("Shield") : tr("Unshield")}
      </PrimaryButton>
      {ALPHA && token === 'CUSDC' && (
        <Notice tone="warn">{tr("Only closed-beta members can see cUSDC yet. Confirm this person is in the beta before sending.")}</Notice>
      )}
      {max === 0n && (
        <p className="text-[13px] text-center" style={{ color: INK_3 }}>
          {mode === 'shield' ? tr("There is nothing in your public balance to shield.") : tr("There is nothing in your private balance to unshield.")}
        </p>
      )}
    </form>
  );
}

function BalanceLeg({
  title, label, units, icon, decimals, symbol, after, gains,
}: { title: string; label: string; units: bigint; icon: React.ReactNode; decimals: number; symbol: string; after?: bigint; gains?: boolean }) {
  const tr = useT();
  return (
    <div className="rounded-[20px] bg-[#f7f8fa] px-4 py-3.5 flex items-center gap-3">
      <span className="relative shrink-0">
        <TokenMark symbol={symbol} size={38} bare />
        <span className="absolute -right-1 -bottom-1 w-[18px] h-[18px] rounded-full bg-white border border-[#e4e7ec] flex items-center justify-center [&>svg]:w-[11px] [&>svg]:h-[11px]" style={{ color: INK }}>
          {icon}
        </span>
      </span>
      <span className="flex-1 min-w-0">
        <span className="block text-[14px] font-medium" style={{ color: INK_3 }}>
          {title}
        </span>
        <span className="block text-[15px] font-semibold" style={{ color: INK }}>
          {label}
        </span>
      </span>
      <span className="text-right shrink-0">
        <span className="block text-[15px] font-semibold tabular-nums" style={{ color: INK }}>
          {formatUnits(units, decimals)} <span style={{ color: INK_2 }}>{symbol}</span>
        </span>
        {after !== undefined && (
          <span className="block text-[12.5px] font-semibold tabular-nums" style={{ color: gains ? OK : INK_3 }} aria-label={tr("After: {amount} {symbol}", { amount: formatUnits(after, decimals), symbol })}>
            {tr("After {amount}", { amount: formatUnits(after, decimals) })}
          </span>
        )}
      </span>
    </div>
  );
}
