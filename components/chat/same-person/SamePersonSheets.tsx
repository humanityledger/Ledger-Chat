'use client';
/**
 * The two questions of "is it still the same person?" (docs/design/SAME_PERSON.md): to you, about a device that joined your
 * account; and about someone else, before you pay them or when you say you have checked it is them.
 */
import React, { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { useLocale, useT } from '@/lib/i18n/client';
import { LdSheet, LdToggleRow } from '@/components/ledger-ds';
import type { SamePerson } from '@/hooks/useSamePerson';
import type { Status } from '@/lib/same-person/core';

export function useMoment(): (ms: number) => string {
  const locale = useLocale();
  return (ms) => { try { return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(ms); } catch { return new Date(ms).toLocaleString(); } };
}
const column = { display: 'flex', flexDirection: 'column', gap: 8 } as const;

/** Names of people, joined as the language does. */
export function useNames(): (names: readonly string[]) => string {
  const locale = useLocale();
  return (names) => { try { return new Intl.ListFormat(locale, { type: 'conjunction' }).format(names); } catch { return names.join(', '); } };
}

export function MyNewDeviceSheet({ at, busy, onYes, onNo, onClose }: { at: number; busy: boolean; onYes: () => void; onNo: () => void; onClose: () => void }) {
  const t = useT(), moment = useMoment();
  const [sure, setSure] = useState(false);
  return (
    <LdSheet open title={sure ? t('It is not mine') : t('Is this new device yours?')} onClose={onClose}>
      <div data-testid="same-person-mine">
        {sure ? <p className="ld-meta" style={{ margin: '0 0 16px' }}>{t('We remove it from your chats and tell your contacts not to trust it. If you do not know who it is, check who can use your passkey or your wallet.')}</p> : <>
          <p className="ld-meta" style={{ margin: '0 0 8px' }}>{t('We noticed it on {date}. It can read what you are sent from now on.', { date: moment(at) })}</p>
          <p className="ld-meta" style={{ margin: '0 0 16px' }}>{t('If it is yours, say so from here: your contacts will see that you are still the same person.')}</p>
        </>}
        <div style={column}>
          {sure ? <>
            <button type="button" className="ld-btn ld-btn--primary ld-btn--danger" onClick={onNo} disabled={busy} data-testid="same-person-remove">{t('Remove it')}</button>
            <button type="button" className="ld-btn ld-btn--secondary" onClick={() => setSure(false)} disabled={busy}>{t('Back')}</button>
          </> : <>
            <button type="button" className="ld-btn ld-btn--primary" onClick={onYes} disabled={busy} data-testid="same-person-yes">{t('Yes, it is mine')}</button>
            <button type="button" className="ld-btn ld-btn--secondary" onClick={() => setSure(true)} disabled={busy} data-testid="same-person-no">{t('It is not mine')}</button>
          </>}
        </div>
      </div>
    </LdSheet>
  );
}

/** Back in the chat from the ZKPassport app (?samepassport=1): the same request, picked up again, and the proof sent. */
function PassportResume({ ready }: { ready: boolean }) {
  const t = useT();
  useEffect(() => {
    if (!ready) return;
    let url: URL;
    try { url = new URL(window.location.href); } catch { return; }
    if (url.searchParams.get('samepassport') !== '1') return;
    url.searchParams.delete('samepassport');
    window.history.replaceState(null, '', url.pathname + url.search + url.hash);
    void (async () => {
      const { pendingRequest, requestProof, forgetRequest } = await import('@/lib/same-person/passport');
      const { currentIds, linkPassport } = await import('@/lib/same-person/service');
      const req = pendingRequest(), ids = currentIds();
      if (!req || !ids || req.inbox !== ids.inbox || req.id !== ids.id) { forgetRequest(); return; }
      const wait = toast.loading(t('Receiving your passport proof'));
      try {
        const blob = await requestProof({ ...ids, name: 'Ledger Chat', purpose: PASSPORT_PURPOSE, phone: true, resume: req.kp, onUrl: () => {}, onPhase: () => {} });
        await linkPassport(blob);
        toast.success(t('Done. Your contacts can now recognize you with your passport.'), { id: wait });
      } catch (e) {
        toast.error(passportError(t, (e as Error)?.message), { id: wait });
      }
    })();
  }, [ready, t]);
  return null;
}

/** What the ZKPassport app shows the person: short, it travels inside the QR. */
export const PASSPORT_PURPOSE = 'Show your contacts it is still you.';
export function passportError(t: ReturnType<typeof useT>, code: string | undefined): string {
  if (code === 'REJECTED') return t('You declined in ZKPassport. Nothing was sent.');
  if (code === 'BRIDGE') return t('The connection with ZKPassport was lost. Try again.');
  if (code === 'STORAGE' || code === 'TOO_LARGE') return t('The proof could not be stored. Try again later.');
  if (code === 'NO_CHAT') return t('Open your chats first, then try again.');
  return t('ZKPassport is not available right now. Try again later.');
}

export function CheckPersonSheet({ name, status, paying, onConfirm, onCompare, onClose }: { name: string; status: Status; paying: boolean; onConfirm: (share: boolean) => void; onCompare: () => void; onClose: () => void }) {
  const t = useT(), moment = useMoment(), names = useNames();
  const [share, setShare] = useState(true);
  return (
    <LdSheet open title={paying ? t('Before you pay: is it {name}?', { name }) : t('Is it still {name}?', { name })} onClose={onClose}>
      <div data-testid="same-person-check">
        <p className="ld-meta" style={{ margin: '0 0 8px' }}>{status.state === 'denied'
          ? t('Another device of {name} says that the new one is not theirs. Someone may be using their account.', { name })
          : status.otherDoc ? t('{name} writes from a new device and proved a passport, but not one they had shown before. It may be a renewed passport, or someone else.', { name })
          : status.state === 'waiting' ? t('{people} have confirmed it. We wait until {date} in case {name} objects from another device.', { people: names(status.by ?? []), name, date: moment(status.until ?? 0) })
          : t('{name} writes from a new device and nobody has confirmed it is them. It may be a new phone, or someone using their account.', { name })}</p>
        <p className="ld-meta" style={{ margin: '0 0 12px' }}>{t('Talk to them in person or on a video call, and ask something only they know. Do not check it by writing here.')}</p>
        <LdToggleRow title={t('Tell our contacts in common')} subtitle={t('People who know you both can see that you checked it.')} checked={share} onChange={setShare} />
        <div style={{ ...column, marginTop: 12 }}>
          <button type="button" className="ld-btn ld-btn--primary" onClick={() => onConfirm(share)} data-testid="same-person-confirm">{t('I have checked: it is them')}</button>
          <button type="button" className="ld-btn ld-btn--secondary" onClick={onCompare}>{t('Compare numbers')}</button>
          <button type="button" className="ld-btn ld-btn--text" onClick={onClose}>{t('Not now')}</button>
        </div>
      </div>
    </LdSheet>
  );
}

/** Everything of this that floats over the chat. `unlock`: asks for Face ID where the account has a passkey. */
export function SamePersonLayer({ person, nameOf, asking, onAsked, onCompare, unlock }: {
  person: SamePerson;
  nameOf: (address: string) => string;
  /** The person you pressed "check" about, in the chat. */
  asking: string | null;
  onAsked: () => void;
  onCompare: () => void;
  unlock: (text: string) => Promise<unknown>;
}) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const ask = person.mine.asks[0];
  const who = person.held ?? asking;
  const close = () => { person.release(); onAsked(); };

  const answer = async (yes: boolean) => {
    if (!ask) return;
    setBusy(true);
    try {
      if (yes) await unlock(t('Confirm that the new device is mine'));
      await person.answer(ask.id, yes);
      toast.success(yes ? t('Done. Your contacts will see that it is still you.') : t('Removed. Your contacts are told not to trust it.'));
    } catch (e) {
      const cancelled = (e as Error)?.name === 'NotAllowedError' || /not allowed|cancel|abort|reject/i.test(String((e as Error)?.message));
      toast.error(yes ? (cancelled ? t('Not confirmed.') : t('It could not be confirmed. Try again.')) : t('Your contacts are told not to trust it, but it is still in your account. Remove it again and sign.'));
    } finally { setBusy(false); }
  };

  const resume = <PassportResume ready={person.ready} />;
  if (who && person.status && person.status.state !== 'same') {
    return <>{resume}<CheckPersonSheet name={nameOf(who)} status={person.status} paying={!!person.held} onClose={close} onCompare={() => { close(); onCompare(); }}
      onConfirm={(share) => { void person.confirm(who, share).then(() => { onAsked(); toast.success(t('Noted: {name} is the same person.', { name: nameOf(who) })); }); }} /></>;
  }
  return <>{resume}{ask ? <MyNewDeviceSheet key={ask.id} at={ask.at} busy={busy} onYes={() => void answer(true)} onNo={() => void answer(false)} onClose={() => person.later(ask.id)} /> : null}</>;
}
