'use client';
/**
 * Device checks around the chat (designs 294, 299, 300), with lib/system/deviceChecks:
 *  - a browser without the features the chat needs gets a page that says which ones (294); the chat
 *    is not mounted, since it could not work;
 *  - a clock more than 2 minutes off gets a sheet with how far and how to fix it (300);
 *  - a nearly full device gets a sheet once a day with the room left (299).
 * Nothing is sent anywhere but one request to our own /api/ping, for its Date header.
 */
import React, { useCallback, useEffect, useState } from 'react';
import { Clock, Database, EyeOff, MonitorX } from 'lucide-react';
import { LdNote } from '@/components/ledger-ds';
import { LdSystemPage } from '@/components/ledger-ds/SystemPage';
import { Sheet, PrimaryButton } from '@/components/chat/ui/kit';
import {
  FEATURE_LABEL, PRIVATE_SEEN_KEY, clockIsWrong, indexedDbOpens, privateStorageNoticeDue, clockSkewMs, formatBytes, missingFeatures, skewMinutes, storageLow, type FeatureId,
} from '@/lib/system/deviceChecks';
import { useT } from '@/lib/i18n/client';

const STORAGE_SNOOZE_KEY = 'hl_storage_notice_at';
const DAY = 86_400_000;

async function measureSkew(): Promise<number | null> {
  try {
    const sent = Date.now();
    // /api/ping: no database, no session; only its Date header is read.
    const r = await fetch('/api/ping?n=clock', { cache: 'no-store' });
    const received = Date.now();
    return clockSkewMs(r.headers.get('date'), sent, received);
  } catch {
    return null;
  }
}

