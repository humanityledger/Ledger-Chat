'use client';

/**
 * ZkBridgePortal — Fee Juice station (gate G2).
 *
 * On Aztec Alpha (NEXT_PUBLIC_AZTEC_NETWORK=alpha, enabled in config.ts) this
 * is where a person moves AZTEC from their own Ethereum wallet into Fee Juice
 * for their private account, through the pinned FeeJuicePortal on Ethereum
 * mainnet (lib/aztec/fee-juice.ts). Each deposit is shown through its whole
 * life: approval, deposit on Ethereum, arriving on Aztec, ready, and consumed
 * by the next Aztec transaction (FeeJuicePaymentMethodWithClaim). Nothing is
 * bridged anywhere else and nothing comes back: the bridge is one way, by
 * protocol design.
 *
 * On the test network fees are sponsored, so there is nothing to bridge and
 * the component says so.
 *
 * Replaces a demo bridge that sent real ETH / USDC / DAI with a plain
 * transfer to the retired Aztec Connect contract (funds sent there are not
 * recoverable), and whose production branch crashed on an unimported icon.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, ArrowRight, CheckCircle2, Clock, ExternalLink, Fuel, Loader2, RefreshCw, X } from 'lucide-react';
import { useAccount, useBalance, useChainId, useDisconnect, usePublicClient, useReadContract, useSwitchChain, useWalletClient } from 'wagmi';
import { useWalletWindow } from '@/lib/wallet/walletWindow';
import { fundingLinks, selfFundLink } from '@/lib/aztec/fund-links';
import { formatUnits } from 'viem';
import { typedAmount } from '@/lib/aztec/wallet/amounts';
import { toast } from 'sonner';

import { AZTEC_WALLET_CONFIG, networkLabel } from '@/lib/aztec/wallet/config';
import { useAztecWallet } from '@/lib/aztec/wallet/useAztecWallet';
import { fmtAztecExact, getPrivateWallet, humanError } from '@/lib/aztec/wallet/client';
import { ERC20_ABI, l1ClientsFromViem, pinnedFeeJuice, type BridgeStep, type FeeJuiceClaim } from '@/lib/aztec/fee-juice';
import { useT } from '@/lib/i18n/client';

interface ZkBridgePortalProps {
  userAddress: string;
  onClose?: () => void;
  className?: string;
}

const MAINNET_CHAIN_ID = 1;

const STEP_LABEL: Record<BridgeStep, string> = {
  checking: 'Checking your AZTEC and ETH balances',
  approving: 'Approve the exact amount in your wallet',
  'approval-confirming': 'Waiting for the approval on Ethereum',
  depositing: 'Confirm the deposit in your wallet',
  'deposit-confirming': 'Depositing on Ethereum. Waiting for the block',
  deposited: 'Deposited on Ethereum',
};

const shortHash = (h?: string) => (h ? `${h.slice(0, 10)}…${h.slice(-6)}` : '');

export function ZkBridgePortal({ userAddress, onClose, className = '' }: ZkBridgePortalProps) {
  const t = useT();
  const alpha = AZTEC_WALLET_CONFIG.network === 'mainnet';
  return (
    <div className={`bg-white rounded-3xl border border-[#E8E8E6] shadow-sm overflow-hidden flex flex-col ${className}`}>
      <div className="px-5 py-4 flex items-center justify-between border-b border-[#E8E8E6] bg-[#F9F3EA]">
        <div className="flex items-center gap-3">
          <span className="w-9 h-9 rounded-xl bg-[#F9F3EA] border border-[#E8E8E6] text-[#141900] flex items-center justify-center" aria-hidden="true">
            <Fuel size={18} strokeWidth={1.75} />
          </span>
          <div>
            <h2 className="text-[15px] font-semibold text-[#141900] leading-tight">{t("Network fees")}</h2>
            <p className="text-[12px] text-[#626554]">{t(networkLabel())}</p>
          </div>
        </div>
        {onClose && (
          <button type="button" onClick={onClose} aria-label={t("Close")} className="w-11 h-11 -mr-2 rounded-full flex items-center justify-center text-[#626554] hover:bg-black/5">
            <X size={18} />
          </button>
        )}
      </div>
      {alpha ? (
        <FeeJuiceStation userAddress={userAddress} />
      ) : (
        <div className="p-5 text-[14px] leading-relaxed text-[#4b4f3b]">
          {t("On the Aztec test network every transaction is paid by the network's sponsor, so there is nothing to top up. On Aztec Alpha you pay fees in Fee Juice, which you add here from your Ethereum wallet.")}
        </div>
      )}
    </div>
  );
}

/** Fee Juice for the private wallet on Aztec Alpha: balance, bridge from Ethereum, deposits on their way. Also shown inside the wallet panel. */
export function FeeJuiceStation({ userAddress }: { userAddress: string }) {
  const t = useT();
  const { state, open, walletConnected, sameAccount, linkedComputer } = useAztecWallet(userAddress);
  const { address: evm, isConnected } = useAccount();
  const chainId = useChainId();
  const { switchChainAsync, isPending: switching } = useSwitchChain();
  const publicClient = usePublicClient({ chainId: MAINNET_CHAIN_ID });
  const { data: walletClient } = useWalletClient({ chainId: MAINNET_CHAIN_ID });
  const pin = pinnedFeeJuice('mainnet');
  // On a computer linked to the phone no Ethereum wallet is connected here, but the account is the
  // same address: read its balances (read-only, public RPC) instead of showing nothing.
  const evmAddr = (evm ?? (linkedComputer && /^0x[a-fA-F0-9]{40}$/.test(userAddress) ? userAddress : undefined)) as `0x${string}` | undefined;

  const { data: eth } = useBalance({ address: evmAddr, chainId: MAINNET_CHAIN_ID, query: { enabled: !!evmAddr } });
  const { data: aztecUnits, refetch: refetchAztec } = useReadContract({
    address: pin.token as `0x${string}`,
    abi: ERC20_ABI,
    functionName: 'balanceOf',
    args: evmAddr ? [evmAddr] : undefined,
    chainId: MAINNET_CHAIN_ID,
    query: { enabled: !!evmAddr },
  });
  const { data: decimalsRaw } = useReadContract({
    address: pin.token as `0x${string}`,
    abi: ERC20_ABI,
    functionName: 'decimals',
    chainId: MAINNET_CHAIN_ID,
  });
  const decimals = decimalsRaw === undefined ? undefined : Number(decimalsRaw);

  const [amount, setAmount] = useState('');
  const [step, setStep] = useState<BridgeStep | null>(null);
  const [l1Tx, setL1Tx] = useState<string | undefined>();
  const [error, setError] = useState<string | null>(null);
  const [recovering, setRecovering] = useState(false);
  // Explicit per-deposit consent to what becomes public; never persisted.
  const [ackPublic, setAckPublic] = useState(false);
  // Private fees (lib/aztec/private-fees.ts): offered once the account exists and the shared PrivateFPC is registered.
  const privateOffered = state.phase === 'ready' && getPrivateWallet().privateFeesAvailable();
  const [privateFees, setPrivateFees] = useState(true);
  const usePrivate = privateOffered && privateFees;
  // Idempotency: one deposit at a time, whatever the number of taps.
  const submitting = useRef(false);

  const fj = state.feeJuice;
  const ready = state.phase === 'ready' || state.phase === 'needs-fee-juice';

  useEffect(() => {
    if (ready && state.aztecAddress) {
      getPrivateWallet().refreshFeeJuice().catch(() => {});
    }
  }, [ready, state.aztecAddress]);

  const typed = useMemo(() => (decimals === undefined ? null : typedAmount(amount, decimals)), [amount, decimals]), units = typed?.units ?? null;

  const held = typeof aztecUnits === 'bigint' ? aztecUnits : 0n;
  // Only a balance actually read says "too much": with no wallet connected there is nothing to compare.
  const tooMuch = !!evmAddr && typeof aztecUnits === 'bigint' && units !== null && units > held;
  // A deposit is claimed whole by one transaction, which must cover its maximum fee: below this, the
  // account cannot be created with it (lib/aztec/fee-juice.ts budgetFeeFor, for estimated gas limits). AZTEC and Fee Juice are 1:1.
  const minDeposit = fj?.minForTx && fj.minForTx > 0n ? fj.minForTx : 0n;
  // Deposits that arrived: the account can be tried with the largest, so no more AZTEC is asked for before that.
  const arrived = state.phase === 'needs-fee-juice' ? (fj?.claims ?? []).filter((c) => c.ready).length : 0;
  const minWhole = minDeposit > 0n ? ((minDeposit + 10n ** 18n - 1n) / 10n ** 18n).toString() : null;
  const tooSmall = units !== null && minDeposit > 0n && state.phase === 'needs-fee-juice' && units < minDeposit;
  const wrongChain = isConnected && chainId !== MAINNET_CHAIN_ID;
  // The minimum is the natural first amount: written in for the person, still editable.
  useEffect(() => {
    if (minWhole && state.phase === 'needs-fee-juice' && !arrived) setAmount((a) => (a.trim() ? a : minWhole));
  }, [minWhole, state.phase, arrived]);
  const { open: openWalletModal } = useWalletWindow();
  const { disconnect } = useDisconnect();
  const busy = step !== null && step !== 'deposited';

  const bridge = useCallback(async () => {
    if (submitting.current || !units || !walletClient || !publicClient || !ackPublic) return;
    submitting.current = true;
    setError(null);
    setL1Tx(undefined);
    try {
      const l1 = l1ClientsFromViem(publicClient, walletClient);
      const onStep = (s: BridgeStep, hash?: string) => {
        setStep(s);
        if (hash) setL1Tx(hash);
      };
      if (usePrivate) await getPrivateWallet().bridgePrivateFeeJuice(l1, units, onStep);
      else await getPrivateWallet().bridgeFeeJuice(l1, units, onStep);
      setAmount('');
      setAckPublic(false);
      refetchAztec();
      toast.success(t("Deposited on Ethereum. Your Fee Juice arrives on Aztec in a few minutes."));
    } catch (err) {
      setError(t(humanError(err)));
      setStep(null);
    } finally {
      submitting.current = false;
    }
  }, [units, walletClient, publicClient, refetchAztec, ackPublic, usePrivate]);

  // Quiet search while the person deposits from their wallet app: a toast only when something is found.
  const lookQuietly = useCallback(async (): Promise<number> => {
    if (!publicClient) return 0;
    const n = await getPrivateWallet()
      .recoverFeeJuiceClaims({ getLogs: (a) => publicClient.getLogs(a), getBlockNumber: () => (publicClient as any).getBlockNumber() })
      .catch(() => 0);
    if (n) toast.success(t("Your deposit was found. Your account is created as soon as it reaches Aztec, in a few minutes."));
    return n;
  }, [publicClient]);

  const recover = useCallback(async () => {
    if (!publicClient || recovering) return;
    setRecovering(true);
    try {
      const n = await getPrivateWallet().recoverFeeJuiceClaims({ getLogs: (a) => publicClient.getLogs(a), getBlockNumber: () => (publicClient as any).getBlockNumber() });
      toast.success(n ? t("Found {n} deposit{value} on Ethereum.", { n, value: n === 1 ? '' : 's' }) : t("No deposits to this account were found on Ethereum."));
    } catch (err) {
      toast.error(t(humanError(err)));
    } finally {
      setRecovering(false);
    }
  }, [publicClient, recovering]);

  if (!state.aztecAddress) {
    return (
      <div className="p-5 space-y-3">
        <p className="text-[14px] text-[#4b4f3b] leading-relaxed">{t("Open your private wallet first. Fee Juice is added to that account.")}</p>
        <button
          type="button"
          disabled={!walletConnected || !sameAccount || state.phase === 'signing' || state.phase === 'starting'}
          onClick={() => open().catch((e) => toast.error(t(humanError(e))))}
          className="w-full min-h-[44px] rounded-2xl bg-[#141900] text-white text-[14px] font-semibold disabled:opacity-40"
        >
          {state.phase === 'signing' || state.phase === 'starting' ? state.step ?? t("Opening…") : t("Open private wallet")}
        </button>
        {linkedComputer && (
          <p className="text-[13px] text-[#4b4f3b] leading-relaxed">
            {t("This computer is linked to your phone. Opening the private wallet sends a request to your phone: open Ledger Chat there and tap Approve.")}
          </p>
        )}
        {state.error && <p className="text-[13px] text-[#C0362C]">{state.error}</p>}
      </div>
    );
  }

  return (
    <div className="p-5 space-y-4">
      {state.phase === 'needs-fee-juice' && (
        <div className="rounded-xl border border-[#F1C7C3] bg-[#FFF4F4] px-4 py-3 text-[13.5px] leading-relaxed text-[#C0362C]">{state.step}</div>
      )}

      {arrived > 0 && (
        <div className="rounded-2xl border border-[#ecffa8] bg-[#faffe6] px-4 py-3 space-y-2.5" data-testid="create-with-deposit">
          <p className="text-[14px] leading-relaxed text-[#3d6b00]">{t("Your AZTEC has arrived on Aztec. Create your account with it: do not deposit more before trying.")}</p>
          <button
            type="button"
            onClick={() => void getPrivateWallet().createAccountNow().catch((e) => toast.error(t(humanError(e))))}
            className="w-full min-h-[44px] rounded-2xl bg-[#141900] text-white text-[14px] font-semibold"
          >
            {t("Create my account now")}
          </button>
        </div>
      )}

      <dl className="grid grid-cols-2 gap-3">
        <Stat label={t("Fee Juice on Aztec")} value={fj ? fmtAztecExact(fj.balance) : '…'} />
        <Stat label={t("AZTEC on Ethereum")} value={!evmAddr ? '—' : decimals === undefined || typeof aztecUnits !== 'bigint' ? '…' : formatUnits(held, decimals)} />
        <Stat label={t("ETH for Ethereum gas")} value={!evmAddr ? '—' : eth ? Number(eth.formatted).toFixed(5) : '…'} />
        <Stat label={t("Next fee paid by")} value={fj ? t(planLabel(fj.plan)) : '…'} />
      </dl>

      <div>
        <label htmlFor="fj-amount" className="block text-[12px] font-medium text-[#626554] mb-1.5">{t("AZTEC to add as Fee Juice")}</label>
        <div className="flex gap-2">
          <input
            id="fj-amount"
            inputMode="decimal"
            autoComplete="off"
            placeholder="0.0"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            aria-invalid={typed?.problem ? true : undefined}
            disabled={busy}
            className="flex-1 min-h-[44px] rounded-2xl bg-[#F9F3EA] border border-[#E8E8E6] px-4 text-[16px] font-mono tabular-nums text-[#141900] outline-none focus:border-[#141900]"
          />
        </div>
        {typed?.problem && <p className="mt-1.5 text-[13px] text-[#C0362C]" role="alert">{t(typed.problem.says, typed.problem.vars)}</p>}
        {tooMuch && <p className="mt-1.5 text-[13px] text-[#C0362C]">{t("That is more AZTEC than your Ethereum wallet holds.")}</p>}
        {minWhole && state.phase === 'needs-fee-juice' && (
          <p className={`mt-1.5 text-[14px] leading-snug ${tooSmall ? 'text-[#C0362C]' : 'text-[#4b4f3b]'}`}>{t("Add at least {0} in one deposit: creating your account must be able to cover its maximum network fee. Only the gas used is charged; the rest stays as Fee Juice for your next payments. The Ethereum fee for the deposit is the same whatever the amount.", { 0: <strong>{t("{minWhole} AZTEC", { minWhole })}</strong> })}</p>
        )}
      </div>

      {!isConnected ? (
        <AddAztecOptions minWhole={minWhole} amount={units && typed ? typed.text : ''} onConnect={() => openWalletModal({ view: 'Connect' }).catch((e) => toast.error(t(humanError(e))))} onLook={lookQuietly} onRecover={recover} recovering={recovering} />
      ) : wrongChain ? (
        <button
          type="button"
          disabled={switching}
          onClick={() => switchChainAsync({ chainId: MAINNET_CHAIN_ID }).catch((e) => toast.error(t(humanError(e))))}
          className="w-full min-h-[44px] rounded-2xl bg-[#141900] text-white text-[14px] font-semibold disabled:opacity-40"
        >
          {switching ? t("Switching…") : t("Switch your wallet to Ethereum mainnet")}
        </button>
      ) : (
        <>
        {evm && (
          <div className="flex items-center justify-between gap-2 rounded-xl bg-[#F9F3EA] border border-[#E8E8E6] px-3 py-2" data-testid="funding-wallet">
            <span className="text-[12.5px] text-[#4b4f3b] min-w-0">
              {t("Paying from")} <span className="font-mono text-[#141900]">{evm.slice(0, 6)}…{evm.slice(-4)}</span>
            </span>
            <button type="button" disabled={busy} onClick={() => disconnect()} className="shrink-0 text-[12.5px] font-medium text-[#141900] underline disabled:opacity-40">{t("Use another wallet")}</button>
          </div>
        )}
        <label className="flex items-start gap-2 text-[12.5px] leading-snug text-[#4b4f3b]">
          <input type="checkbox" className="mt-0.5" checked={ackPublic} disabled={busy} onChange={(e) => setAckPublic(e.target.checked)} />
          {usePrivate ? (
            <span>{t("I understand this deposit is public on Ethereum. My later fees are paid by a shared private fee contract, so my Aztec account is not shown as the payer. That contract keeps the maximum fee of each payment, with no refund, and Fee Juice cannot be sent back.")}</span>
          ) : (
            <span>{t("I understand this deposit is public on Ethereum, links my Ethereum and Aztec addresses, and that my Aztec account pays each fee publicly, so my transactions can be linked. Fee Juice cannot be sent back.")}</span>
          )}
        </label>
        {privateOffered && (
          <label data-testid="private-fees-choice" className="flex items-start gap-2 text-[12.5px] leading-snug text-[#4b4f3b]">
            <input type="checkbox" className="mt-0.5" checked={privateFees} disabled={busy} onChange={(e) => { setPrivateFees(e.target.checked); setAckPublic(false); }} />
            <span>{t("Pay my network fees privately (shared PrivateFPC, maintained by the Aztec community; Ledger Chat runs none)")}</span>
          </label>
        )}
        <button
          type="button"
          disabled={!units || tooMuch || tooSmall || busy || !walletClient || !ackPublic}
          onClick={bridge}
          className="w-full min-h-[44px] rounded-2xl bg-[#141900] text-white text-[14px] font-semibold flex items-center justify-center gap-2 disabled:opacity-40"
        >
          {busy ? <Loader2 size={16} className="animate-spin" /> : <ArrowRight size={16} />}
          {busy ? t(STEP_LABEL[step!]) : t("Add Fee Juice")}
        </button>
        </>
      )}

      {step && (
        <p className="text-[13px] text-[#4b4f3b] flex items-center gap-2" role="status">
          {step === 'deposited' ? <CheckCircle2 size={14} className="text-[#6F9400]" /> : <Clock size={14} />}
          {t(STEP_LABEL[step])}
          {l1Tx && (
            <a href={`https://etherscan.io/tx/${l1Tx}`} target="_blank" rel="noopener noreferrer" className="font-mono text-[12px] underline inline-flex items-center gap-1">
              {shortHash(l1Tx)} <ExternalLink size={11} />
            </a>
          )}
        </p>
      )}
      {error && (
        <p className="text-[13px] text-[#C0362C] flex items-start gap-2" role="alert">
          <AlertTriangle size={14} className="mt-0.5 shrink-0" /> {error}
        </p>
      )}

      {fj && fj.claims.length > 0 && (
        <div>
          <h3 className="text-[12px] font-medium text-[#626554] mb-2">{t("Deposits on their way")}</h3>
          <ul className="space-y-2">
            {fj.claims.map(({ claim, ready: isReady }) => (
              <ClaimRow key={claim.messageHash} claim={claim} ready={isReady} />
            ))}
          </ul>
        </div>
      )}

      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => getPrivateWallet().refreshFeeJuice().catch(() => {})}
          className="min-h-[44px] px-3 text-[13px] font-medium text-[#141900] inline-flex items-center gap-1.5"
        >
          <RefreshCw size={14} />{" "}{t("Refresh")}
        </button>
        {AZTEC_WALLET_CONFIG.l1FromBlock > 0n && (
          <button type="button" onClick={recover} disabled={recovering} className="min-h-[44px] px-3 text-[13px] font-medium text-[#141900] disabled:opacity-40">
            {recovering ? t("Searching Ethereum…") : t("Find deposits made on another device")}
          </button>
        )}
      </div>

      <div className="rounded-xl border border-[#E8E8E6] bg-[#F9F3EA] px-4 py-3.5 text-[12.5px] leading-relaxed text-[#4b4f3b] space-y-2">
        <p>
          {t("{0} the amounts, senders and recipients of your private payments, and your private balances.", { 0: <strong className="text-[#141900] font-semibold">{t("What stays private:")}</strong> })}</p>
        <p>
          {t("{0} the deposit on Ethereum (your Ethereum address, the amount and your Aztec address), and the fact that your Aztec account pays each network fee. Someone watching can link your Aztec transactions to each other and to this deposit.", { 0: <strong className="text-[#141900]">{t("What is public:")}</strong> })}</p>
        <p>
          {t("The bridge is one way: Fee Juice can only pay Aztec fees and cannot be sent back to Ethereum. Add only what you expect to spend on fees.")}
        </p>
      </div>

    </div>
  );
}


