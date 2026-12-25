'use client';
/** Settings > Verified identity: the card, what it means, and removing it from this device. */
import React, { useCallback, useRef, useState } from 'react';
import Link from 'next/link';
import { useT } from '@/lib/i18n/client';
import { clearLocalIdentity } from '@/lib/personhood/identity-local';
import { IdentityCard } from './IdentityCard';
import { moneyOnly } from '@/components/edition/useMoneyInApp';
import { AztecCredentialCard as AztecCredentialCardWeb } from './AztecCredentialCard';
import { usePersonhoodIdentity } from './useIdentity';
import { chatWithoutDocument } from '@/lib/access/chat-without-document';

const AztecCredentialCard = moneyOnly(AztecCredentialCardWeb);

/** The full-size card needs this much room: under it "ZKPassport" and the dates break in two. */
const LARGE_CARD_MIN = 480;

/** Whether the place the card goes in is wide enough for the full size, by its own width (a phone, an iPad pane). */
function useRoomForLargeCard() {
  const [roomy, setRoomy] = useState(false);
  const observer = useRef<ResizeObserver | null>(null);
  const ref = useCallback((el: HTMLDivElement | null) => {
    observer.current?.disconnect();
    observer.current = null;
    if (!el) return;
    const measure = () => setRoomy(el.clientWidth >= LARGE_CARD_MIN);
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    observer.current = new ResizeObserver(measure);
    observer.current.observe(el);
  }, []);
  return { ref, roomy };
}

export function IdentitySummary({ wallet }: { wallet: string }) {
  const { loading, verified, since, identity, method } = usePersonhoodIdentity(wallet);
  if (loading || !verified) return null;
  // The card stops at 440 px; where the list is wider (tablet, a zoomed-out page) it sits in the middle.
  return <div className="flex justify-center"><IdentityCard compact identity={identity} wallet={wallet} verifiedSince={since} method={method} /></div>;
}

export function IdentitySettingsPanel({ wallet }: { wallet: string }) {
  const t = useT();
  const { loading, verified, since, identity, refresh, name, needsName, method, chipAt } = usePersonhoodIdentity(wallet);
  const [busy, setBusy] = useState(false);
  const { ref: cardRef, roomy } = useRoomForLargeCard();

  if (loading) return <div className="w-full py-3 text-[14px] text-[#626554]">{t('Checking your account…')}</div>;

  return (
    <div className="w-full space-y-5">
      {verified ? (
        <>
          <div ref={cardRef} className="flex justify-center"><IdentityCard large={roomy} identity={identity} wallet={wallet} verifiedSince={since} method={method} /></div>
          {method === 'chip' ? (
            <div className="lg-group rounded-[20px] p-5 space-y-3">
              <p className="text-[15px] font-semibold text-[#141900]">{t('Your face has not been checked')}</p>
              <p className="text-[14px] leading-relaxed text-[#626554]">{t('We checked your document, not that you are its holder. With the face check of ZKPassport you also get the gold tick.')}</p>
              <Link href="/connect?verify=1&face=1" className="inline-flex items-center justify-center min-h-[44px] px-5 rounded-full bg-[#141900] text-white text-[15px] font-semibold">{t('Verify with ZKPassport')}</Link>
            </div>
          ) : needsName ? (
            // Verified before the name was kept: one more scan adds the name shown with the gold tick.
            <div className="rounded-[20px] border border-[#eadfc4] bg-gradient-to-br from-[#fffdf7] to-[#f6ecd2] p-5 space-y-3">
              <p className="text-[15px] font-semibold text-[#141900]">{t('Show your verified name')}</p>
              <p className="text-[14px] leading-relaxed text-[#626554]">{t('Scan with ZKPassport once more and everyone will see your given name and surname initial with the gold tick. It takes a minute and cannot be changed afterwards.')}</p>
              <Link href="/connect?verify=1&name=1" className="inline-flex items-center justify-center min-h-[44px] px-5 rounded-full bg-[#141900] text-white text-[15px] font-semibold">{t('Scan with ZKPassport')}</Link>
            </div>
          ) : name ? (
            <p className="text-center text-[13.5px] text-[#626554]">{t('Everyone sees you as {name}, with the gold tick.', { name })}</p>
          ) : null}
          {method === 'chip' ? null : <AztecCredentialCard />}
        </>
      ) : (
        <div className="lg-group rounded-[20px] p-5 space-y-3">
          <p className="text-[15px] font-semibold text-[#141900]">{t('Not verified yet')}</p>
          <p className="text-[14px] leading-relaxed text-[#626554]">{chatWithoutDocument()
            ? t('Optional for chatting. One ZKPassport proof adds the gold tick to your name: one person, one verified account.')
            : t('Ledger Chat asks every account for one ZKPassport proof: one person, one account.')}</p>
          <Link href="/connect?verify=1" className="inline-flex items-center justify-center min-h-[44px] px-5 rounded-full bg-[#141900] text-white text-[15px] font-semibold">{t('Verify with ZKPassport')}</Link>
        </div>
      )}

      <div className="lg-group rounded-[20px] p-5 space-y-2.5 text-[14px] leading-relaxed text-[#292e17]">
        <p className="text-[13px] font-medium text-[#626554]">{t('What this means')}</p>
        {method === 'chip' ? null : <p>{t('ZKPassport checked the chip of your passport or ID card and matched your face with its photo, on your phone.')}</p>}
        {chipAt ? <p>{t('Ledger Chat checked the signature your country put in the chip of your document on {date}.', { date: new Date(chipAt).toLocaleDateString() })}</p> : null}
        <p>{t('Ledger Chat keeps two encrypted fingerprints to refuse a second account, and the name everyone sees with your gold tick: your given name and the initial of your surname. Never your document, your date of birth or your nationality. The details on this card are stored encrypted on this device only.')}</p>
        <p>{t('Your private wallet and its balances are not touched: the verification is only linked to your account address.')}</p>
      </div>

      {identity ? (
        <button
          type="button"
          disabled={busy}
          onClick={async () => { setBusy(true); await clearLocalIdentity(wallet); await refresh(); setBusy(false); }}
          className="w-full min-h-[48px] rounded-[16px] border border-black/[0.08] bg-white text-[15px] font-medium text-[#c0362c]"
        >
          {t('Remove the card from this device')}
        </button>
      ) : null}
    </div>
  );
}
