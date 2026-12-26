'use client';

import React, { useRef, useState } from 'react';
import { singleFlight } from '@/lib/aztec/single-flight';
import { X, Heart } from 'lucide-react';
import { useAccount, useSendTransaction, useWriteContract } from 'wagmi';
import { isAddress, parseEther, parseUnits, type Address } from 'viem';
import { mainnet } from 'viem/chains';
import { toast } from 'sonner';
import { useT } from '@/lib/i18n/client';

/**
 * Public tip in ETH or USDC on Ethereum mainnet, sent from the user's own wallet.
 *
 * Both tokens are pinned to chain 1: the USDC address below is the Ethereum mainnet contract,
 * and on another chain the same address is not USDC (and "ETH" would be another chain's coin).
 * wagmi refuses the transaction when the wallet is on another chain (chainId below), so a tip
 * can never go to the wrong contract. Amounts are parsed to bigint base units; nothing is
 * rounded through floating point.
 */

interface SendTipModalProps {
  open: boolean;
  onClose: () => void;
  recipientAddress: string;
  recipientName?: string;
  onTipSent: (tipData: { amount: string; token: string; txHash: string; to: string }) => void;
}

type TipToken = 'USDC' | 'ETH';

const PRESETS: Record<TipToken, readonly string[]> = {
  USDC: ['1', '5', '10', '25'],
  ETH: ['0.001', '0.005', '0.01', '0.025'],
};

/** USDC on Ethereum mainnet (chain 1) only. */
const USDC_MAINNET: Address = '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48';
const ERC20_TRANSFER_ABI = [
  {
    name: 'transfer',
    type: 'function',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'recipient', type: 'address' },
      { name: 'amount', type: 'uint256' },
    ],
    outputs: [{ name: '', type: 'bool' }],
  },
] as const;

/** Base units of the amount typed, or null when it is not a positive amount. */
function toUnits(token: TipToken, amount: string): bigint | null {
  const clean = amount.trim();
  if (!/^\d+(\.\d+)?$/.test(clean)) return null;
  try {
    const units = token === 'ETH' ? parseEther(clean) : parseUnits(clean, 6);
    return units > 0n ? units : null;
  } catch {
    return null;
  }
}