function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-[#F9F3EA] border border-[#E8E8E6] px-3.5 py-2.5">
      <dt className="text-[11.5px] text-[#626554]">{label}</dt>
      <dd className="text-[15px] font-semibold text-[#141900] font-mono tabular-nums truncate">{value}</dd>
    </div>
  );
}

function planLabel(plan: string): string {
  if (plan === 'claim') return 'Arrived deposit';
  if (plan === 'balance') return 'Your Fee Juice';
  if (plan === 'wait-claim') return 'Waiting for deposit';
  if (plan === 'top-up') return 'Add more Fee Juice';
  return 'Add Fee Juice';
}

function ClaimRow({ claim, ready }: { claim: FeeJuiceClaim; ready: boolean }) {
  const t = useT();
  return (
    <li className="rounded-2xl border border-[#E8E8E6] px-3.5 py-2.5 flex items-center justify-between gap-3">
      <span className="flex flex-col min-w-0">
        <span className="text-[14px] font-semibold text-[#141900] font-mono tabular-nums">{t("{formatUnits} AZTEC", { formatUnits: formatUnits(BigInt(claim.claimAmount), 18) })}</span>
        {claim.l1TxHash && (
          <a href={`https://etherscan.io/tx/${claim.l1TxHash}`} target="_blank" rel="noopener noreferrer" className="text-[12px] font-mono text-[#626554] underline truncate">
            {shortHash(claim.l1TxHash)}
          </a>
        )}
      </span>
      <span className={`shrink-0 text-[12px] font-semibold px-2.5 py-1 rounded-full ${ready ? 'bg-[#FAFFE6] text-[#3D6B00]' : 'bg-[#F2EDE4] text-[#4b4f3b]'}`}>
        {ready ? t("Ready, used by your next transaction") : t("Arriving on Aztec")}
      </span>
    </li>
  );
}

