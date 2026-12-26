"use client";
/**
 * NativeCryptoSendModal
 * ─────────────────────
 * Public payments on Ethereum mainnet from the user's own wallet (ETH, USDC,
 * USDT, DAI). Every token here is an Ethereum mainnet contract, so:
 *
 *  - the wallet must be on chain 1; otherwise the modal asks to switch and
 *    sends nothing (on another chain "ETH" would be that chain's coin and the
 *    token addresses would point at unrelated contracts);
 *  - ETH sends keep balance >= amount + 1.25 x estimated gas, and token sends
 *    need enough ETH for 1.25 x their gas (lib/payments/rails.ts);
 *  - one submission at a time (a ref lock, not just a disabled button);
 *  - the chat is told only after the transaction is MINED and succeeded, so
 *    a reverted or dropped transfer is never announced as paid.
 *
 * No USD estimate is shown: there is no price feed here, and a fixed rate
 * (the old "rate: 2500" for ETH) is an invented number.
 *
 * Used directly from the chat and as the public rail for invoices
 * (ZkInvoiceModal), which pre-fills the amount and token.
 */

import React, { useState, useCallback, useMemo, useRef } from 'react';
import { singleFlight } from '@/lib/aztec/single-flight';
import { X, Lock, AlertTriangle, Copy, Check, Send, QrCode, ChevronDown } from 'lucide-react';
import { useSendTransaction, useWriteContract, useAccount, useChainId, useSwitchChain, usePublicClient, useBalance, useReadContract } from 'wagmi';
import { isAddress, encodeFunctionData, formatUnits, type Address } from 'viem';
import { BrandedQr } from '@/components/chat/profile/BrandedQr';
import { toast } from 'sonner';
import { checkEvmSend } from '@/lib/payments/rails';
import { typedAmount } from '@/lib/aztec/wallet/amounts';
import { useT } from '@/lib/i18n/client';
import { PUBLIC_TIP_TOKENS, resolveTipToken, type PublicTipSymbol } from '@/lib/payments/publicTipTokens';
import { TokenLogo } from '@/components/tokens/TokenLogo';

const MAINNET = 1;

// ── Token config ──────────────────────────────────────────────────────────────
// The coins' own marks (components/tokens/TokenLogo.tsx, public/tokens; 16 Dec 2026), not coloured letters.
const TOKEN_ICONS: Record<PublicTipSymbol, React.ReactNode> = {
  ETH: <TokenLogo symbol="ETH" size={20} />,
  USDC: <TokenLogo symbol="USDC" size={20} />,
  USDT: <TokenLogo symbol="USDT" size={20} />,
  DAI: <TokenLogo symbol="DAI" size={20} />,
};

// Symbols, contracts and decimals come from lib/payments/publicTipTokens.ts,
// the same list Settings → Payments offers as the default tip token.
const TOKENS = PUBLIC_TIP_TOKENS.map(t => ({ ...t, address: t.address as Address | null, iconColor: t.color, icon: TOKEN_ICONS[t.symbol] }));

const ERC20_ABI = [
  {
    name: 'transfer',
    type: 'function',
    inputs: [
      { name: 'to', type: 'address' },
      { name: 'amount', type: 'uint256' },
    ],
    outputs: [{ name: '', type: 'bool' }],
    stateMutability: 'nonpayable',
  },
  {
    name: 'balanceOf',
    type: 'function',
    inputs: [{ name: 'a', type: 'address' }],
    outputs: [{ name: '', type: 'uint256' }],
    stateMutability: 'view',
  },
] as const;

// ── Props ─────────────────────────────────────────────────────────────────────
interface NativeCryptoSendModalProps {
  isOpen: boolean;
  recipientAddress: string;
  onClose: () => void;
  onSent: (txHash: string, amount: string, token: string) => void;
  /** Settings → Payments → Default payment token (ETH, USDC, USDT or DAI). */
  defaultToken?: string;
  /** Pre-filled amount (decimal string), e.g. an invoice total. */
  presetAmount?: string;
  /** When set, the amount and token cannot be edited (invoice settlement). */
  lockAmount?: boolean;
  title?: string;
}

