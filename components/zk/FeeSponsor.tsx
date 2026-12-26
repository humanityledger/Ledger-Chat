'use client';

/**
 * Pay a contact's network fees on Aztec Alpha (Fee Juice), from your own Ethereum wallet.
 *
 * On Alpha every transaction pays its fee in Fee Juice, which only exists by bridging the
 * AZTEC token from Ethereum. Most people have none, so they cannot create their private
 * account or receive-and-spend a payment. A contact who has AZTEC opens the link the new
 * user shared (PrivateWallet.feeRequestLink) and deposits AZTEC for them through the pinned
 * FeeJuicePortal. The link holds the recipient's Aztec address and the hash of a claim
 * secret derived from the recipient's own wallet signature, nothing secret: only the
 * recipient can claim the deposit, on any device.
 *
 * Public on Ethereum: the sponsor's address, the recipient's Aztec address and the amount.
 */

import React, { useCallback, useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, ExternalLink, Fuel, Loader2 } from 'lucide-react';
import { useAccount, useChainId, usePublicClient, useReadContract, useSwitchChain, useWalletClient } from 'wagmi';
import { useWalletWindow } from '@/lib/wallet/walletWindow';
import { formatUnits } from 'viem';
import { typedAmount } from '@/lib/aztec/wallet/amounts';
import { AZTEC_WALLET_CONFIG, networkLabel } from '@/lib/aztec/wallet/config';
import { SPONSOR_SECRET_INDEX, humanError } from '@/lib/aztec/wallet/client';
import { bridgeFeeJuice, ERC20_ABI, l1ClientsFromViem, pinnedFeeJuice, type BridgeStep } from '@/lib/aztec/fee-juice';
import { useT } from '@/lib/i18n/client';
import { linkAmount } from '@/lib/aztec/fund-links';

const MAINNET = 1;
const HEX32 = /^0x[0-9a-fA-F]{64}$/;
const STEP_TEXT: Record<BridgeStep, string> = {
  checking: 'Checking…',
  approving: 'Approve the amount in your wallet…',
  'approval-confirming': 'Waiting for the approval on Ethereum…',
  depositing: 'Confirm the deposit in your wallet…',
  'deposit-confirming': 'Waiting for the deposit on Ethereum…',
  deposited: 'Deposited',
};

