'use client';

/**
 * /wallet: the private wallet of an account that signed in with an Ethereum wallet and has not verified with
 * ZKPassport (lib/access/ethereum-wallet.ts). Only that: the chat and the rest of the app stay behind ZKPassport,
 * which middleware.ts decides, not this page.
 *
 * The account is the server's session, never the wallet that happens to be connected: ZkWalletPanel refuses to
 * open when the two differ, so a person cannot open the wrong private wallet by mistake.
 */
import React, { useCallback, useEffect, useState } from 'react';
import { useAccount } from 'wagmi';
import { useWalletWindow } from '@/lib/wallet/walletWindow';
import { PrivateWalletPanel } from '@/components/zk/PrivateWalletPanel';
import { GiftWallet } from '@/components/gifts/GiftWallet';
import { getPrivateWallet } from '@/lib/aztec/wallet/client';
import { Notice, PrimaryButton, TextButton, shortHex } from '@/components/zk/wallet/WalletUI';
import { useSystemSignOut } from '@/hooks/useSystemSignOut';
import { invalidateCusdcBeta } from '@/lib/beta/cusdc-beta-client';
import { personhoodVerifyUrl } from '@/lib/personhood/config';
import { chatWithoutDocument } from '@/lib/access/chat-without-document';
import { ethereumAccessDaysLeft, ethereumAccessOpen } from '@/lib/access/ethereum-wallet';
import { r6WalletWarning } from '@/lib/access/r6-wallet-warning';
import { isPasskeySession } from '@/lib/g8/passkeySession';
import { allRecords } from '@/lib/aztec/wallet/passkey-store';
import { AZTEC_WALLET_CONFIG } from '@/lib/aztec/wallet/config';
import type { TokenBalance } from '@/lib/aztec/wallet/client';
import { useT } from '@/lib/i18n/client';
import { betaStep, type BetaStatus } from './betaStep';

type Account = { address: string; verified: boolean };

const getJson = async <T,>(url: string): Promise<T | null> => {
  try {
    const r = await fetch(url, { credentials: 'include', cache: 'no-store' });
    return r.ok ? ((await r.json()) as T) : null;
  } catch {
    return null;
  }
};

