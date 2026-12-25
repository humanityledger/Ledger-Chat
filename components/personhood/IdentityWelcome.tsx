'use client';
/**
 * First entry into Ledger Chat after ZKPassport: a welcome with the person's verified identity card.
 * Shown once per account on this device (lib/personhood/identity-local.ts wasWelcomed/markWelcomed),
 * only when the server says the account is verified. The card stays in Settings > Verified identity.
 */
import React, { useEffect, useState } from 'react';
import { Lock, Settings, Users } from 'lucide-react';
import { useT } from '@/lib/i18n/client';
import { BodyPortal } from '@/components/chat/ui/BodyPortal';
import { identityMethod, loadLocalIdentity, markWelcomed, wasWelcomed, type IdentityMethod, type LocalIdentity } from '@/lib/personhood/identity-local';
import { IdentityCard } from './IdentityCard';
import s from './IdentityWelcome.module.css';

export function IdentityWelcome({ wallet }: { wallet: string | null | undefined }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [identity, setIdentity] = useState<LocalIdentity | null>(null);
  const [since, setSince] = useState<string | null>(null);
  const [method, setMethod] = useState<IdentityMethod>('zkpassport');

  useEffect(() => {
    const w = String(wallet || '').toLowerCase();
    if (!/^0x[0-9a-f]{40}$/.test(w) || wasWelcomed(w)) return;
    let off = false;
    (async () => {
      const res = await fetch('/api/personhood/status', { credentials: 'include', cache: 'no-store' }).catch(() => null);
      const st = (await res?.json().catch(() => null)) as { verified?: boolean; since?: string | null; method?: string | null } | null;
      if (off || !st?.verified) return;
      setSince(st.since ?? null);
      setMethod(identityMethod(st.method));
      setIdentity(await loadLocalIdentity(w));
      if (!off) setOpen(true);
    })();
    return () => { off = true; };
  }, [wallet]);

  if (!open || !wallet) return null;
  const close = () => { markWelcomed(wallet); setOpen(false); };
  const first = identity?.firstname ? identity.firstname.toLowerCase().replace(/(^|[\s'-])(\p{L})/gu, (_m, a: string, b: string) => a + b.toUpperCase()).split(' ')[0] : '';

  return (
    <BodyPortal>
      <div className={s.scrim} role="presentation" onClick={close} />
      <div className={s.sheet} role="dialog" aria-modal="true" aria-labelledby="hl-welcome-title">
        <p className={s.eyebrow}>{t('Welcome to Ledger Chat')}</p>
        <h2 id="hl-welcome-title" className={s.title}>{first ? t('Hello, {name}', { name: first }) : t('You are in')}</h2>
        <p className={s.lead}>{method === 'chip' ? t('Your document is verified, and it opens this account only. This is your card in Ledger Chat.') : t('ZKPassport confirmed that you are a real person with a single account. This is your verified identity in Ledger Chat.')}</p>
        <div className={s.cardWrap}><IdentityCard entrance identity={identity} wallet={wallet} verifiedSince={since} method={method} /></div>
        <ul className={s.points}>
          <li><Lock size={16} strokeWidth={1.9} aria-hidden="true" /><span>{t('Your messages are end-to-end encrypted. Ledger Chat cannot read them.')}</span></li>
          <li><Users size={16} strokeWidth={1.9} aria-hidden="true" /><span>{t('Each person can hold one Ledger Chat account.')}</span></li>
          <li><Settings size={16} strokeWidth={1.9} aria-hidden="true" /><span>{t('Your card stays in Settings, under Verified identity.')}</span></li>
        </ul>
        <button type="button" className={s.primary} onClick={close} autoFocus>{t('Start using Ledger Chat')}</button>
      </div>
    </BodyPortal>
  );
}
