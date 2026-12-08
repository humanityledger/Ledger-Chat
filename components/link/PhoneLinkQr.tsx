'use client';
/**
 * Settings → Linked devices, on the computer that holds the account (29 Nov 2026): "Use Ledger Chat on
 * your phone". The computer shows a single-use code for two minutes: https://<site>/connect#link=<id>.<secret>.
 * The phone scans it with its camera (or the scanner on /connect), creates its own passkey with Face ID,
 * and this computer confirms with its passkey after checking the pairing code
 * (components/link/DeviceKeyApprover.tsx). The phone then opens the same account, address and balances,
 * on its own: it does not depend on this computer afterwards. Protocol: lib/g8/deviceKey.ts.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Laptop, Loader2, QrCode, RotateCcw, ShieldCheck, Smartphone } from 'lucide-react';
import { BrandedQr } from '@/components/chat/profile/BrandedQr';
import { DEVKEY_DONE_EVENT, DEVKEY_POLL_EVENT } from '@/components/link/DeviceKeyApprover';
import { useT } from '@/lib/i18n/client';
import s from './PhoneLink.module.css';

type State =
  | { k: 'idle' }
  | { k: 'loading' }
  | { k: 'open'; id: string; url: string; until: number }
  | { k: 'claimed'; id: string; url: string; label: string }
  | { k: 'done'; label: string }
  | { k: 'error'; message: string };

const AUTO_RENEW = 4;

/** Guilloché hairlines, the identity card's own pattern. */
const GUILLOCHE = (() => {
  const out: string[] = [];
  for (let ring = 0; ring < 10; ring++) {
    const R = 46 + ring * 9, amp = 3.2 + (ring % 3), k = 7 + (ring % 4) * 2;
    const pts: string[] = [];
    for (let i = 0; i <= 360; i += 3) {
      const a = (i * Math.PI) / 180, r = R + amp * Math.sin(k * a + ring);
      pts.push(`${(160 + r * Math.cos(a)).toFixed(1)} ${(160 + r * Math.sin(a)).toFixed(1)}`);
    }
    out.push(`M${pts.join('L')}Z`);
  }
  return out;
})();