export function SendTipModal({ open, onClose, recipientAddress, recipientName, onTipSent }: SendTipModalProps) {
  const tr = useT();
  const [token, setToken] = useState<TipToken>('USDC');
  const [amount, setAmount] = useState('5');
  const [isSending, setIsSending] = useState(false);
  const once = useRef(singleFlight()).current; // 4.19, and nothing closes the page half way (lib/connect/signed-out-elsewhere.ts)
  const inFlight = useRef(false);

  const { isConnected, chainId } = useAccount();
  const { sendTransactionAsync } = useSendTransaction();
  const { writeContractAsync } = useWriteContract();

  if (!open) return null;

  const recipientOk = isAddress(recipientAddress);
  const units = toUnits(token, amount);

  const handleSendTip = () => once(async () => {
    if (inFlight.current) return;
    if (!isConnected) {
      toast.error(tr("Connect your wallet first."));
      return;
    }
    if (!recipientOk) {
      toast.error(tr("This recipient has no valid Ethereum address."));
      return;
    }
    if (units === null) {
      toast.error(tr("Enter an amount greater than zero."));
      return;
    }
    if (chainId !== mainnet.id) {
      toast.error(tr("Switch your wallet to Ethereum mainnet to send a tip."));
      return;
    }

    inFlight.current = true;
    setIsSending(true);
    try {
      const to = recipientAddress as Address;
      const txHash =
        token === 'ETH'
          ? await sendTransactionAsync({ to, value: units, chainId: mainnet.id })
          : await writeContractAsync({
              address: USDC_MAINNET,
              abi: ERC20_TRANSFER_ABI,
              functionName: 'transfer',
              args: [to, units],
              chainId: mainnet.id,
            });

      toast.success(tr("Tip of {amount} {token} submitted.", { amount, token }));
      onTipSent({ amount, token, txHash, to: recipientAddress });
      onClose();
    } catch (err: unknown) {
      console.error('[SendTipModal]', err);
      const e = err as { shortMessage?: string; message?: string };
      toast.error(e?.shortMessage || e?.message || tr("The tip was not sent."));
    } finally {
      inFlight.current = false;
      setIsSending(false);
    }
  });

  return (
    <div className="lg-scrim fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="tip-title">
      <div className="bg-white rounded-2xl max-w-sm w-full p-6 border border-[#E8E8E6] space-y-5">
        <div className="flex items-center justify-between">
          <h2 id="tip-title" className="text-[15px] font-semibold text-[#141900]">
            {tr("Send a tip")}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={tr("Close")}
            className="w-11 h-11 -mr-2 rounded-xl flex items-center justify-center text-[#4b4f3b] hover:bg-[#F9F3EA] transition-colors duration-150 ease-out"
          >
            <X size={18} strokeWidth={1.75} />
          </button>
        </div>

        <div className="flex items-center gap-3 p-3 bg-[#F9F3EA] border border-[#E8E8E6] rounded-xl">
          <div className="icon-btn w-10 h-10 rounded-full bg-[#141900] flex items-center justify-center text-white font-semibold text-[13px] shrink-0">
            {recipientName ? recipientName.slice(0, 2).toUpperCase() : 'W'}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[14px] font-semibold text-[#141900] truncate">{recipientName || tr("Recipient")}</p>
            <p className="text-[12.5px] tabular-nums text-[#4b4f3b] truncate">{recipientAddress}</p>
          </div>
        </div>

        <p className="text-[12.5px] leading-relaxed text-[#4b4f3b]">
          {tr("A public transfer on Ethereum mainnet from your wallet. It is not private and cannot be undone.")}
        </p>

        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label={tr("Token")}>
          {(['USDC', 'ETH'] as const).map((t) => (
            <button
              key={t}
              type="button"
              role="radio"
              aria-checked={token === t}
              onClick={() => {
                setToken(t);
                setAmount(PRESETS[t][1]);
              }}
              className={`min-h-[44px] rounded-xl text-[13px] font-semibold border transition-colors duration-150 ease-out ${
                token === t ? 'bg-white text-[#141900] border-[#141900]' : 'bg-[#F9F3EA] text-[#4b4f3b] border-[#E8E8E6] hover:bg-white'
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-4 gap-2">
          {PRESETS[token].map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setAmount(p)}
              className={`min-h-[44px] rounded-xl text-[12.5px] font-semibold tabular-nums transition-colors duration-150 ease-out ${
                amount === p ? 'bg-[#141900] text-white' : 'bg-[#F9F3EA] text-[#4b4f3b] hover:bg-[#F2EDE4]'
              }`}
            >
              {tr(p)}
            </button>
          ))}
        </div>

        <div>
          <label htmlFor="tip-amount" className="text-[12.5px] font-semibold text-[#4b4f3b] block mb-1">{tr("Amount in {token}", { token })}
          </label>
          <input
            id="tip-amount"
            type="text"
            inputMode="decimal"
            autoComplete="off"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder={tr(PRESETS[token][0])}
            className="w-full min-h-[44px] px-4 bg-white border border-[#E8E8E6] rounded-xl outline-none text-[16px] font-semibold tabular-nums text-[#141900] focus:border-[#141900]"
          />
          {amount.trim() !== '' && units === null && (
            <p className="mt-1.5 text-[12.5px] text-[#C0362C]" role="alert">
              {tr("Enter an amount greater than zero, with a dot for decimals.")}
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={handleSendTip}
          disabled={isSending || units === null || !recipientOk}
          className="w-full min-h-[48px] bg-[#141900] text-white font-semibold rounded-xl text-[14px] flex items-center justify-center gap-2 disabled:opacity-50 transition-colors duration-150 ease-out"
        >
          {isSending ? (
            tr("Confirm in your wallet…")
          ) : (
            <>
              <Heart size={16} strokeWidth={1.75} />{" "}{tr("Send")}{" "}{amount || '0'} {token}
            </>
          )}
        </button>
      </div>
    </div>
  );
}