export function FeeSponsor() {
  const t = useT();
  const params = useMemo(() => (typeof window === 'undefined' ? null : new URLSearchParams(window.location.search)), []);
  const to = params?.get('to') ?? '';
  const secretHash = params?.get('h') ?? '';
  const valid = HEX32.test(to) && HEX32.test(secretHash);
  // self=1: the person adds AZTEC to their own account, here in their wallet app's browser (lib/aztec/fund-links.ts).
  const self = params?.get('self') === '1';
  const asked = params ? linkAmount(window.location.search) : null;

  const { address, isConnected } = useAccount();
  const chainId = useChainId();
  const { switchChainAsync } = useSwitchChain();
  const { open } = useWalletWindow();
  const publicClient = usePublicClient({ chainId: MAINNET });
  const { data: walletClient } = useWalletClient({ chainId: MAINNET });
  const pin = pinnedFeeJuice('mainnet');
  const { data: held } = useReadContract({ address: pin.token as `0x${string}`, abi: ERC20_ABI, functionName: 'balanceOf', args: address ? [address] : undefined, chainId: MAINNET, query: { enabled: !!address } });

  const [amount, setAmount] = useState(asked ?? '10');
  const [ack, setAck] = useState(false);
  const [step, setStep] = useState<BridgeStep | null>(null);
  const [tx, setTx] = useState<string>();
  const [error, setError] = useState<string | null>(null);
  const busyRef = useRef(false);

  const typed = useMemo(() => typedAmount(amount, 18), [amount]), units = typed.units;

  const pay = useCallback(async () => {
    if (busyRef.current || !units || !ack || !publicClient || !walletClient) return;
    busyRef.current = true;
    setError(null);
    try {
      if (chainId !== MAINNET) await switchChainAsync({ chainId: MAINNET });
      await bridgeFeeJuice(l1ClientsFromViem(publicClient, walletClient), { network: 'mainnet', recipient: to, amount: units, secretHash, secretIndex: SPONSOR_SECRET_INDEX }, (s, h) => {
        setStep(s);
        if (h) setTx(h);
      });
    } catch (e) {
      setError(t(humanError(e)));
      setStep(null);
    } finally {
      busyRef.current = false;
    }
  }, [units, ack, publicClient, walletClient, chainId, switchChainAsync, to, secretHash]);

  const card = 'w-full max-w-md bg-white rounded-3xl border border-black/[0.06] shadow-sm p-6';
  if (AZTEC_WALLET_CONFIG.network !== 'mainnet') {
    return <div className={card}><p className="text-[14px] text-[#4b4f3b]">{t("Network fees are only needed on Aztec Alpha. This build uses the test network, where fees are sponsored.")}</p></div>;
  }
  if (!valid) {
    return <div className={card}><p className="text-[14px] text-[#4b4f3b]">{t("This link is not complete. Ask your contact to copy it again from their private wallet.")}</p></div>;
  }
  const done = step === 'deposited';
  const busy = step !== null && !done;
  return (
    <div className={card}>
      <span className="lg-recessed w-11 h-11 rounded-2xl bg-[#f2ede4] flex items-center justify-center"><Fuel size={20} /></span>
      <h1 className="mt-3 font-display text-[28px] font-normal leading-[1.08] tracking-[-0.04em] text-[#141900]">{self ? t("Add AZTEC to your Ledger Chat account") : t("Pay a contact's network fees")}</h1>
      <p className="mt-1.5 text-[13.5px] leading-relaxed text-[#4b4f3b]">
        {self
          ? t("Your AZTEC becomes Fee Juice for your {networkLabel} account, so it can be created and pay its own transactions. Only you can use it. Fee Juice cannot be sent back.", { networkLabel: t(networkLabel()) })
          : t("Your AZTEC becomes Fee Juice for this {networkLabel} account, so it can be created and pay its own transactions. Only its owner can use it. Fee Juice cannot be sent back.", { networkLabel: t(networkLabel()) })}
      </p>
      <div className="mt-4 rounded-2xl bg-[#f9f3ea] px-4 py-3">
        <p className="text-[12px] text-[#626554]">{t("For the Aztec account")}</p>
        <p className="font-mono text-[12px] break-all text-[#141900]">{to}</p>
      </div>

      {done ? (
        <div className="mt-5 flex gap-2 rounded-2xl bg-[#faffe6] px-4 py-3 text-[13.5px] text-[#3d6b00]">
          <CheckCircle2 size={17} className="shrink-0 mt-0.5" />
          <span>{self
            ? t("Done. Go back to Ledger Chat: it finds the deposit by itself, and your account is created when it reaches Aztec, in a few minutes.")
            : t("Done. The Fee Juice reaches Aztec in a few minutes; your contact's account sets itself up when they open their private wallet.")}</span>
        </div>
      ) : (
        <>
          <label className="mt-5 block text-[13px] font-medium text-[#141900]" htmlFor="fee-amount">{t("Amount of AZTEC")}</label>
          <input id="fee-amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} disabled={busy} aria-invalid={typed.problem ? true : undefined}
            className="mt-1.5 w-full h-11 px-3 rounded-xl border border-[#e8e8e6] text-[15px] outline-none focus:border-[#93958a]" />
          {typed.problem && <p className="mt-1 text-[12.5px] text-[#c0362c]" role="alert">{t(typed.problem.says, typed.problem.vars)}</p>}
          {self && asked && <p className="mt-1 text-[12px] text-[#626554]">{t("At least {value} AZTEC: creating your account must be able to cover its network fee.", { value: asked })}</p>}
          {typeof held === 'bigint' && <p className="mt-1 text-[12px] text-[#626554]">{t("Your Ethereum wallet holds {formatUnits} AZTEC.", { formatUnits: formatUnits(held, 18) })}</p>}
          {typeof held === 'bigint' && !!units && units > held && <p className="mt-1 text-[12.5px] text-[#c0362c]">{t("That is more AZTEC than your Ethereum wallet holds.")}</p>}
          <label className="mt-4 flex gap-2.5 text-[12.5px] leading-relaxed text-[#4b4f3b]">
            <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} disabled={busy} className="mt-0.5" />
            <span>{t("I understand this is public on Ethereum: my address, this Aztec account and the amount. It costs Ethereum gas for an approval and a deposit (about 310,000 gas).")}</span>
          </label>
          {error && <p className="mt-3 flex gap-2 text-[13px] text-[#c0362c]"><AlertTriangle size={15} className="shrink-0 mt-0.5" />{error}</p>}
          {!isConnected ? (
            <button type="button" onClick={() => open()} className="lg-ink mt-5 w-full h-12 rounded-2xl bg-[#141900] text-white text-[14.5px] font-semibold">{t("Connect your Ethereum wallet")}</button>
          ) : (
            <button type="button" onClick={pay} disabled={!units || !ack || busy || (typeof held === 'bigint' && !!units && units > held)}
              className="lg-ink mt-5 w-full h-12 rounded-2xl bg-[#141900] text-white text-[14.5px] font-semibold disabled:opacity-40 flex items-center justify-center gap-2">
              {busy && <Loader2 size={16} className="animate-spin" />}
              {busy ? t(STEP_TEXT[step!]) : self ? t("Add {value} AZTEC", { value: units ? typed.text : '0' }) : t("Pay {value} AZTEC of fees", { value: units ? typed.text : '0' })}
            </button>
          )}
        </>
      )}
      {tx && (
        <a href={`https://etherscan.io/tx/${tx}`} target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center gap-1 text-[12.5px] text-[#141900]">
          {t("View on Etherscan")}{" "}<ExternalLink size={12} />
        </a>
      )}
    </div>
  );
}