/** onPhone (8 Dec 2026): shown on a phone that holds the account, to add another phone (LinkedDevicesPanel). */
export function PhoneLinkQr({ onPhone = false }: { onPhone?: boolean } = {}) {
  const t = useT();
  const [st, setSt] = useState<State>({ k: 'idle' });
  const [now, setNow] = useState(() => Date.now());
  const renews = useRef(0);
  const stRef = useRef(st);
  stRef.current = st;

  const open = useCallback(async (auto = false) => {
    if (!auto) renews.current = 0;
    setSt({ k: 'loading' });
    try {
      const r = await fetch('/api/auth/device-key/invite', { method: 'POST', credentials: 'include', cache: 'no-store' });
      const b = await r.json().catch(() => null);
      if (!r.ok || !b?.id || !b?.secret) {
        setSt({ k: 'error', message: b?.code === 'RATE_LIMITED' ? t('Too many codes in a short time. Try again in a few minutes.') : b?.code === 'LINKED_DEVICE' ? t('Add phones from the device that holds your account.') : t('The code could not be created. Check your connection and try again.') });
        return;
      }
      const url = `${window.location.origin}/connect#link=${b.id}.${b.secret}`;
      setSt({ k: 'open', id: b.id, url, until: Date.now() + Number(b.expiresIn || 120) * 1000 });
    } catch {
      setSt({ k: 'error', message: t('The code could not be created. Check your connection and try again.') });
    }
  }, [t]);

  // Every second while the code is on screen: its status, and a nudge to the approver so the
  // confirmation comes up the moment the phone asks.
  useEffect(() => {
    if (st.k !== 'open' && st.k !== 'claimed') return;
    const id = st.id;
    let stop = false;
    const tick = async () => {
      setNow(Date.now());
      const cur = stRef.current;
      if (cur.k === 'open' && Date.now() > cur.until) {
        if (renews.current < AUTO_RENEW) { renews.current++; void open(true); } else setSt({ k: 'idle' });
        return;
      }
      try {
        const r = await fetch(`/api/auth/device-key/invite?id=${encodeURIComponent(id)}`, { credentials: 'include', cache: 'no-store' });
        const b = await r.json().catch(() => null);
        if (stop) return;
        const c = stRef.current;
        if (b?.status === 'claimed' && c.k === 'open') setSt({ k: 'claimed', id: c.id, url: c.url, label: String(b.label || 'Phone') });
        if (b?.status === 'claimed' || c.k === 'claimed') window.dispatchEvent(new Event(DEVKEY_POLL_EVENT));
        if (b?.status === 'expired' && c.k === 'claimed') setSt({ k: 'idle' });
      } catch { /* next second */ }
    };
    const iv = setInterval(tick, 1000);
    void tick();
    return () => { stop = true; clearInterval(iv); };
  }, [st.k, (st as any).id, open]);

  // The approver reports the outcome.
  useEffect(() => {
    const onDone = (e: Event) => {
      const d = (e as CustomEvent<{ ok: boolean; label?: string }>).detail;
      if (stRef.current.k !== 'claimed') return;
      setSt(d?.ok ? { k: 'done', label: d.label || 'Phone' } : { k: 'idle' });
    };
    window.addEventListener(DEVKEY_DONE_EVENT, onDone);
    return () => window.removeEventListener(DEVKEY_DONE_EVENT, onDone);
  }, []);

  const left = st.k === 'open' ? Math.max(0, st.until - now) : 0;
  const frac = st.k === 'open' ? left / 120_000 : 0;
  const qr = useMemo(() => (st.k === 'open' || st.k === 'claimed' ? st.url : ''), [st]);

  return (
    <section className={s.card} aria-live="polite">
      <svg className={s.guilloche} viewBox="0 0 320 320" aria-hidden="true">{GUILLOCHE.map((d, i) => <path key={i} d={d} />)}</svg>
      <span className={s.foil} aria-hidden="true" />
      <div className={s.layer}>
        <div className={s.head}>
          <span className={s.headIcons} aria-hidden="true">
            <span className={`${s.dev} ${s.devDark}`}>{onPhone ? <Smartphone size={19} /> : <Laptop size={19} />}</span>
            <span className={s.wire} />
            <span className={s.dev}><Smartphone size={19} /></span>
          </span>
          <span className={s.headText}>
            <b>{onPhone ? t('Use Ledger Chat on another phone') : t('Use Ledger Chat on your phone')}</b>
            <span>{t('Same account, verified with ZKPassport, with its own Face ID.')}</span>
          </span>
        </div>

        {st.k === 'idle' || st.k === 'loading' || st.k === 'error' ? (
          <>
            <ol className={s.steps}>
              <li><span>1</span><span>{t('Show the code here.')}</span></li>
              <li><span>2</span><span>{t('Point your phone camera at it, or open ledgerchat.org/connect on the phone and tap "Create a passkey on this device".')}</span></li>
              <li><span>3</span><span>{t('Create a passkey with Face ID on the phone, then confirm here with your passkey.')}</span></li>
            </ol>
            {st.k === 'error' ? <p className="mt-3 rounded-2xl bg-[#fff4f2] px-4 py-3 text-[13px] text-[#8a2a17]">{st.message}</p> : null}
            <button type="button" className={s.btn} onClick={() => void open()} disabled={st.k === 'loading'}>
              {st.k === 'loading' ? <Loader2 size={17} className="animate-spin" aria-hidden="true" /> : <QrCode size={17} aria-hidden="true" />}
              {t('Show the code')}
            </button>
          </>
        ) : st.k === 'done' ? (
          <div className={s.stage} style={{ aspectRatio: 'auto', height: 220 }}>
            <div className={s.over}>
              <div className={s.overInner}>
                <span className={`${s.overIcon} ${s.overIconOk}`}><Check size={30} strokeWidth={2.4} /></span>
                <span className={s.overTitle}>{t('{device} is ready', { device: st.label })}</span>
                <span className={s.overText}>{t('It opens your account with its own passkey. You can close this.')}</span>
                <button type="button" className={s.ghostBtn} onClick={() => setSt({ k: 'idle' })}>{t('Add another phone')}</button>
              </div>
            </div>
          </div>
        ) : (
          <>
            <div className={s.stage}>
              <div className={s.qrFrame} data-dim={st.k === 'claimed' ? 'true' : undefined}>
                <BrandedQr value={qr} title={t('Code to open your account on your phone')} />
              </div>
              {st.k === 'open' ? (
                <>
                  <i className={s.bracket} data-c="tl" /><i className={s.bracket} data-c="tr" />
                  <i className={s.bracket} data-c="bl" /><i className={s.bracket} data-c="br" />
                  <i className={s.sweep} />
                </>
              ) : (
                <div className={s.over}>
                  <div className={s.overInner}>
                    <span className={s.overIcon}><Smartphone size={28} /></span>
                    <span className={s.overTitle}>{t('{device} scanned the code', { device: st.label })}</span>
                    <span className={s.overText}>{t('Check the pairing code and confirm on this screen.')}</span>
                  </div>
                </div>
              )}
            </div>
            {st.k === 'open' ? (
              <>
                <div className={s.timer} aria-hidden="true"><i style={{ transform: `scaleX(${frac.toFixed(3)})` }} /></div>
                <p className={s.timerText}>{t('New code in {n} s · single use', { n: Math.ceil(left / 1000) })}</p>
                <div className="mt-4 flex justify-center">
                  <button type="button" className={s.ghostBtn} onClick={() => void open()}><RotateCcw size={13} aria-hidden="true" />{t('New code')}</button>
                </div>
              </>
            ) : null}
          </>
        )}

        <p className={s.note}>
          <ShieldCheck size={15} className="mt-[1px] shrink-0" aria-hidden="true" />
          <span>{onPhone
            ? t('Only scan it with your own phone. Nothing leaves this phone until you check the pairing code and confirm with your passkey, and Ledger Chat never sees your key.')
            : t('Only scan it with your own phone. Nothing leaves this computer until you check the pairing code and confirm with your passkey, and Ledger Chat never sees your key.')}</span>
        </p>
      </div>
    </section>
  );
}
