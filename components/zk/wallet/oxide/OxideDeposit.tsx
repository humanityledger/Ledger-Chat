'use client';

/**
 * DAI from the person's Ethereum wallet into Oxide, for the open private account (lib/aztec/oxide/deposit.ts).
 * Two requests in the wallet: an approval for the exact amount, and the deposit. The gas is shown before either.
 * The wallet that pays may be any Ethereum wallet: the money goes to the account that is open, never to the payer.
 */
import React, { useCallback, useEffect, useState } from 'react';
import { useAccount, useChainId, useSwitchChain, useWalletClient } from 'wagmi';
import { useWalletWindow } from '@/lib/wallet/walletWindow';
import type { PublicClient, WalletClient } from 'viem';
import { useT } from '@/lib/i18n/client';
import { humanError } from '@/lib/aztec/wallet/client';
import { formatUnits, parseAmountText } from '@/lib/aztec/wallet/amounts';
import { DEPOSIT_GAS_BUDGET, DepositError, ERC20_ABI, MAX_DEPOSIT, type DepositEntry, type DepositStep } from '@/lib/aztec/oxide/deposit';
import { DEPOSIT_STEP_TEXT, DEPOSIT_TEXT } from '@/lib/aztec/oxide/texts';
import type { OxideWallet } from '@/lib/aztec/oxide/wallet';
import { AmountInput, KV, Notice, PrimaryButton, SecondaryButton, TextButton, shortHex } from '@/components/zk/wallet/WalletUI';
import { OxideTxLink } from './OxideTxLink';

const MAINNET = 1;

