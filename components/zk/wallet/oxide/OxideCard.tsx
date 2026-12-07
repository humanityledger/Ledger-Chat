'use client';

/**
 * Oxide in the private wallet: balance, sending, and the payments still on their way. Loaded and rendered
 * only when lib/aztec/oxide/flag.ts allows Oxide (ZkWalletPanel). Everything it does goes through
 * lib/aztec/oxide/wallet.ts; a payment that fails says that nothing was sent, and there is no path without
 * the enclave.
 */
import React, { useCallback, useEffect, useId, useMemo, useState } from 'react';
import { usePublicClient } from 'wagmi';
import { useT } from '@/lib/i18n/client';
import { useAztecWallet } from '@/lib/aztec/wallet/useAztecWallet';
import { getPrivateWallet, humanError } from '@/lib/aztec/wallet/client';
import { formatUnits } from '@/lib/aztec/wallet/amounts';
import { explorerTxUrl } from '@/lib/aztec/wallet/config';
import { isPrivateFeeUnavailable } from '@/lib/aztec/private-fees';
import { EnclaveError } from '@/lib/aztec/oxide/enclave';
import { hasConsented, recordConsent } from '@/lib/aztec/oxide/consent';
import type { DepositEntry } from '@/lib/aztec/oxide/deposit';
import type { JournalEntry } from '@/lib/aztec/oxide/journal';
import { SendError, type SendStep } from '@/lib/aztec/oxide/send';
import { CARD_TEXT, EXIT_TEXT, STEP_TEXT } from '@/lib/aztec/oxide/texts';
import { OxideWallet } from '@/lib/aztec/oxide/wallet';
import type { OxideExit } from '@/lib/aztec/oxide/withdraw';
import { amountProblem, recipientProblem } from '@/components/zk/wallet/walletLogic';
import { PublicFeeConsent } from '@/components/zk/wallet/PublicFeeConsent';
import { AmountInput, Card, CardHead, Figure, KV, Notice, PrimaryButton, SecondaryButton, TextButton, shortHex } from '@/components/zk/wallet/WalletUI';
import { OxideConsent } from './OxideConsent';
import { OxideDeposit, OxideDepositButton } from './OxideDeposit';
import { OxideExitForm, OxideExitList } from './OxideExit';
import { OxideSecondCheck } from './OxideSecondCheck';
import { OxideTxLink } from './OxideTxLink';

type Run = { step: SendStep } | { error: unknown } | { sent: true } | null;

const storage = () => (typeof window === 'undefined' ? null : window.localStorage);
const stateText = (e: JournalEntry) =>
  e.state === 'mined' ? CARD_TEXT.confirmed : e.state === 'sending' || e.state === 'sent' ? CARD_TEXT.onItsWay : CARD_TEXT.notSent;