export default function EthereumWalletPage() {
  const t = useT();
  const { address: connected, isConnected, status } = useAccount();
  const { open: openModal } = useWalletWindow();
  const { nuclearDisconnect } = useSystemSignOut();
  const [account, setAccount] = useState<Account | null>(null);
  const [failed, setFailed] = useState(false);
  const [beta, setBeta] = useState<BetaStatus | null>(null);
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [noticeError, setNoticeError] = useState(false);
  const [leaving, setLeaving] = useState(false);
  // E-704: balances come from the wallet state already loaded (never fetched for this); passkeys: undefined while
  // unread, null when unknown (shown as none).
  const [balances, setBalances] = useState<TokenBalance[]>([]);
  const [passkeys, setPasskeys] = useState<number | null | undefined>(undefined);
  const [showSecurity, setShowSecurity] = useState(0);

  useEffect(() => getPrivateWallet().subscribe((s) => setBalances(s.balances)), []);

  useEffect(() => {
    if (!account || account.verified || !ethereumAccessOpen()) return;
    if (isPasskeySession(account.address)) { setPasskeys(1); return; }
    let off = false;
    allRecords(account.address.toLowerCase(), AZTEC_WALLET_CONFIG.network)
      .then((r) => { if (!off) setPasskeys(r.length); })
      .catch(() => { if (!off) setPasskeys(null); });
    return () => { off = true; };
  }, [account]);

  const load = useCallback(async () => {
    setFailed(false);
    const p = await getJson<{ wallet?: string; verified?: boolean }>('/api/personhood/status');
    if (!p?.wallet) { setFailed(true); return; }
    setAccount({ address: p.wallet, verified: p.verified === true });
    setBeta(await getJson<BetaStatus>('/api/beta/cusdc/status'));
  }, []);
  useEffect(() => { void load(); }, [load]);

  const confirmNotice = async () => {
    if (!beta || !agreed || busy) return;
    setBusy(true);
    setNoticeError(false);
    try {
      const r = await fetch('/api/beta/cusdc/status', {
        method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ notice: true, noticeVersion: beta.notice.version }),
      });
      if (!r.ok) throw new Error(String(r.status));
      invalidateCusdcBeta();
      setBeta(await getJson<BetaStatus>('/api/beta/cusdc/status'));
      // An open wallet lists cUSDC at once, not at its next refresh.
      const w = getPrivateWallet();
      if (w.state.phase === 'ready') await w.refresh().catch(() => {});
    } catch {
      setNoticeError(true);
    } finally {
      setBusy(false);
    }
  };

  if (!account) {
    return (
      <main id="main-content" className="min-h-[100dvh] bg-white flex items-center justify-center p-6 text-[#141900]">
        {failed ? (
          <div className="max-w-[420px] space-y-3">
            <Notice tone="warn">{t('Your session could not be read. Try again, or sign in again.')}</Notice>
            <PrimaryButton onClick={() => void load()}>{t('Try again')}</PrimaryButton>
            <a href="/connect?wallet=1" className="block text-center text-[15px] underline">{t('Sign in again')}</a>
          </div>
        ) : (
          <p role="status">{t('Loading your account')}</p>
        )}
      </main>
    );
  }

  const step = betaStep(beta);
  // A passkey account signs with its passkey: it needs no Ethereum wallet here.
  const needsWallet = !isPasskeySession(account.address) && !isConnected && status === 'disconnected';
  const otherWallet = isConnected && !!connected && connected.toLowerCase() !== account.address.toLowerCase() && !isPasskeySession(account.address);
  const r6Warn = passkeys !== undefined && r6WalletWarning({ verified: account.verified, passkeys, balances });
  const daysLeft = ethereumAccessDaysLeft();

  return (
    <main id="main-content" className="h-[100dvh] bg-[#f9f3ea] text-[#141900] flex justify-center" data-testid="ethereum-wallet-page">
      <div className="w-full max-w-[560px] h-full flex flex-col bg-white">
        <header className="flex-none max-h-[55dvh] overflow-y-auto px-5 pt-[max(16px,env(safe-area-inset-top))] pb-3 border-b border-[#e8e8e6] space-y-3">
          <div className="flex items-center justify-between gap-3">
            <p className="min-w-0 text-[14px]">
              <span className="font-mono">{shortHex(account.address)}</span>
              <span className="ml-2 text-[#626554]">{account.verified ? t('Verified') : t('Not verified')}</span>
            </p>
            <TextButton disabled={leaving} onClick={() => { setLeaving(true); void nuclearDisconnect(); }}>{t('Sign out')}</TextButton>
          </div>
          {!account.verified && (
            <p className="text-[14px] leading-snug text-[#4b4f3b]">
              {chatWithoutDocument()
                ? <>{t('Your account is not verified. The chat and your private wallet open all the same, without the verified seal. Sending cUSDC needs ZKPassport.')}{' '}
                    <a href="/chat" className="underline">{t('Open the chat')}</a></>
              : ethereumAccessOpen()
                ? <>{t('You entered with an Ethereum wallet, without verifying. Until 31 December you can use all of Ledger Chat, without the verified seal.')}{' '}
                    <a href="/chat" className="underline">{t('Open the chat')}</a></>
                : <>{t('You entered with an Ethereum wallet, without verifying. Only your private wallet opens here.')}{' '}
                    <a href={personhoodVerifyUrl('')} className="underline">{t('Verify with ZKPassport to use the chat')}</a></>}
            </p>
          )}
          {r6Warn && (
            <section role="status" aria-label={t('Before 31 December')} data-testid="r6-wallet-warning"
              className="rounded-[12px] border border-[#e8e8e6] bg-[#f9f3ea] px-4 py-3 space-y-2">
              <p className="text-[14px] font-medium">
                {t('Before 31 December')}{' · '}
                <span className="tabular-nums">{daysLeft === 1 ? t('1 day left') : t('{days} days left', { days: daysLeft })}</span>
              </p>
              <p className="text-[14px] leading-snug text-[#4b4f3b]">
                {t('This wallet holds money and only your Ethereum wallet opens it. After 31 December it still opens to move money out; the chat does not, until you verify.')}
              </p>
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-[14px]">
                <button type="button" className="underline" onClick={() => setShowSecurity((n) => n + 1)}>{t('Add a passkey')}</button>
                <a href={personhoodVerifyUrl('')} className="underline">{t('Verify with ZKPassport')}</a>
              </div>
            </section>
          )}
          {needsWallet && (
            <Notice>
              <span className="block mb-2">{t('Connect the Ethereum wallet you signed in with.')}</span>
              <PrimaryButton onClick={() => void openModal()}>{t('Connect wallet')}</PrimaryButton>
            </Notice>
          )}
          {otherWallet && (
            <Notice tone="warn">{t('Your wallet is on another account. Choose {account} in it.', { account: shortHex(account.address) })}</Notice>
          )}
          {step === 'document' && (
            <Notice tone="warn">{t('To send cUSDC, verify with ZKPassport first. What you hold stays visible, and you can take it out without verifying.')}{' '}
              <a href={personhoodVerifyUrl('/wallet')} className="underline">{t('Verify with ZKPassport')}</a></Notice>
          )}
          {step === 'confirm' && beta && (
            <section className="space-y-2" aria-label={t('cUSDC beta notice')}>
              <p className="text-[14px] font-medium">{t('To send your cUSDC, confirm this notice once.')}</p>
              <ul className="list-disc pl-5 space-y-1 text-[13px] leading-snug text-[#4b4f3b]">
                {beta.notice.text.map((line) => <li key={line}>{line}</li>)}
              </ul>
              <label className="flex items-start gap-2 text-[14px]">
                <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className="mt-1" />
                <span>{t('I have read and understood this notice.')}</span>
              </label>
              {noticeError && <Notice tone="bad">{t('The notice could not be saved. Try again.')}</Notice>}
              <PrimaryButton onClick={() => void confirmNotice()} disabled={!agreed} busy={busy}>{t('Confirm')}</PrimaryButton>
            </section>
          )}
          {step === 'not-member' && (
            <Notice>{t('cUSDC is not listed because this account is not in the cUSDC beta. If it holds cUSDC, the money is still there: write to Ledger Chat with this account’s address.')}</Notice>
          )}
          {step === 'exits' && <Notice tone="warn">{t('New cUSDC payments are closed for this account. Its balance stays visible.')}</Notice>}
          {step === 'unknown' && (
            <Notice tone="warn" action={<TextButton onClick={() => void load()}>{t('Try again')}</TextButton>}>
              {t('The cUSDC status could not be read, so cUSDC may not be listed. Nothing is lost.')}
            </Notice>
          )}
          <p className="text-[13px] leading-snug text-[#626554]">
            {t('A payment from someone is missing? Open Receive and add the Aztec address it came from.')}
          </p>
        </header>
        <div className="flex-1 min-h-0">
          <PrivateWalletPanel address={account.address} showSecurity={showSecurity} onClose={() => { window.location.assign('/'); }} />
        </div>
        <GiftWallet address={account.address} />
      </div>
    </main>
  );
}