// ── Main Component ────────────────────────────────────────────────────────────
export function NativeCryptoSendModal({
  isOpen,
  recipientAddress,
  onClose,
  onSent,
  defaultToken,
  presetAmount,
  lockAmount = false,
  title = 'Send Crypto',
}: NativeCryptoSendModalProps) {
  const tr = useT();
  const [selectedToken, setSelectedToken] = useState(() => TOKENS.find(t => t.symbol === resolveTipToken(defaultToken).symbol) ?? TOKENS[0]);
  const [amount, setAmount] = useState(presetAmount ?? '');
  const [showTokenPicker, setShowTokenPicker] = useState(false);
  const [showQR, setShowQR] = useState(false);
  const [copied, setCopied] = useState(false);

  const { address: myAddress, isConnected } = useAccount();
  const walletChainId = useChainId();
  const { switchChainAsync, isPending: isSwitching } = useSwitchChain();
  const publicClient = usePublicClient({ chainId: MAINNET });
  const { sendTransactionAsync } = useSendTransaction();
  const { writeContractAsync } = useWriteContract();
  const { data: ethBal, refetch: refetchEth } = useBalance({ address: myAddress, chainId: MAINNET, query: { enabled: !!myAddress } });
  const { data: tokenBal, refetch: refetchToken } = useReadContract({
    address: selectedToken.address ?? undefined,
    abi: ERC20_ABI,
    functionName: 'balanceOf',
    args: myAddress ? [myAddress] : undefined,
    chainId: MAINNET,
    query: { enabled: !!myAddress && !!selectedToken.address },
  });

  // Idempotency: a ref, so two taps in the same frame cannot both pass.
  const submittingRef = useRef(false);
  const [phase, setPhase] = useState<'idle' | 'checking' | 'signing' | 'confirming'>('idle');
  const [problem, setProblem] = useState<string | null>(null);

  const isPending = phase !== 'idle';
  const typed = useMemo(() => typedAmount(amount, selectedToken.decimals), [amount, selectedToken.decimals]), units = typed.units;
  const wrongChain = isConnected && walletChainId !== MAINNET;
  const heldText = selectedToken.address
    ? (typeof tokenBal === 'bigint' ? formatUnits(tokenBal, selectedToken.decimals) : '…')
    : (ethBal ? formatUnits(ethBal.value, 18) : '…');

  // Shorten address display
  const shortAddr = (addr: string) => addr ? `${addr.slice(0, 8)}...${addr.slice(-6)}` : '';

  const copyAddress = useCallback(() => {
    navigator.clipboard?.writeText(recipientAddress).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }, [recipientAddress]);

  const once = useRef(singleFlight()).current; // 4.19, and nothing closes the page half way (lib/connect/signed-out-elsewhere.ts)
  const handleSend = useCallback(() => once(async () => {
    if (submittingRef.current) return;
    setProblem(null);
    if (!recipientAddress || !isAddress(recipientAddress)) {
      setProblem(tr("Invalid recipient address"));
      return;
    }
    if (!units || units <= 0n) {
      setProblem(tr("Enter a valid amount"));
      return;
    }
    if (!publicClient || !myAddress) {
      setProblem(tr("Connect your wallet first"));
      return;
    }
    submittingRef.current = true;
    try {
      setPhase('checking');
      const to = recipientAddress as Address;
      const isNative = !selectedToken.address;
      const data = isNative ? undefined : encodeFunctionData({ abi: ERC20_ABI, functionName: 'transfer', args: [to, units] });
      const [gasLimit, fees, ethBalance, tokenBalance] = await Promise.all([
        publicClient.estimateGas({ account: myAddress, to: isNative ? to : selectedToken.address!, value: isNative ? units : 0n, data }),
        publicClient.estimateFeesPerGas(),
        publicClient.getBalance({ address: myAddress }),
        isNative ? Promise.resolve(undefined) : publicClient.readContract({ address: selectedToken.address!, abi: ERC20_ABI, functionName: 'balanceOf', args: [myAddress] }),
      ]);
      const check = checkEvmSend({
        kind: isNative ? 'native' : 'erc20',
        amount: units,
        ethBalance,
        tokenBalance: tokenBalance as bigint | undefined,
        gasLimit,
        maxFeePerGas: fees.maxFeePerGas,
        walletChainId,
        targetChainId: MAINNET,
        recipient: to,
        sender: myAddress,
      });
      if (!check.ok) {
        setProblem(tr(check.reason));
        return;
      }

      setPhase('signing');
      const hash = isNative
        ? await sendTransactionAsync({ to, value: units, chainId: MAINNET })
        : await writeContractAsync({ address: selectedToken.address!, abi: ERC20_ABI, functionName: 'transfer', args: [to, units], chainId: MAINNET });

      setPhase('confirming');
      const receipt = await publicClient.waitForTransactionReceipt({ hash });
      if (receipt.status !== 'success') {
        setProblem(tr("The transfer reverted on Ethereum. No funds were moved."));
        return;
      }
      toast.success(tr("Payment confirmed on Ethereum"));
      refetchEth();
      refetchToken();
      onSent(hash, typed.text, selectedToken.symbol);
      onClose();
    } catch (err: unknown) {
      const e = err as { shortMessage?: string; message?: string };
      const msg = String(e?.shortMessage || e?.message || '');
      setProblem(/user (rejected|denied)|rejected the request/i.test(msg) ? tr("You cancelled in your wallet. Nothing was sent.") : msg.slice(0, 160) || tr("Failed to send"));
    } finally {
      submittingRef.current = false;
      setPhase('idle');
    }
  }), [once, recipientAddress, units, typed.text, selectedToken, publicClient, myAddress, walletChainId, sendTransactionAsync, writeContractAsync, onSent, onClose, refetchEth, refetchToken]);

  // Offline QR URI
  // EIP-681. Built from the parsed amount, so a half-typed value never throws during render.
  const qrUnits = (units ?? 0n).toString();
  const qrUri = selectedToken.symbol === 'ETH'
    ? `ethereum:${recipientAddress}@1?value=${qrUnits}`
    : `ethereum:${selectedToken.address}@1/transfer?address=${recipientAddress}&uint256=${qrUnits}`;

  if (!isOpen) return null;

  return (
    <div
      className="lg-scrim fixed inset-0 z-[2000] flex items-end sm:items-center justify-center"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="send-title"
    >
      <div
        className="w-full max-w-[420px] bg-white rounded-t-[28px] sm:rounded-[24px] overflow-hidden border border-[#E8E8E6]"
        style={{ paddingBottom: 'max(1.5rem, env(safe-area-inset-bottom))' }}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 pt-6 pb-4">
          <div>
            <h2 id="send-title" className="text-[20px] font-semibold text-[#141900] tracking-tight">{title}</h2>
            <p className="text-[12px] text-[#4b4f3b] tabular-nums mt-0.5">{tr("To: {0}", { 0: <span className="font-semibold text-[#141900]">{shortAddr(recipientAddress)}</span> })}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={tr("Close")}
            className="w-11 h-11 rounded-full bg-[#F9F3EA] flex items-center justify-center hover:bg-[#F2EDE4] transition-colors duration-150 ease-out"
          >
            <X size={16} strokeWidth={1.75} className="text-[#4b4f3b]" />
          </button>
        </div>

        <div className="px-6 flex flex-col gap-4 pb-2">
          {/* Recipient check */}
          <div className="flex items-start gap-3 bg-[#F9F3EA] border border-[#E8E8E6] rounded-2xl p-4">
            <AlertTriangle size={18} strokeWidth={1.75} className="text-[#141900] shrink-0 mt-0.5" />
            <div className="min-w-0">
              <p className="text-[13px] font-semibold text-[#141900] mb-1">{tr("Check the address")}</p>
              <p className="text-[12.5px] text-[#4b4f3b] leading-relaxed">
                {tr("Ethereum transfers cannot be reversed. Funds sent to a wrong address cannot be recovered.")}
              </p>
              <div className="flex items-center gap-2 mt-2 bg-white rounded-xl pl-3 border border-[#E8E8E6]">
                <span className="text-[12px] font-semibold tabular-nums text-[#141900] break-all flex-1">{recipientAddress}</span>
                <button
                  type="button"
                  onClick={copyAddress}
                  aria-label={tr("Copy address")}
                  className="shrink-0 w-11 h-11 rounded-xl flex items-center justify-center hover:bg-[#F9F3EA] transition-colors duration-150 ease-out"
                >
                  {copied ? <Check size={14} strokeWidth={1.75} className="text-[#3d6b00]" /> : <Copy size={14} strokeWidth={1.75} className="text-[#4b4f3b]" />}
                </button>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 bg-[#F9F3EA] border border-[#E8E8E6] rounded-2xl px-4 py-3">
            <Lock size={16} strokeWidth={1.75} className="text-[#141900] shrink-0" />
            <div>
              <p className="text-[12px] font-semibold text-[#141900]">{tr("Public payment on Ethereum mainnet")}</p>
              <p className="text-[12px] text-[#4b4f3b] leading-relaxed">
                {tr("Signed in your own wallet. Anyone can see the amount, your address and the recipient on Ethereum.")}
              </p>
            </div>
          </div>

          {/* Token */}
          <div className="relative">
            <button
              type="button"
              onClick={() => !lockAmount && setShowTokenPicker(!showTokenPicker)}
              disabled={lockAmount}
              aria-expanded={showTokenPicker}
              className="w-full min-h-[44px] flex items-center justify-between gap-3 bg-[#F9F3EA] border border-[#E8E8E6] rounded-2xl px-4 py-3 hover:bg-[#F2EDE4] transition-colors duration-150 ease-out"
            >
              <div className="flex items-center gap-3">
                {selectedToken.icon}
                <div className="text-left">
                  <p className="text-[15px] font-semibold text-[#141900]">{selectedToken.symbol}</p>
                  <p className="text-[12.5px] text-[#4b4f3b]">{selectedToken.name}</p>
                </div>
              </div>
              <ChevronDown size={16} strokeWidth={1.75} className={`text-[#4b4f3b] ${showTokenPicker ? 'rotate-180' : ''}`} />
            </button>
            {showTokenPicker && (
              <div className="absolute top-full left-0 right-0 z-10 mt-1 bg-white rounded-2xl shadow-sm border border-[#E8E8E6] overflow-hidden">
                {TOKENS.map((t) => (
                  <button
                    key={t.symbol}
                    type="button"
                    onClick={() => { setSelectedToken(t); setShowTokenPicker(false); setAmount(''); }}
                    className={`w-full min-h-[44px] flex items-center gap-3 px-4 py-3 hover:bg-[#F9F3EA] transition-colors duration-150 ease-out ${t.symbol === selectedToken.symbol ? 'bg-[#F9F3EA]' : ''}`}
                  >
                    {t.icon}
                    <div className="text-left flex-1">
                      <p className="text-[14px] font-semibold text-[#141900]">{tr(t.symbol)}</p>
                      <p className="text-[12.5px] text-[#4b4f3b]">{tr(t.name)}</p>
                    </div>
                    {t.symbol === selectedToken.symbol && <Check size={16} strokeWidth={1.75} className="text-[#141900]" />}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Amount */}
          <div className="bg-[#F9F3EA] border border-[#E8E8E6] rounded-2xl px-4 py-4">
            <div className="flex items-center gap-3">
              <input
                inputMode="decimal"
                autoComplete="off"
                placeholder="0.00"
                aria-label={tr("Amount in {symbol}", { symbol: selectedToken.symbol })}
                value={amount}
                readOnly={lockAmount}
                onChange={(e) => setAmount(e.target.value)}
                aria-invalid={typed.problem ? true : undefined}
                className="flex-1 bg-transparent text-[28px] font-semibold tabular-nums text-[#141900] outline-none placeholder:text-[#626554] w-0"
              />
              <span className="text-[16px] font-semibold text-[#4b4f3b] shrink-0">{selectedToken.symbol}</span>
            </div>
            <p className="text-[12px] text-[#4b4f3b] mt-1 tabular-nums">{tr("You hold {heldText} {symbol} on Ethereum", { heldText, symbol: selectedToken.symbol })}</p>
            {typed.problem && <p className="text-[12.5px] text-[#C0362C] mt-1" role="alert">{tr(typed.problem.says, typed.problem.vars)}</p>}
          </div>

          {!lockAmount && (
            <div className="flex gap-2">
              {(selectedToken.symbol === 'ETH' ? ['0.001', '0.01', '0.1', '1'] : ['10', '50', '100', '500']).map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setAmount(v)}
                  className="flex-1 min-h-[44px] rounded-xl bg-[#F9F3EA] border border-[#E8E8E6] text-[12px] font-semibold tabular-nums text-[#141900] hover:bg-[#F2EDE4] transition-colors duration-150 ease-out"
                >
                  {v}
                </button>
              ))}
            </div>
          )}

          {problem && (
            <p role="alert" className="text-[13px] text-[#C0362C] bg-[#FFF4F4] border border-[#F1C7C3] rounded-xl px-3 py-2 flex items-start gap-2">
              <AlertTriangle size={14} strokeWidth={1.75} className="mt-0.5 shrink-0" /> {problem}
            </p>
          )}

          {wrongChain ? (
            <button
              type="button"
              onClick={() => switchChainAsync({ chainId: MAINNET }).catch(() => setProblem(tr("Your wallet did not switch networks.")))}
              disabled={isSwitching}
              className="w-full min-h-[48px] flex items-center justify-center gap-2 rounded-2xl bg-[#141900] text-white font-semibold text-[15px] disabled:opacity-40"
            >
              {isSwitching ? tr("Switching…") : tr("Switch wallet to Ethereum mainnet")}
            </button>
          ) : (
            <button
              type="button"
              onClick={handleSend}
              disabled={isPending || !units || units <= 0n || !recipientAddress || !isConnected}
              className="w-full min-h-[48px] flex items-center justify-center gap-2 rounded-2xl bg-[#141900] text-white font-semibold text-[15px] transition-colors duration-150 ease-out disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {isPending ? (
                phase === 'checking' ? tr("Checking balance and gas…") : phase === 'signing' ? tr("Confirm in your wallet…") : tr("Waiting for Ethereum…")
              ) : (
                <><Send size={16} strokeWidth={1.75} />{" "}{tr("Send")}{" "}{units ? typed.text : '0'} {selectedToken.symbol}</>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowQR(!showQR)}
            aria-expanded={showQR}
            className="w-full min-h-[44px] flex items-center justify-center gap-2 rounded-2xl bg-[#F9F3EA] border border-[#E8E8E6] text-[#141900] font-semibold text-[13px] hover:bg-[#F2EDE4] transition-colors duration-150 ease-out"
          >
            <QrCode size={15} strokeWidth={1.75} /> {showQR ? tr("Hide QR code") : tr("Pay from another wallet (QR)")}
          </button>

          {showQR && (
            <div className="flex flex-col items-center gap-3 bg-[#F9F3EA] border border-[#E8E8E6] rounded-2xl p-5">
              <div className="rounded-2xl bg-white border border-[#E8E8E6] overflow-hidden">
                <BrandedQr value={qrUri} title={tr("Payment QR code")} style={{ width: 200 }} />
              </div>
              <p className="text-[12.5px] text-[#4b4f3b] text-center leading-relaxed max-w-[260px]">{tr("Scan with another Ethereum wallet to pay {value} {symbol} on Ethereum mainnet to this address.", { value: units ? typed.text : '?', symbol: selectedToken.symbol })}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
