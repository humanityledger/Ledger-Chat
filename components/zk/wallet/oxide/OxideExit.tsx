'use client';

/**
 * DAI from Oxide back to the person's Ethereum wallet (lib/aztec/oxide/withdraw.ts). The form does the first step, on Aztec.
 * The list shows every withdrawal of this account, found on chain, and does the last step when Ethereum has the proof.
 * The money only goes to the connected wallet: an address typed by hand could be one that nobody can use.
 */
import React, { useEffect, useState } from 'react';
import { useAccount, useChainId, useSwitchChain, useWalletClient } from 'wagmi';
import { useWalletWindow } from '@/lib/wallet/walletWindow';
import type { WalletClient } from 'viem';
import { useT } from '@/lib/i18n/client';
import { isPrivateFeeUnavailable } from '@/lib/aztec/private-fees';
import { explorerTxUrl } from '@/lib/aztec/wallet/config';
import { humanError } from '@/lib/aztec/wallet/client';
import { formatUnits, parseAmountText } from '@/lib/aztec/wallet/amounts';
import { SendError, type SendStep } from '@/lib/aztec/oxide/send';
import { EXIT_STEP_TEXT, EXIT_TEXT, STEP_TEXT } from '@/lib/aztec/oxide/texts';
import type { OxideWallet } from '@/lib/aztec/oxide/wallet';
import { ExitError, type ExitStep, type OxideExit as Exit } from '@/lib/aztec/oxide/withdraw';
import { amountProblem } from '@/components/zk/wallet/walletLogic';
import { PublicFeeConsent } from '@/components/zk/wallet/PublicFeeConsent';
import { AmountInput, Figure, KV, Notice, PrimaryButton, SecondaryButton, TextButton, shortHex } from '@/components/zk/wallet/WalletUI';
import { OxideTxLink } from './OxideTxLink';

const MAINNET = 1;
const words = (e: unknown) => (e instanceof SendError || e instanceof ExitError ? e.message : humanError(e));

/** The person's Ethereum wallet on mainnet, or the button that gets it there. */
function useEthereumWallet(onError: (e: unknown) => void) {
  const t = useT();
  const { address, isConnected } = useAccount();
  const chainId = useChainId();
  const { switchChainAsync } = useSwitchChain();
  const { data } = useWalletClient({ chainId: MAINNET });
  const { open } = useWalletWindow();
  const signer = data as WalletClient | undefined;
  const missing = !isConnected ? (
    <PrimaryButton onClick={() => void open()}>{t('Connect an Ethereum wallet')}</PrimaryButton>
  ) : chainId !== MAINNET ? (
    <PrimaryButton onClick={() => void switchChainAsync({ chainId: MAINNET }).catch(onError)}>{t('Switch to Ethereum mainnet')}</PrimaryButton>
  ) : null;
  return { address, signer, missing };
}

