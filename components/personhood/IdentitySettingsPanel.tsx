'use client';
/** Settings > Verified identity: the card, what it means, and removing it from this device. */
import React, { useState } from 'react';
import Link from 'next/link';
import { useT } from '@/lib/i18n/client';
import { clearLocalIdentity } from '@/lib/personhood/identity-local';
import { IdentityCard } from './IdentityCard';
import { AztecCredentialCard } from './AztecCredentialCard';
import { usePersonhoodIdentity } from './useIdentity';

export function IdentitySummary({ wallet }: { wallet: string }) {
  const { loading, verified, since, identity } = usePersonhoodIdentity(wallet);
  if (loading || !verified) return null;
  return <IdentityCard compact identity={identity} wallet={wallet} verifiedSince={since} />;
}

export function IdentitySettingsPanel({ wallet }: { wallet: string }) {
  const t = useT();
  const { loading, verified, since, identity, refresh, name, needsName } = usePersonhoodIdentity(wallet);
  const [busy, setBusy] = useState(false);

  if (loading) return <div className="max-w-2xl mx-auto w-full px-4 py-8 text-[14px] text-[#5a606c]">{t('Checking your account…')}</div>;

  return (
    <div className="max-w-2xl mx-auto w-full px-4 py-5 pb-16 space-y-5">
      {verified ? (
        <>
          <div className="flex justify-center"><IdentityCard large identity={identity} wallet={wallet} verifiedSince={since} /></div>
          {needsName ? (
            // Verified before the name was kept: one more scan adds the name shown with the gold tick.
            <div className="rounded-[20px] border border-[#eadfc4] bg-gradient-to-br from-[#fffdf7] to-[#f6ecd2] p-5 space-y-3">
              <p className="text-[15px] font-semibold text-[#0b0d12]">{t('Show your verified name')}</p>
              <p className="text-[14px] leading-relaxed text-[#5a606c]">{t('Scan with ZKPassport once more and everyone will see your given name and surname initial with the gold tick. It takes a minute and cannot be changed afterwards.')}</p>
              <Link href="/connect?verify=1&name=1" className="inline-flex items-center justify-center min-h-[44px] px-5 rounded-full bg-[#0b0d12] text-white text-[15px] font-semibold">{t('Scan with ZKPassport')}</Link>
            </div>
          ) : name ? (
            <p className="text-center text-[13.5px] text-[#5a606c]">{t('Everyone sees you as {name}, with the gold tick.', { name })}</p>
          ) : null}
          <AztecCredentialCard />
        </>
      ) : (
        <div className="lg-group rounded-[20px] p-5 space-y-3">
          <p className="text-[15px] font-semibold text-[#0b0d12]">{t('Not verified yet')}</p>
          <p className="text-[14px] leading-relaxed text-[#5a606c]">{t('Ledger Chat asks every account for one ZKPassport proof: one person, one account.')}</p>
          <Link href="/connect?verify=1" className="inline-flex items-center justify-center min-h-[44px] px-5 rounded-full bg-[#0b0d12] text-white text-[15px] font-semibold">{t('Verify with ZKPassport')}</Link>
        </div>
      )}

      <div className="lg-group rounded-[20px] p-5 space-y-2.5 text-[14px] leading-relaxed text-[#3a3f4b]">
        <p className="text-[13px] font-medium text-[#727a88]">{t('What this means')}</p>
        <p>{t('ZKPassport checked the chip of your passport or ID card and matched your face with its photo, on your phone.')}</p>
        <p>{t('Ledger Chat keeps two encrypted fingerprints to refuse a second account, and the name everyone sees with your gold tick: your given name and the initial of your surname. Never your document, your date of birth or your nationality. The details on this card are stored encrypted on this device only.')}</p>
        <p>{t('Your private wallet and its balances are not touched: the verification is only linked to your account address.')}</p>
      </div>

      {identity ? (
        <button
          type="button"
          disabled={busy}
          onClick={async () => { setBusy(true); await clearLocalIdentity(wallet); await refresh(); setBusy(false); }}
          className="w-full min-h-[48px] rounded-[16px] border border-black/[0.08] bg-white text-[15px] font-medium text-[#b42318]"
        >
          {t('Remove the card from this device')}
        </button>
      ) : null}
    </div>
  );
}