export function OxideCard({ hidden }: { hidden?: boolean }) {
  const t = useT();
  const id = useId();
  const { state } = useAztecWallet('');
  const l1 = usePublicClient({ chainId: 1 });
  const ready = state.phase === 'ready';
  const oxide = useMemo(() => {
    const host = ready ? getPrivateWallet().oxideHost() : null;
    const s = storage();
    return host && l1 && s ? new OxideWallet(host, l1, s) : null;
    // The address changes when another account is opened: a new wallet, never the old one's notes.
  }, [ready, l1, state.aztecAddress]);

  const [balance, setBalance] = useState<bigint | null>(null);
  const [unread, setUnread] = useState(false);
  const [payments, setPayments] = useState<JournalEntry[]>([]);
  const [deposits, setDeposits] = useState<DepositEntry[]>([]);
  const [exits, setExits] = useState<OxideExit[]>([]);
  const [adding, setAdding] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [amount, setAmount] = useState('');
  const [to, setTo] = useState('');
  const [consented, setConsented] = useState(true);
  const [askConsent, setAskConsent] = useState<'send' | 'zero' | 'deposit' | 'exit' | null>(null);
  const [askFee, setAskFee] = useState<'send' | 'zero' | null>(null);
  const [run, setRun] = useState<Run>(null);
  const [added, setAdded] = useState<string | null>(null);
  const busy = !!run && 'step' in run;

  const refresh = useCallback(async () => {
    if (!oxide || oxide.running) return;
    // Deposits first: one that arrived is in the balance read after it.
    const [d] = await Promise.allSettled([oxide.deposits()]);
    const [b, p] = await Promise.allSettled([oxide.balance(), oxide.payments()]);
    const [x] = await Promise.allSettled([oxide.exits()]);
    setUnread([b, p, d, x].some((r) => r.status === 'rejected') || (x.status === 'fulfilled' && x.value.incomplete));
    if (x.status === 'fulfilled') setExits(x.value.exits);
    if (d.status === 'fulfilled') setDeposits(d.value);
    if (b.status === 'fulfilled') setBalance(b.value);
    if (p.status === 'fulfilled') setPayments(p.value);
  }, [oxide]);

  useEffect(() => {
    setConsented(hasConsented(storage()));
    setBalance(null);
    setPayments([]);
    setDeposits([]);
    setExits([]);
    void refresh();
  }, [refresh]);

  // While a payment is on its way it is looked up again, until Aztec has put it on Ethereum.
  const onItsWay = payments.some((p) => p.state === 'sending' || p.state === 'sent');
  const moving = onItsWay || deposits.some((d) => d.state !== 'stored');
  useEffect(() => {
    if (!moving) return;
    const timer = setInterval(() => void refresh(), 20_000);
    return () => clearInterval(timer);
  }, [moving, refresh]);
  // A withdrawal waits for Aztec's proof on Ethereum, which takes long: a slower look.
  const proving = exits.some((x) => x.state === 'waiting');
  useEffect(() => {
    if (!proving) return;
    const timer = setInterval(() => void refresh(), 120_000);
    return () => clearInterval(timer);
  }, [proving, refresh]);

  if (!oxide) return null;
  const { asset } = oxide;
  const text = (units: bigint) => formatUnits(units, asset.decimals, 2);
  const amountErr = balance === null ? null : amountProblem(amount, asset.decimals, balance);
  const toErr = recipientProblem(to, state.aztecAddress);
  const canSend = !!amount && !!to && !amountErr && !toErr && !!balance && !busy && !onItsWay;

  const send = async (what: 'send' | 'zero', publicFeePayerConfirmed: boolean) => {
    setAskFee(null);
    setRun({ step: 'simulate' });
    try {
      const req = { to, publicFeePayerConfirmed, onStep: (step: SendStep) => setRun({ step }) };
      if (what === 'zero') await oxide.sendZero(req);
      else await oxide.send({ ...req, amount });
      setRun({ sent: true });
      if (what === 'send') setAmount('');
    } catch (e) {
      if (isPrivateFeeUnavailable(e)) {
        setRun(null);
        setAskFee(what);
      } else {
        setRun({ error: e });
      }
    } finally {
      void refresh();
    }
  };
  const go = (what: 'send' | 'zero' | 'deposit' | 'exit') => (what === 'deposit' ? setAdding(true) : what === 'exit' ? setLeaving(true) : void send(what, false));
  const start = (what: 'send' | 'zero' | 'deposit' | 'exit') => (consented ? go(what) : setAskConsent(what));

  const failed = run && 'error' in run ? run.error : null;
  const enclave = failed instanceof SendError && failed.cause instanceof EnclaveError ? failed.cause : null;

  return (
    <Card label={t(CARD_TEXT.title)}>
      <CardHead title={t(CARD_TEXT.title)} sub={t(CARD_TEXT.subtitle)} action={<TextButton onClick={() => void refresh()} disabled={busy}>{t('Refresh')}</TextButton>} />
      <div className="px-5 pb-4 space-y-3" data-testid="oxide-card">
        <KV k={asset.label} v={balance === null ? '…' : <Figure text={text(balance)} hidden={hidden} strong />} />
        {unread && <Notice tone="warn">{t(CARD_TEXT.unread)}</Notice>}

        {askConsent ? (
          <OxideConsent
            onAccept={() => {
              recordConsent(storage());
              setConsented(true);
              setAskConsent(null);
              go(askConsent);
            }}
            onDecline={() => setAskConsent(null)}
          />
        ) : askFee ? (
          <PublicFeeConsent onConfirm={() => void send(askFee, true)} onCancel={() => setAskFee(null)} />
        ) : (
          <>
            {balance === 0n && !adding && deposits.every((d) => d.state === 'stored') && <Notice>{t(CARD_TEXT.empty)}</Notice>}
            {l1 && adding ? (
              <OxideDeposit oxide={oxide} l1={l1} balance={balance} deposits={deposits} disabled={busy} onDone={refresh} onClose={() => setAdding(false)} />
            ) : (
              <OxideDepositButton onClick={() => start('deposit')} disabled={busy} />
            )}
            {balance && leaving ? (
              <OxideExitForm oxide={oxide} balance={balance} hidden={hidden} disabled={busy || onItsWay} onDone={refresh} onClose={() => setLeaving(false)} />
            ) : balance ? (
              <SecondaryButton onClick={() => start('exit')} disabled={busy}>{t(EXIT_TEXT.open)}</SecondaryButton>
            ) : null}
            {!!balance && (
              <AmountInput value={amount} onChange={setAmount} symbol={asset.symbol} decimals={asset.decimals} availableLabel={t('Available')} available={hidden ? '••••' : text(balance)} onMax={() => setAmount(formatUnits(balance, asset.decimals, asset.decimals).replace(/,/g, ''))} invalid={amountErr ? t(amountErr) : null} />
            )}
            <div>
              <label htmlFor={`${id}-to`} className="block text-[14px] font-medium text-[#5b606b]">{t('Recipient')}</label>
              <textarea
                id={`${id}-to`}
                rows={2}
                value={to}
                onChange={(e) => { setTo(e.target.value.replace(/\s+/g, '')); setAdded(null); }}
                placeholder={t('0x… (64 characters)')}
                spellCheck={false}
                autoCapitalize="off"
                autoCorrect="off"
                aria-invalid={toErr ? true : undefined}
                aria-describedby={toErr ? `${id}-to-err` : undefined}
                className="mt-1.5 w-full rounded-[20px] border border-transparent bg-[#f7f8fa] px-4 py-3 font-mono text-[14px] leading-[1.5] resize-none outline-none break-all focus:bg-white focus:border-[#e4e7ec]"
              />
              {toErr && <p id={`${id}-to-err`} role="alert" className="mt-1 text-[13px] text-[#b42318]">{t(toErr)}</p>}
            </div>
            {run && 'step' in run ? (
              run.step === 'sign' ? <OxideSecondCheck state={{ kind: 'checking' }} onRetry={() => {}} /> : <p role="status" className="text-[14px]" data-testid="oxide-step">{t(STEP_TEXT[run.step])}</p>
            ) : enclave ? (
              <OxideSecondCheck state={{ kind: 'failed', reason: enclave.reason }} onRetry={() => start(balance ? 'send' : 'zero')} />
            ) : failed ? (
              <Notice tone="bad">{t(failed instanceof SendError ? failed.message : humanError(failed))}</Notice>
            ) : run ? (
              <Notice>{t(CARD_TEXT.sent)}</Notice>
            ) : null}
            {added === to && added && <Notice>{t(CARD_TEXT.added)}</Notice>}
            {!!balance && <PrimaryButton onClick={() => start('send')} disabled={!canSend} busy={busy}>{t('Send')}</PrimaryButton>}
            {oxide.pilot && (
              <div className="space-y-1">
                <TextButton onClick={() => start('zero')} disabled={!to || !!toErr || busy || onItsWay}>{t(CARD_TEXT.zero)}</TextButton>
                <p className="text-[13px] leading-snug text-[#5b606b]">{t(CARD_TEXT.zeroHint)}</p>
              </div>
            )}
            <TextButton
              disabled={busy || !to || !!toErr}
              onClick={() => void getPrivateWallet().addSender(to).then(() => { setAdded(to); return refresh(); }).catch((e) => setRun({ error: e }))}
            >
              {t(CARD_TEXT.addSender)}
            </TextButton>
          </>
        )}

        {exits.length > 0 && <OxideExitList oxide={oxide} exits={exits} hidden={hidden} disabled={busy} onDone={refresh} />}
        {payments.length > 0 && (
          <div>
            <p className="text-[14px] font-medium text-[#5b606b]">{t(CARD_TEXT.recent)}</p>
            <ul>
              {payments.slice(0, 5).map((p) => (
                <li key={p.id}>
                  <KV k={p.exit ? t(EXIT_TEXT.exitPayment) : p.to ? shortHex(p.to) : asset.symbol} hint={t(stateText(p))} v={p.parts.length ? <Figure text={text(p.parts.reduce((a, x) => a + BigInt(x), 0n))} hidden={hidden} /> : '—'} />
                  {(p.state === 'sent' || p.state === 'mined') && <OxideTxLink hash={p.txHash} href={p.txHash && explorerTxUrl(p.txHash)} />}
                </li>
              ))}
            </ul>
          </div>
        )}
        {oxide.pilot && <p className="text-[13px] leading-snug text-[#5b606b]">{t(CARD_TEXT.pilot)}</p>}
        <p className="text-[13px] leading-snug text-[#5b606b]">{t(CARD_TEXT.notice)}</p>
      </div>
    </Card>
  );
}

export default OxideCard;
