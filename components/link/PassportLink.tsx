'use client';
/**
 * Settings, Linked devices: link your passport to this device, so that your contacts recognize you on the next one without
 * trusting anybody, us included (lib/same-person/passport.ts). ZKPassport shows what is asked: a live face against the
 * document's photo, and this device. No name, number, date or country.
 */
import React, { useEffect, useState } from 'react';
import QRCode from 'react-qr-code';
import { useT } from '@/lib/i18n/client';
import { LdStatus } from '@/components/ledger-ds';
import { PASSPORT_PURPOSE, passportError } from '@/components/chat/same-person/SamePersonSheets';
import type { Phase } from '@/lib/same-person/passport';

type View = { at: 'idle' } | { at: 'busy'; phase: Phase; url: string | null } | { at: 'done' } | { at: 'error'; text: string };

export function PassportLink({ linked, first = false }: { linked: boolean; first?: boolean }) {
  const t = useT();
  const [view, setView] = useState<View>({ at: 'idle' });
  const [phone, setPhone] = useState(false);
  useEffect(() => { try { setPhone(window.matchMedia('(pointer: coarse)').matches); } catch { /* keep */ } }, []);

  const start = async () => {
    setView({ at: 'busy', phase: 'starting', url: null });
    try {
      const { requestProof } = await import('@/lib/same-person/passport');
      const { currentIds, linkPassport } = await import('@/lib/same-person/service');
      const ids = currentIds();
      if (!ids?.inbox || !ids.id) throw new Error('NO_CHAT');
      const blob = await requestProof({
        ...ids, name: 'Ledger Chat', purpose: PASSPORT_PURPOSE, phone,
        onUrl: (url) => setView((v) => (v.at === 'busy' ? { ...v, url } : v)),
        onPhase: (phase) => setView((v) => (v.at === 'busy' ? { ...v, phase } : v)),
      });
      setView({ at: 'busy', phase: 'saving', url: null });
      await linkPassport(blob);
      setView({ at: 'done' });
    } catch (e) {
      setView({ at: 'error', text: passportError(t, (e as Error)?.message) });
    }
  };

  const phaseText: Record<Phase, string> = {
    starting: t('Preparing the request'),
    waiting: phone ? t('Open ZKPassport, then come back here.') : t('Scan this code with the ZKPassport app on your phone.'),
    received: t('ZKPassport has the request.'),
    generating: t('Your phone is making the proof.'),
    saving: t('Sending it to your contacts.'),
  };

  return (
    <div style={first ? undefined : { marginTop: 14, paddingTop: 14, borderTop: '1px solid var(--ld-line, #e8e8e6)' }} data-testid="same-person-passport">
      <p className="ld-title" style={{ fontSize: 15, margin: '0 0 6px' }}>{t('Your passport')}</p>
      {linked || view.at === 'done' ? (
        <>
          <LdStatus kind="ok">{t('Linked to this device')}</LdStatus>
          <p className="ld-meta" style={{ margin: '6px 0 0' }}>{t('If you lose this device, prove it again on the next one: your contacts will see that it is the same passport.')}</p>
        </>
      ) : (
        <>
          <p className="ld-meta" style={{ margin: '0 0 6px' }}>{t('Link it to this device, and if you lose it your contacts will recognize you on the next one, at once.')}</p>
          <p className="ld-meta" style={{ margin: '0 0 12px' }}>{t('Their phones check it themselves. Nobody, us included, sees your name or your document: only that it is the same one.')}</p>
          {view.at === 'busy' ? (
            <div aria-live="polite">
              {view.url && !phone ? <div style={{ maxWidth: 220, background: '#fff9f2', padding: 12, borderRadius: 14, border: '1px solid var(--ld-line, #e8e8e6)', margin: '0 0 10px' }} role="img" aria-label={t('The code of the request')}><QRCode value={view.url} level="M" size={512} fgColor="#141900" bgColor="#fff9f2" style={{ display: 'block', width: '100%', height: 'auto' }} viewBox="0 0 512 512" /></div> : null}
              {view.url && phone ? <a className="ld-btn ld-btn--primary" href={view.url} style={{ marginBottom: 10 }} data-testid="same-person-passport-open">{t('Open ZKPassport')}</a> : null}
              <p className="ld-meta" style={{ margin: 0 }}>{phaseText[view.phase]}</p>
            </div>
          ) : (
            <>
              {view.at === 'error' ? <p className="ld-meta" role="alert" style={{ margin: '0 0 10px', color: 'var(--ld-danger)' }}>{view.text}</p> : null}
              <button type="button" className="ld-btn ld-btn--secondary" onClick={() => void start()} data-testid="same-person-passport-start">{t('Link my passport to this device')}</button>
            </>
          )}
        </>
      )}
    </div>
  );
}