export function OxideDeposit({ oxide, l1, balance, deposits, disabled, onDone, onClose }: {
  oxide: OxideWallet;
  l1: PublicClient;
  balance: bigint | null;
  deposits: DepositEntry[];
  disabled?: boolean;
  onDone: () => Promise<void>;
  onClose: () => void;
}) {
  const t = useT();
  const { asset } = oxide;
  const { address, isConnected } = useAccount();
  const chainId = useChainId();
  const { switchChainAsync } = useSwitchChain();
  const { data: wallet } = useWalletClient({ chainId: MAINNET });
  const { open } = useWalletWindow();
  const [amount, setAmount] = useState('1');
  const [held, setHeld] = useState<{ dai: bigint; eth: bigint; gas: bigint } | null>(null);
  const [ack, setAck] = useState(false);
  const [step, setStep] = useState<DepositStep | null>(null);
  const [hash, setHash] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [done, setDone] = useState(false);

  const look = useCallback(async () => {
    if (!address) { setHeld(null); return; }
    try {
      const [dai, eth, fees] = await Promise.all([
        l1.readContract({ address: asset.underlying, abi: ERC20_ABI, functionName: 'balanceOf', args: [address] }),
        l1.getBalance({ address }),
        l1.estimateFeesPerGas(),
      ]);
      setHeld({ dai: dai as bigint, eth, gas: DEPOSIT_GAS_BUDGET * (fees.maxFeePerGas ?? 0n) });
    } catch {
      setHeld(null);
    }
  }, [address, l1, asset.underlying]);
  useEffect(() => { void look(); }, [look]);

  const onTheWay = deposits.some((d) => d.state !== 'stored');
  const units = (() => { try { return parseAmountText(amount, asset.decimals); } catch { return null; } })();
  const room = MAX_DEPOSIT * 10n ** BigInt(asset.decimals) - (balance ?? 0n);
  const problem = units === null ? null
    : units > room ? DEPOSIT_TEXT.tooMuch
    : held && units > held.dai ? DEPOSIT_TEXT.noDai
    : held && held.eth < held.gas ? DEPOSIT_TEXT.noEth
    : null;
  const busy = step !== null;
  const ready = isConnected && chainId === MAINNET && !!wallet?.account && units !== null && !problem && ack && balance !== null && !busy && !onTheWay && !disabled;

  const run = async () => {
    const signer = wallet as WalletClient | undefined;
    if (!ready || !signer?.account || !signer.chain) return;
    const { account, chain } = signer;
    setError(null);
    setHash(null);
    setDone(false);
    setStep('checking');
    try {
      await oxide.deposit({
        amount,
        wallet: { account: account.address, chainId: chain.id, writeContract: (a) => signer.writeContract({ ...a, chain }) },
        onStep: (s, h) => { setStep(s); if (h) setHash(h); },
      });
      setDone(true);
      setAck(false);
      setAmount(''); // that DAI has left the wallet: the same amount would read as an error
    } catch (e) {
      console.warn('[oxide] deposit stopped:', (e as Error)?.message, (e as { cause?: unknown })?.cause);
      setError(e);
    } finally {
      setStep(null);
      void look();
      await onDone().catch(() => {});
    }
  };

  return (
    <section className="rounded-[20px] border border-[#e8e8e6] bg-white p-4 space-y-3" aria-label={t(DEPOSIT_TEXT.title)} data-testid="oxide-deposit">
      <div className="flex items-center justify-between gap-3">
        <h4 className="text-[15px] font-semibold">{t(DEPOSIT_TEXT.title)}</h4>
        <TextButton onClick={onClose} disabled={busy}>{t('Close')}</TextButton>
      </div>
      <p className="text-[14px] leading-snug text-[#4b4f3b]">{t(DEPOSIT_TEXT.intro)}</p>

      {!isConnected ? (
        <PrimaryButton onClick={() => void open()}>{t(DEPOSIT_TEXT.connect)}</PrimaryButton>
      ) : chainId !== MAINNET ? (
        <PrimaryButton onClick={() => void switchChainAsync({ chainId: MAINNET }).catch((e) => setError(e))}>{t(DEPOSIT_TEXT.network)}</PrimaryButton>
      ) : (
        <>
          <KV k={t(DEPOSIT_TEXT.from)} v={<span className="font-mono text-[13px]">{shortHex(address)}</span>} />
          <KV k={t(DEPOSIT_TEXT.to)} v={<span className="font-mono text-[13px]">{shortHex(oxide.account)}</span>} />
          <AmountInput value={amount} onChange={setAmount} symbol="DAI" decimals={asset.decimals} availableLabel={t('Available')} available={held ? formatUnits(held.dai, asset.decimals, 2) : '…'} onMax={() => { const most = held && held.dai < room ? held.dai : room; if (most > 0n) setAmount(formatUnits(most, asset.decimals, asset.decimals).replace(/,/g, '')); }} invalid={problem ? t(problem) : null} />
          <KV k={t(DEPOSIT_TEXT.gas)} hint={t(DEPOSIT_TEXT.gasHint)} v={held ? `${formatUnits(held.gas, 18, 6)} ETH` : '…'} />
          <label className="flex items-start gap-2 text-[13px] leading-snug text-[#4b4f3b]">
            <input type="checkbox" className="mt-0.5" checked={ack} disabled={busy} onChange={(e) => setAck(e.target.checked)} />
            <span>{t(DEPOSIT_TEXT.ack)}</span>
          </label>
          {onTheWay && <Notice>{t(DEPOSIT_TEXT.onItsWay)}</Notice>}
          <PrimaryButton onClick={() => void run()} disabled={!ready} busy={busy}>{t(DEPOSIT_TEXT.button)}</PrimaryButton>
        </>
      )}

      {step && <p role="status" className="text-[14px]" data-testid="oxide-deposit-step">{t(DEPOSIT_STEP_TEXT[step])}</p>}
      {hash && !done && <OxideTxLink hash={hash} href={`https://etherscan.io/tx/${hash}`} />}
      {done && <Notice>{t(DEPOSIT_TEXT.done)}</Notice>}
      {error ? <Notice tone="bad">{t(error instanceof DepositError ? error.message : humanError(error))}</Notice> : null}
      {deposits.length > 0 && (
        <ul data-testid="oxide-deposits">
          {deposits.slice(0, 5).map((d) => (
            <li key={d.id}>
              <KV k={t(d.state === 'stored' ? DEPOSIT_TEXT.arrived : d.state === 'mined' ? DEPOSIT_TEXT.crossing : DEPOSIT_TEXT.confirming)} v={`${formatUnits(BigInt(d.amount), asset.decimals, 2)} DAI`} />
              <OxideTxLink hash={d.l1TxHash} href={`https://etherscan.io/tx/${d.l1TxHash}`} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** The way in, in the card. */
export function OxideDepositButton({ onClick, disabled }: { onClick: () => void; disabled?: boolean }) {
  const t = useT();
  return <SecondaryButton onClick={onClick} disabled={disabled}>{t(DEPOSIT_TEXT.open)}</SecondaryButton>;
}
