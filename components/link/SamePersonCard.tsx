'use client';
/** Settings, Linked devices, on a device that is new: who has told your contacts that it is still you (docs/design/SAME_PERSON.md). */
import React, { useEffect, useState } from 'react';
import { useT } from '@/lib/i18n/client';
import { LdStatus } from '@/components/ledger-ds';
import { SAME_PERSON_EVENT, myDevicesNow, samePersonOn, type MyDevices } from '@/lib/same-person/service';

export function SamePersonCard({ address }: { address?: string | null }) {
  const t = useT();
  const [self, setSelf] = useState<MyDevices['self']>(null);
  useEffect(() => {
    const read = () => setSelf(samePersonOn() && address ? myDevicesNow(address)?.self ?? null : null);
    read();
    // The event says something changed; the chat works it out a moment later.
    const soon = () => { setTimeout(read, 1500); };
    window.addEventListener(SAME_PERSON_EVENT, soon);
    return () => window.removeEventListener(SAME_PERSON_EVENT, soon);
  }, [address]);
  if (!self) return null;
  return (
    <div className="ld-card" style={{ padding: 16, margin: '0 0 16px' }} data-testid="same-person-self">
      <p className="ld-title" style={{ fontSize: 16, margin: '0 0 6px' }}>{t('Do your contacts know it is still you?')}</p>
      <LdStatus kind={self.by ? 'ok' : 'warn'}>{self.by ? t('Confirmed') : t('Not confirmed')}</LdStatus>
      <p className="ld-meta" style={{ margin: '6px 0 0' }}>{
        self.by === 'device' ? t('Your other device said that this one is yours.')
        : self.by === 'document' ? t('You passed the same document as before.')
        : self.by === 'contacts' ? t('People who know you have confirmed it.')
        : t('Your contacts see a warning and cannot pay you until they check it. Open Ledger Chat on your other device and say that this one is yours.')
      }</p>
      {self.by ? null : <p className="ld-meta" style={{ margin: '6px 0 0' }}>{t('No longer have it? Talk to two people who know you and ask them to press “Check it is them” in your chat. So far: {n}.', { n: self.contacts })}</p>}
    </div>
  );
}