/** `active`: the chat is on screen. The sheets portal into <body>, so they wait until it is. */
export function DeviceChecks({ children, active = true }: { children: React.ReactNode; active?: boolean }) {
  const t = useT();
  const [missing, setMissing] = useState<FeatureId[] | null>(null);
  const [skew, setSkew] = useState<number | null>(null);
  const [rechecking, setRechecking] = useState(false);
  const [lowFree, setLowFree] = useState<number | null>(null);
  const [privateTab, setPrivateTab] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const found = missingFeatures(window);
    setMissing(found);
    // V05: present is not enough; it has to open. Only a refusal adds it to the list.
    if (!found.includes('indexeddb')) {
      void indexedDbOpens(window).then((r) => { if (r === 'no') setMissing((m) => (m && !m.includes('indexeddb') ? [...m, 'indexeddb'] : m)); });
    }
    // Automated browsers (CI) get no clock or storage sheet: their quota and clock are the test
    // machine's, and a sheet over the page would break the flows they test.
    if ((navigator as any).webdriver) return;
    setPrivateTab(privateStorageNoticeDue(document, window.sessionStorage));
    let live = true;
    void measureSkew().then(s => { if (live) setSkew(s); });
    try {
      const last = Number(localStorage.getItem(STORAGE_SNOOZE_KEY) || 0);
      if (Date.now() - last > DAY && navigator.storage?.estimate) {
        void navigator.storage.estimate().then(e => {
          const { low, free } = storageLow(e);
          if (live && low && free !== null) setLowFree(free);
        }).catch(() => {});
      }
    } catch {}
    return () => { live = false; };
  }, []);

  const recheckClock = useCallback(async () => {
    setRechecking(true);
    setSkew(await measureSkew());
    setRechecking(false);
  }, []);

  const snoozeStorage = () => {
    try { localStorage.setItem(STORAGE_SNOOZE_KEY, String(Date.now())); } catch {}
    setLowFree(null);
  };

  if (missing && missing.length > 0) {
    return (
      <LdSystemPage
        inChat
        testId="unsupported-browser"
        icon={<MonitorX size={26} strokeWidth={1.9} />}
        title={t("This browser cannot run Ledger Chat")}
        text={t("Ledger Chat encrypts on your device and needs these browser features, which this browser does not offer:")}
        foot={t("A current version of Chrome, Edge, Brave, Safari or Firefox has all of them.")}
      >
        <ul className="ld-card text-left mt-4 [&>li+li]:border-t [&>li+li]:border-[#e8e8e6]">
          {missing.map(f => <li key={f} className="px-4 py-3 ld-body">{t(FEATURE_LABEL[f])}</li>)}
        </ul>
      </LdSystemPage>
    );
  }

  const wrongClock = clockIsWrong(skew);
  const closePrivate = () => {
    try { sessionStorage.setItem(PRIVATE_SEEN_KEY, '1'); } catch {}
    setPrivateTab(false);
  };
  return (
    <>
      {children}
      {/* Design 298: the warn tone of the board, what is erased (the chats this browser downloaded
          included) and the way out. Shown once per tab, only when app/layout.tsx had to fall back to
          sessionStorage; the board's «Your account is not lost» is left out: a passkey made in a
          private window may not outlive it, and the app cannot tell. */}
      <Sheet open={active && privateTab && !wrongClock && lowFree === null} onClose={closePrivate} title={t("You are in a private window")}>
        <div className="px-5 pb-5 flex flex-col gap-3 text-center" data-testid="private-window-notice">
          <span className="ld-row__icon mx-auto w-16 h-16 rounded-full bg-[var(--ld-warn-bg)] text-[var(--ld-warn)]" aria-hidden="true"><EyeOff size={28} strokeWidth={2} /></span>
          <p className="ld-body">{t("When you close this window, everything Ledger Chat keeps in this browser is erased, the chats it downloaded too. Next time you sign in again, as on a new device.")}</p>
          <LdNote>{t("To use Ledger Chat every day, open it in a normal window or install it as an app.")}</LdNote>
          <PrimaryButton className="w-full h-12" onClick={closePrivate}>{t("Continue anyway")}</PrimaryButton>
        </div>
      </Sheet>
      <Sheet open={active && wrongClock} onClose={() => setSkew(0)} title={t("The time on this device is wrong")}>
        <div className="px-5 pb-5 flex flex-col gap-3 text-center" data-testid="clock-notice">
          <span className="ld-row__icon mx-auto w-14 h-14 rounded-2xl text-[#8f5b00]" aria-hidden="true"><Clock size={24} strokeWidth={1.9} /></span>
          <p className="ld-meta">
            {skew !== null && skew < 0
              ? t("It is {n} minutes behind. Encrypted messages, identity checks and payment proofs carry times, and some of them fail with the wrong time.", { n: skewMinutes(skew) })
              : t("It is {n} minutes ahead. Encrypted messages, identity checks and payment proofs carry times, and some of them fail with the wrong time.", { n: skewMinutes(skew ?? 0) })}
          </p>
          <LdNote>{t("Turn on “Set time automatically” in the system settings.")}</LdNote>
          <PrimaryButton className="w-full" onClick={() => void recheckClock()} disabled={rechecking}>
            {rechecking ? t("Checking…") : t("I have fixed it")}
          </PrimaryButton>
        </div>
      </Sheet>
      <Sheet open={active && lowFree !== null && !wrongClock} onClose={snoozeStorage} title={t("This device is almost full")}>
        <div className="px-5 pb-5 flex flex-col gap-3 text-center" data-testid="storage-notice">
          <span className="ld-row__icon mx-auto w-14 h-14 rounded-2xl text-[#8f5b00]" aria-hidden="true"><Database size={24} strokeWidth={1.9} /></span>
          <p className="ld-meta">{t("{free} left for Ledger Chat in this browser. Your messages, files and keys are kept on the device; when it is full, new files may not be saved.", { free: formatBytes(lowFree ?? 0) })}</p>
          <LdNote>{t("Free space on the device, or remove downloaded files in Settings › Storage and data.")}</LdNote>
          <PrimaryButton className="w-full" onClick={snoozeStorage}>{t("Got it")}</PrimaryButton>
        </div>
      </Sheet>
    </>
  );
}