/**
 * In the private wallet, while the account waits for Fee Juice: share a link so a contact pays
 * the network fees, and look for the deposit once they have.
 */
export function FeeRequestBox() {
  const t = useT();
  const publicClient = usePublicClient({ chainId: MAINNET });
  const [link, setLink] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  const share = useCallback(async () => {
    setNote(null);
    try {
      const { getPrivateWallet } = await import('@/lib/aztec/wallet/client');
      const l = await getPrivateWallet().feeRequestLink();
      setLink(l);
      const text = 'Can you cover my Ledger Chat network fees? Open this link and pay a few AZTEC from your Ethereum wallet:';
      if (navigator.share) await navigator.share({ title: t("Ledger Chat network fees"), text, url: l }).catch(() => {});
      else { await navigator.clipboard?.writeText(l); setNote(t("Link copied. Send it to a contact in a chat.")); }
    } catch (e) {
      setNote(t(humanError(e)));
    }
  }, []);

  const check = useCallback(async () => {
    if (!publicClient || checking) return;
    setChecking(true);
    setNote(null);
    try {
      const { getPrivateWallet } = await import('@/lib/aztec/wallet/client');
      const n = await getPrivateWallet().recoverFeeJuiceClaims({ getLogs: (a: any) => (publicClient as any).getLogs(a), getBlockNumber: () => (publicClient as any).getBlockNumber() });
      setNote(n ? t("Fee Juice found. Your account is created as soon as it reaches Aztec (a few minutes).") : t("Nothing has arrived yet. Deposits show up a minute or two after the contact pays."));
    } catch (e) {
      setNote(t(humanError(e)));
    } finally {
      setChecking(false);
    }
  }, [publicClient, checking]);

  return (
    <div className="mx-5 mb-5 rounded-2xl border border-black/[0.06] p-4">
      <p className="text-[13.5px] font-semibold text-[#141900]">{t("No AZTEC? Ask a contact")}</p>
      <p className="mt-1 text-[12.5px] leading-relaxed text-black/55">{t("Share a link: a contact pays a few AZTEC of fees for your account from their Ethereum wallet. Only you can use them.")}</p>
      <div className="mt-3 flex gap-2">
        <button type="button" onClick={share} className="lg-ink flex-1 h-10 rounded-xl bg-[#141900] text-white text-[13px] font-medium">{t("Share fee link")}</button>
        <button type="button" onClick={check} disabled={checking} className="flex-1 h-10 rounded-xl border border-[#e8e8e6] text-[13px] flex items-center justify-center gap-1.5">
          {t("{value} Check for fees", { value: checking && <Loader2 size={14} className="animate-spin" /> })}</button>
      </div>
      {link && <p className="mt-2 font-mono text-[11px] break-all text-black/45">{link}</p>}
      {note && <p className="mt-2 text-[12.5px] text-[#4b4f3b]">{note}</p>}
    </div>
  );
}
