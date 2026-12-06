'use client';
/**
 * Settings > Verified identity > Aztec credential (6 Dec 2026): Phase A of the Aztec human credential
 * (docs/AZTEC_HUMAN_CREDENTIAL.md). Prepares the person's leaf in the IdentityCredential tree from the
 * open private wallet, and says plainly where it stands: waiting for the next tree, in a tree not yet
 * published, or in the tree published on Aztec (security review R-1). It becomes usable once the
 * contract is live on Aztec Alpha (after its audit) and that tree is published.
 */
import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useT } from '@/lib/i18n/client';

type Terms = { leafIndex: number; expiry: number } | null;
type Tree = 'pending' | 'built' | 'published' | null;

/** Mirrors RENEW_WINDOW_S in lib/personhood/credential.ts. */
const RENEW_WINDOW_S = 14 * 24 * 60 * 60;

export function AztecCredentialCard() {
  const t = useT();
  const [terms, setTerms] = useState<Terms | undefined>(undefined);
  const [tree, setTree] = useState<Tree>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let off = false;
    fetch('/api/personhood/credential', { credentials: 'include', cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then(async (b) => {
        if (off) return;
        setTerms(b?.terms ?? null);
        if (!b?.terms) return;
        const p = await fetch('/api/personhood/credential/path', { credentials: 'include', cache: 'no-store' }).catch(() => null);
        const body = p ? await p.json().catch(() => null) : null;
        if (off) return;
        if (p?.ok) setTree(body?.published ? 'published' : 'built');
        else if (p?.status === 409) setTree('pending');
      })
      .catch(() => { if (!off) setTerms(null); });
    return () => { off = true; };
  }, []);

  const prepare = async () => {
    setBusy(true);
    setError(null);
    const { prepareAztecCredential } = await import('@/lib/aztec/credential-client');
    const r = await prepareAztecCredential();
    setBusy(false);
    if (r.ok) {
      setTerms({ leafIndex: r.credential.leafIndex, expiry: r.credential.expiry });
      setTree(!r.credential.inTree ? 'pending' : r.credential.published ? 'published' : 'built');
      return;
    }
    setError(r.code);
  };

  if (terms === undefined) return null;
  const until = terms ? new Intl.DateTimeFormat(undefined, { day: '2-digit', month: 'short', year: 'numeric' }).format(new Date(terms.expiry * 1000)) : '';
  const renewable = !!terms && terms.expiry - Math.floor(Date.now() / 1000) <= RENEW_WINDOW_S;
  const button = (label: string) => (
    <button type="button" onClick={prepare} disabled={busy} className="lg-ink lg-lens lg-lens-wide inline-flex items-center justify-center min-h-[44px] px-5 rounded-full bg-[#0b0d12] text-white text-[15px] font-semibold disabled:opacity-60">
      {busy ? t('Preparing…') : label}
    </button>
  );

  return (
    <div className="lg-group rounded-[20px] p-5 space-y-3">
      <p className="text-[15px] font-semibold text-[#0b0d12]">{t('Aztec credential')}</p>
      <p className="text-[14px] leading-relaxed text-[#5a606c]">{t('Prove on Aztec that you are one verified person, without saying who. The secret stays in your private wallet; Ledger Chat only receives a commitment.')}</p>
      {terms ? (
        <>
          <p className="text-[14px] font-medium text-[#0b0d12]">{t('Prepared: position {index}, valid until {date}.', { index: terms.leafIndex + 1, date: until })}</p>
          {tree === 'pending' ? <p className="text-[13.5px] text-[#5a606c]">{t('Waiting for the next credential tree.')}</p> : null}
          {tree === 'built' ? <p className="text-[13.5px] text-[#5a606c]">{t('In the next credential tree, not published on Aztec yet.')}</p> : null}
          {tree === 'published' ? <p className="text-[13.5px] text-[#5a606c]">{t('In the credential tree published on Aztec.')}</p> : null}
          <p className="text-[13px] leading-relaxed text-[#727a88]">{t('It can be used once the IdentityCredential contract is live on Aztec Alpha, after its audit, and the root that includes you is published.')}</p>
          {renewable ? button(t('Renew my Aztec credential')) : null}
        </>
      ) : (
        button(t('Prepare my Aztec credential'))
      )}
      {error === 'WALLET_CLOSED' ? <p className="text-[13.5px] text-[#b42318]">{t('Open your private wallet first, then try again.')}</p> : null}
      {error === 'NOT_SCREENED' ? (
        <p className="text-[13.5px] text-[#b42318]">{t('Scan with ZKPassport once more to prepare it.')} <Link href="/connect?verify=1" className="underline">{t('Scan with ZKPassport')}</Link></p>
      ) : null}
      {error === 'COMMITMENT_TAKEN' ? (
        <p className="text-[13.5px] text-[#b42318]">
          {t('Your credential belongs to another private wallet key. Scan with ZKPassport, then come back within 15 minutes to move it here.')}{' '}
          <Link href="/connect?verify=1" className="underline">{t('Scan with ZKPassport')}</Link>
        </p>
      ) : null}
      {error === 'COMMITMENT_LOCKED' ? (
        <p className="text-[13.5px] text-[#b42318]">{t('Your credential is already published for another private wallet key, and it cannot move: one person could then act twice in the same app. Open the private wallet you used before.')}</p>
      ) : null}
      {error === 'REVOKED' ? <p className="text-[13.5px] text-[#b42318]">{t('This credential was revoked. Write to support if you think it is a mistake.')}</p> : null}
      {error === 'PATH_MISMATCH' ? <p className="text-[13.5px] text-[#b42318]">{t('The path from the server did not match your credential. Nothing was used.')}</p> : null}
      {error === 'FAILED' || error === 'NOT_VERIFIED' ? <p className="text-[13.5px] text-[#b42318]">{t('Could not prepare it. Try again later.')}</p> : null}
    </div>
  );
}
