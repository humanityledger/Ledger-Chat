'use client';
/**
 * Settings > Verified identity > Aztec credential (6 Dec 2026): Phase A of the Aztec human credential
 * (docs/AZTEC_HUMAN_CREDENTIAL.md). Prepares the person's leaf in the IdentityCredential tree from the
 * open private wallet, and says plainly when it becomes usable: once the contract is live on Aztec Alpha
 * (after its audit) and the root that includes the person is published.
 */
import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useT } from '@/lib/i18n/client';

type Terms = { leafIndex: number; expiry: number } | null;

export function AztecCredentialCard() {
  const t = useT();
  const [terms, setTerms] = useState<Terms | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let off = false;
    fetch('/api/personhood/credential', { credentials: 'include', cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((b) => { if (!off) setTerms(b?.terms ?? null); })
      .catch(() => { if (!off) setTerms(null); });
    return () => { off = true; };
  }, []);

  const prepare = async () => {
    setBusy(true);
    setError(null);
    const { prepareAztecCredential } = await import('@/lib/aztec/credential-client');
    const r = await prepareAztecCredential();
    setBusy(false);
    if (r.ok) { setTerms({ leafIndex: r.credential.leafIndex, expiry: r.credential.expiry }); return; }
    setError(r.code);
  };

  if (terms === undefined) return null;
  const until = terms ? new Intl.DateTimeFormat(undefined, { day: '2-digit', month: 'short', year: 'numeric' }).format(new Date(terms.expiry * 1000)) : '';

  return (
    <div className="lg-group rounded-[20px] p-5 space-y-3">
      <p className="text-[15px] font-semibold text-[#0b0d12]">{t('Aztec credential')}</p>
      <p className="text-[14px] leading-relaxed text-[#5a606c]">{t('Prove on Aztec that you are one verified person, without saying who. The secret stays in your private wallet; Ledger Chat only receives a commitment.')}</p>
      {terms ? (
        <>
          <p className="text-[14px] font-medium text-[#0b0d12]">{t('Prepared: position {index}, valid until {date}.', { index: terms.leafIndex + 1, date: until })}</p>
          <p className="text-[13px] leading-relaxed text-[#727a88]">{t('It can be used once the IdentityCredential contract is live on Aztec Alpha, after its audit, and the root that includes you is published.')}</p>
        </>
      ) : (
        <button type="button" onClick={prepare} disabled={busy} className="lg-ink lg-lens lg-lens-wide inline-flex items-center justify-center min-h-[44px] px-5 rounded-full bg-[#0b0d12] text-white text-[15px] font-semibold disabled:opacity-60">
          {busy ? t('Preparing…') : t('Prepare my Aztec credential')}
        </button>
      )}
      {error === 'WALLET_CLOSED' ? <p className="text-[13.5px] text-[#b42318]">{t('Open your private wallet first, then try again.')}</p> : null}
      {error === 'NOT_SCREENED' ? (
        <p className="text-[13.5px] text-[#b42318]">{t('Scan with ZKPassport once more to prepare it.')} <Link href="/connect?verify=1" className="underline">{t('Scan with ZKPassport')}</Link></p>
      ) : null}
      {error === 'PATH_MISMATCH' ? <p className="text-[13.5px] text-[#b42318]">{t('The path from the server did not match your credential. Nothing was used.')}</p> : null}
      {error === 'FAILED' || error === 'NOT_VERIFIED' ? <p className="text-[13.5px] text-[#b42318]">{t('Could not prepare it. Try again later.')}</p> : null}
    </div>
  );
}