/**
 * What the account holds on Ethereum (read-only): ETH for gas and AZTEC to bridge as Fee Juice.
 * Works on a computer linked to the phone too: the account address is the session address.
 */
export function EthereumHoldings({ userAddress }: { userAddress: string }) {
  const { address: evm } = useAccount();
  const pin = pinnedFeeJuice('mainnet');
  const who = (evm ?? (/^0x[a-fA-F0-9]{40}$/.test(userAddress) ? userAddress : undefined)) as `0x${string}` | undefined;
  const { data: eth } = useBalance({ address: who, chainId: MAINNET_CHAIN_ID, query: { enabled: !!who } });
  const { data: units } = useReadContract({
    address: pin.token as `0x${string}`, abi: ERC20_ABI, functionName: 'balanceOf',
    args: who ? [who] : undefined, chainId: MAINNET_CHAIN_ID, query: { enabled: !!who },
  });
  const { data: dec } = useReadContract({ address: pin.token as `0x${string}`, abi: ERC20_ABI, functionName: 'decimals', chainId: MAINNET_CHAIN_ID });
  const rows: [string, string][] = [
    ['ETH', eth ? Number(eth.formatted).toFixed(5) : '…'],
    ['AZTEC', units === undefined || dec === undefined ? '…' : Number(formatUnits(units as bigint, Number(dec))).toLocaleString(undefined, { maximumFractionDigits: 4 })],
  ];
  return (
    <>
      {rows.map(([k, v]) => (
        <div key={k} className="flex items-baseline justify-between py-3 border-t border-[#f2ede4] first:border-t-0">
          <span className="text-[14px] text-[#626554]">{k}</span>
          <span className="text-[15px] font-semibold tabular-nums">{v}</span>
        </div>
      ))}
    </>
  );
}