export function OxideExitForm({ oxide, balance, hidden, disabled, onDone, onClose }: {
  oxide: OxideWallet;
  balance: bigint;
  hidden?: boolean;
  disabled?: boolean;
  onDone: () => Promise<void>;
  onClose: () => void;
}) {
  const t = useT();
  const { asset } = oxide;
  const [amount, setAmount] = useState('');
  const [fee, setFee] = useState<bigint | null>(null);
  const [ack, setAck] = useState(false);
  const [step, setStep] = useState<SendStep | null>(null);
  const [askFee, setAskFee] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [started, setStarted] = useState(false);
  const { address, missing } = useEthereumWallet(setError);
  useEffect(() => {
    let on = true;
    oxide.exitFee().then((f) => { if (on) setFee(f); }, (e) => { if (on) setError(e); });
    return () => { on = false; };
  }, [oxide]);

  const units = (() => { try { return parseAmountText(amount, asset.decimals); } catch { return null; } })();
  const problem = amountProblem(amount, asset.decimals, balance) ?? (units !== null && fee !== null && units <= fee ? EXIT_TEXT.small : null);
  const busy = step !== null;
  const ready = !!address && !missing && !!units && fee !== null && !problem && ack && !busy && !disabled;

  const run = async (publicFeePayerConfirmed: boolean) => {
    if (!ready || !address) return;
    setAskFee(false);
    setError(null);
    setStarted(false);
    setStep('simulate');
    try {
      await oxide.exit({ to: address, amount, publicFeePayerConfirmed, onStep: setStep });
      setStarted(true);
      setAmount('');
      setAck(false);
    } catch (e) {
      if (isPrivateFeeUnavailable(e)) setAskFee(true);
      else setError(e);
    } finally {
      setStep(null);
      await onDone().catch(() => {});
    }
  };

  return (
    <section className="rounded-[20px] border border-[#e8e8e6] bg-white p-4 space-y-3" aria-label={t(EXIT_TEXT.open)} data-testid="oxide-exit">
      <div className="flex items-center justify-between gap-3">
        <h4 className="text-[15px] font-semibold">{t(EXIT_TEXT.open)}</h4>
        <TextButton onClick={onClose} disabled={busy}>{t('Close')}</TextButton>
      </div>
      <p className="text-[14px] leading-snug text-[#4b4f3b]">{t(EXIT_TEXT.intro)}</p>
      {askFee ? (
        <PublicFeeConsent onConfirm={() => void run(true)} onCancel={() => setAskFee(false)} />
      ) : missing ?? (
        <>
          <KV k={t(EXIT_TEXT.to)} v={<span className="font-mono text-[13px]">{shortHex(address)}</span>} />
          <AmountInput value={amount} onChange={setAmount} symbol="DAI" decimals={asset.decimals} availableLabel={t('Available')} available={hidden ? '••••' : formatUnits(balance, asset.decimals, 2)} onMax={() => setAmount(formatUnits(balance, asset.decimals, asset.decimals).replace(/,/g, ''))} invalid={problem ? t(problem) : null} />
          <KV k={t(EXIT_TEXT.fee)} v={fee === null ? '…' : `${formatUnits(fee, asset.decimals, 2)} DAI`} />
          <KV k={t(EXIT_TEXT.receive)} hint={t(EXIT_TEXT.gasHint)} v={units && fee !== null && units > fee ? `${formatUnits(units - fee, asset.decimals, 4)} DAI` : '…'} />
          <label className="flex items-start gap-2 text-[13px] leading-snug text-[#4b4f3b]">
            <input type="checkbox" className="mt-0.5" checked={ack} disabled={busy} onChange={(e) => setAck(e.target.checked)} />
            <span>{t(EXIT_TEXT.ack)}</span>
          </label>
          <PrimaryButton onClick={() => void run(false)} disabled={!ready} busy={busy}>{t(EXIT_TEXT.button)}</PrimaryButton>
        </>
      )}
      {step && <p role="status" className="text-[14px]" data-testid="oxide-exit-step">{t(STEP_TEXT[step])}</p>}
      {started && <Notice>{t(EXIT_TEXT.started)}</Notice>}
      {error ? <Notice tone="bad">{t(words(error))}</Notice> : null}
    </section>
  );
}

/** Every withdrawal of this account. One that is not paid yet is never hidden. */
export function OxideExitList({ oxide, exits, hidden, disabled, onDone }: { oxide: OxideWallet; exits: Exit[]; hidden?: boolean; disabled?: boolean; onDone: () => Promise<void> }) {
  const t = useT();
  const { asset } = oxide;
  const [run, setRun] = useState<{ id: string; step?: ExitStep; hash?: string; error?: unknown } | null>(null);
  const { signer, missing } = useEthereumWallet((error) => setRun({ id: '', error }));
  const busy = !!run?.step;

  const finish = async (exit: Exit) => {
    if (!signer?.account || !signer.chain || busy) return;
    const { account, chain } = signer;
    setRun({ id: exit.id, step: 'prepare' });
    try {
      const hash = await oxide.finishExit(
        exit,
        { account: account.address, chainId: chain.id, writeContract: (a) => signer.writeContract({ ...a, chain }) },
        (step, h) => setRun((r) => ({ id: exit.id, step, hash: h ?? r?.hash })),
      );
      setRun({ id: exit.id, hash });
    } catch (error) {
      console.warn('[oxide] withdrawal not finished:', (error as Error)?.message, (error as { cause?: unknown })?.cause);
      setRun((r) => ({ id: exit.id, hash: r?.hash, error }));
    } finally {
      await onDone().catch(() => {});
    }
  };

  const open = exits.filter((x) => x.state !== 'paid');
  const shown = [...open, ...exits.filter((x) => x.state === 'paid').slice(0, 3)];
  return (
    <div data-testid="oxide-exits">
      <p className="text-[14px] font-medium text-[#626554]">{t(EXIT_TEXT.list)}</p>
      <ul>
        {shown.map((x) => (
          <li key={x.id}>
            <KV k={shortHex(x.recipient)} hint={t(EXIT_TEXT[x.state])} v={<Figure text={formatUnits(x.amount, asset.decimals, 2)} hidden={hidden} />} />
            <OxideTxLink hash={x.txHash} href={explorerTxUrl(x.txHash)} />
            {x.state === 'ready' && (missing ?? (
              <SecondaryButton onClick={() => void finish(x)} disabled={busy || disabled || !signer?.account}>{t(EXIT_TEXT.finish)}</SecondaryButton>
            ))}
            {run?.id === x.id && (
              <div className="space-y-2 py-2">
                {run.step && <p role="status" className="text-[14px]">{t(EXIT_STEP_TEXT[run.step])}</p>}
                {run.hash && <OxideTxLink hash={run.hash} href={`https://etherscan.io/tx/${run.hash}`} />}
                {run.error ? <Notice tone="bad">{t(words(run.error))}</Notice> : null}
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