/**
 * No Ethereum wallet connected here (3 Dec 2026). Most people sign in with ZKPassport and a passkey,
 * so the account has no Ethereum wallet: the AZTEC comes from a wallet they connect only for this
 * (it never becomes the account: lib/g8/passkeySession.ts), or from their wallet app opening the
 * deposit page itself (/fees, signed out there), with this account's address and claim already in
 * the link. Either way the deposit is found here by itself.
 */
function AddAztecOptions({ minWhole, amount, onConnect, onLook, onRecover, recovering }: { minWhole: string | null; amount: string; onConnect: () => void; onLook: () => Promise<number>; onRecover: () => Promise<void> | void; recovering: boolean }) {
  const t = useT();
  const [link, setLink] = useState<string | null>(null);
  const [linkError, setLinkError] = useState<string | null>(null);
  const [watching, setWatching] = useState(false);
  const [copied, setCopied] = useState(false);
  const want = (amount || minWhole) ?? null;
  const phone = typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '') && !(window as any).ethereum;

  useEffect(() => {
    let live = true;
    getPrivateWallet().feeRequestLink()
      .then((base) => { if (live) setLink(selfFundLink(base, want)); })
      .catch((e) => { if (live) setLinkError(humanError(e)); });
    return () => { live = false; };
  }, [want]);

  // After the person left for their wallet app: look for the deposit when they come back, and every 30 s.
  const lookRef = useRef(onLook);
  lookRef.current = onLook;
  useEffect(() => {
    if (!watching) return;
    const look = () => {
      if (document.visibilityState !== 'visible') return;
      void lookRef.current().then((n) => { if (n > 0) setWatching(false); });
    };
    const id = window.setInterval(look, 30_000);
    document.addEventListener('visibilitychange', look);
    const stop = window.setTimeout(() => setWatching(false), 45 * 60_000);
    return () => { window.clearInterval(id); window.clearTimeout(stop); document.removeEventListener('visibilitychange', look); };
  }, [watching]);

  const apps = link ? fundingLinks(link) : [];
  const copy = async () => {
    if (!link) return;
    try { await navigator.clipboard.writeText(link); setCopied(true); setWatching(true); window.setTimeout(() => setCopied(false), 2500); } catch { /* the link stays visible below */ }
  };

  return (
    <div className="space-y-3" data-testid="add-aztec-options">
      <div className="rounded-2xl border border-[#E8E8E6] bg-[#F9F3EA] p-4">
        <p className="text-[13.5px] font-semibold text-[#141900]">{t("What you need")}</p>
        <ul className="mt-2 space-y-1.5 text-[13px] leading-snug text-[#4b4f3b]">
          <li>{t("An Ethereum wallet (MetaMask, Trust, Coinbase Wallet, Rabby or another).")}</li>
          <li>{minWhole ? t("At least {value} AZTEC in it.", { value: minWhole }) : t("The AZTEC you want to add, in it.")}</li>
          <li>{t("A little ETH in it for Ethereum gas: one approval and one deposit.")}</li>
        </ul>
        <p className="mt-2 text-[12.5px] leading-snug text-[#626554]">{t("You sign in to Ledger Chat with ZKPassport: this wallet only pays the deposit. It does not become your account.")}</p>
      </div>

      <button type="button" onClick={onConnect} className="w-full min-h-[48px] rounded-2xl bg-[#141900] text-white text-[14.5px] font-semibold" data-testid="connect-funding-wallet">
        {t("Connect Ethereum wallet")}
      </button>

      {link && (
        <div className="rounded-2xl border border-[#E8E8E6] p-4">
          <p className="text-[13.5px] font-semibold text-[#141900]">{phone ? t("Or open it in your wallet app") : t("Or use your wallet on another device")}</p>
          <p className="mt-1 text-[12.5px] leading-snug text-[#4b4f3b]">
            {phone
              ? t("The deposit page opens inside your wallet's own browser, already filled in for this account. Deposit there, then come back here: it is found by itself.")
              : t("Open this link where your wallet is (for example your phone's wallet browser). It is filled in for this account; come back here after the deposit.")}
          </p>
          {phone && (
            <div className="mt-3 grid grid-cols-3 gap-2">
              {apps.map((a) => (
                <a key={a.id} href={a.href} onClick={() => setWatching(true)} rel="noopener noreferrer"
                  className="min-h-[44px] rounded-xl border border-[#E8E8E6] bg-white text-[12.5px] font-medium text-[#141900] flex items-center justify-center text-center px-1">
                  {a.label}
                </a>
              ))}
            </div>
          )}
          <button type="button" onClick={() => { void copy(); }} className="mt-2 w-full min-h-[40px] rounded-xl border border-[#E8E8E6] text-[13px] font-medium text-[#141900]">
            {copied ? t("Link copied") : t("Copy deposit link")}
          </button>
        </div>
      )}
      {linkError && <p className="text-[12.5px] text-[#C0362C]">{t(linkError)}</p>}

      {watching && (
        <p className="text-[12.5px] text-[#4b4f3b] flex items-center gap-2" role="status" data-testid="watching-deposit">
          <Loader2 size={13} className="animate-spin shrink-0" />
          {t("Looking for your deposit on Ethereum every 30 s. It shows up a minute or two after you confirm it.")}
        </p>
      )}
      <button type="button" onClick={() => { void onRecover(); }} disabled={recovering} className="w-full min-h-[40px] rounded-xl text-[13px] font-medium text-[#141900] underline disabled:opacity-40">
        {recovering ? t("Looking…") : t("I already deposited: find it")}
      </button>
    </div>
  );
}
