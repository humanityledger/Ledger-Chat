'use client';
/**
 * /verify: ZKPassport, one person one account (G8 Level 2, docs/PERSONHOOD.md).
 *
 * Signed in, not verified yet: the middleware sends every app page here. The page asks the server
 * for a single-use request, opens it in the ZKPassport app (QR on a computer, a button on a phone),
 * forwards the proofs to /api/personhood/verify and enters the app when the server says so. The
 * browser never decides: the server rebuilds the query, verifies the proofs and checks uniqueness.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { createPortal } from 'react-dom';
import { ArrowLeft, Check, Download, Fingerprint, LogOut, Maximize2, QrCode, RotateCcw, ScanFace, ShieldCheck, Smartphone, X } from 'lucide-react';
import { useT } from '@/lib/i18n/client';
import { ZkPassportQr } from './ZkPassportQr';
import { documentNeededFor } from '@/lib/access/chat-without-document';
import { applyPersonhoodQuery, disclosed, type PersonhoodStatus } from '@/lib/personhood/config';
import { identityMethod, loadLocalIdentity, saveLocalIdentity, setPendingIdentity, type IdentityMethod, type LocalIdentity } from '@/lib/personhood/identity-local';
import { IdentityCard } from '@/components/personhood/IdentityCard';
import './own-file.css'; // stays between these two lines: it says why
import s from './PersonhoodVerify.module.css';

/**
 * /connect?verify=1&name=1: an account verified before the gold-tick name was kept scans once more to
 * get it (29 Nov 2026). Without it, a verified account goes straight in.
 */
function wantsName(): boolean {
  try { return new URLSearchParams(window.location.search).get('name') === '1'; } catch { return false; }
}
/**
 * An account whose document we checked without a face (lib/personhood/chip.ts, off) is done here unless it came for the
 * face check, or from a page where new money starts: the middleware keeps those closed to it, so sending it back would
 * go round for ever.
 */
const wantsFace = () => { try { return new URLSearchParams(window.location.search).get('face') === '1' || documentNeededFor(returnPath().split(/[?#]/)[0], true); } catch { return false; } };
export const doneFor = (st: { verified?: boolean; needsName?: boolean; method?: string | null } | null | undefined) => !!st?.verified && !(wantsName() && st?.needsName) && !(st?.method === 'chip' && wantsFace());

const ZKPASSPORT_SITE = 'https://zkpassport.id';

const RESUME_KEY = 'hl_ph_resume_v1';
const RESUME_MS = 10 * 60 * 1000;
/** A check started in the last minutes and not finished: the page that holds the panel shows it at once. */
export function zkResumePending(now = Date.now()): boolean {
  try { const v = JSON.parse(localStorage.getItem(RESUME_KEY) || 'null'); return !!v?.ch?.nonce && now - Number(v.at || 0) <= RESUME_MS; } catch { return false; }
}
const toHex = (u: Uint8Array) => Array.from(u, (b) => b.toString(16).padStart(2, '0')).join('');
const fromHex = (h: string) => new Uint8Array((h.match(/.{2}/g) || []).map((x) => parseInt(x, 16)));

type Phase = 'checking' | 'ready' | 'starting' | 'waiting' | 'received' | 'generating' | 'stalled' | 'submitting' | 'confirm' | 'done' | 'error';

/** No proof after this long on the phone: say so and offer to open the app again or start over (4 Dec 2026). */
export const STALL_MS = { resumed: 60_000, onPhone: 180_000 } as const;
type Challenge = { nonce: string; wallet: string | null; domain: string; scope: string; name: string; purpose: string; devMode?: boolean };

/** Same-origin path from ?redirect=, never another site. */
function returnPath(): string {
  try {
    const raw = new URLSearchParams(window.location.search).get('redirect') || '';
    if (raw.startsWith('/') && !raw.startsWith('//') && !raw.startsWith('/verify') && !raw.startsWith('/connect')) return raw;
  } catch { /* default below */ }
  return '/chat';
}

function useCoarse(): boolean {
  const [coarse, setCoarse] = useState(false);
  useEffect(() => {
    const m = window.matchMedia('(pointer: coarse) and (max-width: 900px)');
    const on = () => setCoarse(m.matches);
    on();
    m.addEventListener?.('change', on);
    return () => m.removeEventListener?.('change', on);
  }, []);
  return coarse;
}

const BOUNCE_KEY = 'hl.pass-renewed-at';
/**
 * Whether this visit is a page the middleware could not open because the pass had ended (twelve hours, lib/personhood/pass.ts).
 * At most once a minute: a browser that keeps no cookies would otherwise go back and forth for ever, and it sees the card with its button.
 */
export function onlyThePassEnded(search: string = window.location.search, now: number = Date.now()): boolean {
  const q = new URLSearchParams(search);
  if (q.get('verify') !== '1' || !q.get('redirect')) return false;
  try {
    const last = Number(window.sessionStorage.getItem(BOUNCE_KEY) || 0);
    if (last && Math.abs(now - last) < 60_000) return false;
    window.sessionStorage.setItem(BOUNCE_KEY, String(now));
    return true;
  } catch { return false; }
}

export default function PersonhoodVerify({ embedded = false, onConfirm, confirmBusy = false, confirmLabel, confirmHint, deviceSlot }: {
  embedded?: boolean;
  /**
   * Sign-in with ZKPassport: after the proof, open the account with one Face ID touch (ConnectPage).
   * account: the address a returning person already holds (same document), to check the passkey opens it.
   */
  onConfirm?: (returning: boolean, account?: string | null) => void;
  confirmBusy?: boolean;
  /** The button and the line under the title when Safari needs one more Face ID touch. */
  confirmLabel?: string;
  confirmHint?: string;
  /** Shown instead of the button when this device has no passkey of the account (AddThisDevice). */
  deviceSlot?: React.ReactNode;
} = {}) {
  const t = useT();
  const phone = useCoarse();
  const [phase, setPhase] = useState<Phase>('checking');
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<{ code: string; otherWallet?: string; detail?: string } | null>(null);
  const [big, setBig] = useState(false);
  const attempt = useRef(0);
  const resumeRef = useRef<() => Promise<boolean>>(async () => false);
  const phoneRef = useRef(false);
  const [wallet, setWallet] = useState('');
  const [identity, setIdentity] = useState<LocalIdentity | null>(null);
  const [since, setSince] = useState<string | null>(null);
  const [method, setMethod] = useState<IdentityMethod>('zkpassport');
  const [signedOut, setSignedOut] = useState(false);
  const [returning, setReturning] = useState(false);
  const [account, setAccount] = useState<string | null>(null);
  // Back from the ZKPassport app in a browser that did not start the request (iPhone: the app opens
  // Safari, the request was started in Chrome, say): say so instead of silently starting over.
  const [otherBrowser, setOtherBrowser] = useState(false);
  const resumed = useRef(false);

  // Verified: show the card and let the person go on with a button (29 Nov 2026: no automatic jump).
  const enter = useCallback(async (w?: string) => {
    const addr = String(w || '').toLowerCase();
    if (/^0x[0-9a-f]{40}$/.test(addr)) {
      setWallet(addr);
      setIdentity(await loadLocalIdentity(addr));
    }
    setPhase('done');
  }, []);
  const goOn = useCallback(() => window.location.replace(returnPath()), []);

  useEffect(() => {
    let off = false;
    (async () => {
      const res = await fetch('/api/personhood/status', { credentials: 'include', cache: 'no-store' }).catch(() => null);
      if (off) return;
      // Signed out: this is the sign-in itself (scan first, then one Face ID touch).
      // Back from the ZKPassport app (?zkresume=1, the link the app opens): pick the open request up
      // again. Only then: a saved request alone used to resume on every reload, and when the app had
      // failed ("We couldn't verify this phone") the page waited for a proof that never came (4 Dec 2026).
      const comingBack = new URLSearchParams(window.location.search).get('zkresume') === '1';
      if (comingBack) {
        try { const u = new URL(window.location.href); u.searchParams.delete('zkresume'); window.history.replaceState(null, '', u.pathname + u.search + u.hash); } catch { /* fine */ }
      }
      const resumeOrFlag = async (): Promise<boolean> => {
        if (!comingBack) return false;
        if (await resumeRef.current()) return true;
        setOtherBrowser(true);
        return false;
      };
      if (res?.status === 401) { setSignedOut(true); if (!(await resumeOrFlag())) setPhase('ready'); return; }
      const st = (await res?.json().catch(() => null)) as (PersonhoodStatus & { wallet?: string }) | null;
      setSince(st?.since ?? null);
      setMethod(identityMethod(st?.method));
      // Verified long ago and sent here by the middleware because the pass had ended: the answer above renewed it, so back to the page they opened.
      if (doneFor(st) && !comingBack && onlyThePassEnded()) { goOn(); return; }
      if (doneFor(st)) { void enter(st?.wallet); return; }
      if (await resumeOrFlag()) return;
      setPhase('ready');
    })();
    return () => { off = true; };
  }, [enter, goOn]);

  const submit = useCallback(async (ch: Challenge, proofs: unknown[], result: unknown, mine: number) => {
    if (mine !== attempt.current) return;
    setPhase('submitting');
    // Many people verifying at once: the server answers 503 BUSY before it uses the request, so the same
    // proof is sent again a few times (about two minutes in all) instead of asking for a new scan.
    let res: Response | null = null;
    // A named type: `as typeof body` below would take the narrowed type (null) and make body never.
    type VerifyBody = { verified?: boolean; pending?: boolean; returning?: boolean; account?: string; code?: string; otherWallet?: string; detail?: string };
    let body: VerifyBody | null = null;
    for (let tries = 0; tries < 4; tries++) {
      res = await fetch('/api/personhood/verify', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nonce: ch.nonce, proofs, queryResult: result }),
      }).catch(() => null);
      if (mine !== attempt.current) return;
      body = (await res?.json().catch(() => null)) as VerifyBody | null;
      if (!(res?.status === 503 && body?.code === 'BUSY')) break;
      await new Promise((r) => setTimeout(r, 3000));
      if (mine !== attempt.current) return;
    }
    if (res?.ok && body?.verified) {
      // The person's own identity card, encrypted on this device only (lib/personhood/identity-local.ts).
      const str = (k: string) => { const v = disclosed(result, k); return typeof v === 'string' && v.trim() ? v.trim() : null; };
      const birth = disclosed(result, 'birthdate');
      const bd = birth ? new Date(birth instanceof Date ? birth.getTime() : String(birth)) : null;
      const card = {
        firstname: str('firstname') || '',
        lastname: str('lastname') || '',
        birthdate: bd && !Number.isNaN(bd.getTime()) ? bd.toISOString().slice(0, 10) : null,
        nationality: str('nationality'),
        verifiedAt: new Date().toISOString(),
        method: 'zkpassport' as const,
      };
      if (body.pending || !ch.wallet) {
        // Signed out: the identity is confirmed; one Face ID touch opens (or creates) the account.
        setPendingIdentity(card);
        setReturning(!!body.returning);
        setAccount(typeof body.account === 'string' && /^0x[0-9a-f]{40}$/.test(body.account) ? body.account : null);
        setPhase('confirm');
        return;
      }
      await saveLocalIdentity({ wallet: ch.wallet, ...card }).catch(() => {});
      setSince(new Date().toISOString());
      setMethod('zkpassport');
      void enter(ch.wallet);
      return;
    }
    if (body?.code === 'REQUEST_EXPIRED') {
      // The same request may have been finished in the page the ZKPassport app opened.
      const st = await fetch('/api/personhood/status', { credentials: 'include', cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
      if (doneFor(st)) { void enter(st.wallet); return; }
    }
    setError({ code: body?.code || 'NETWORK', otherWallet: body?.otherWallet, detail: body?.detail });
    setPhase('error');
  }, [enter]);

  /**
   * Opens the ZKPassport request. On a phone the ZKPassport app sends the person back to
   * /connect?verify=1&zkresume=1 (returnDeepLink): that page rebuilds the same request from the saved
   * key pair and asks the bridge to replay what the app already sent (replayMissedMessages), so the
   * proof lands in this same flow and the card is shown here, never a jump to the chat (29 Nov 2026).
   */
  const openRequest = useCallback(async (ch: Challenge, mine: number, resumeKp?: { privateKey: Uint8Array; publicKey: Uint8Array }) => {
    const mod: any = await import('@zkpassport/sdk');
    const zk = new mod.ZKPassport(ch.domain);
    const back = new URLSearchParams(window.location.search).get('redirect');
    const returnTo = `${window.location.origin}/connect?verify=1&zkresume=1${back && back.startsWith('/') && !back.startsWith('//') ? '&redirect=' + encodeURIComponent(back) : ''}`;
    const builder = await zk.request({
      name: ch.name,
      logo: `${window.location.origin}/apple-touch-icon.png`,
      purpose: ch.purpose,
      scope: ch.scope,
      // Only when the request is opened on this phone: a QR scanned from a computer keeps its own page.
      ...(phoneRef.current ? { returnDeepLink: returnTo } : {}),
      ...(resumeKp ? { keyPairOverride: resumeKp, replayMissedMessages: true } : {}),
      // Mock passports only when the server runs in local dev mode (lib/personhood/verify.ts).
      ...(ch.devMode === true ? { devMode: true } : {}),
    });
    const req = (await Promise.resolve(applyPersonhoodQuery(builder, ch.wallet, ch.nonce).done())) as any;
    if (!req || typeof req.url !== 'string' || !req.url) throw new Error('ZKPassport returned no request link');
    if (mine !== attempt.current) return;
    if (!resumeKp) {
      try {
        const kp = zk.getRequestKeyPair?.(req.requestId);
        if (kp) localStorage.setItem(RESUME_KEY, JSON.stringify({ ch, kp: { privateKey: toHex(kp.privateKey), publicKey: toHex(kp.publicKey) }, at: Date.now() }));
      } catch { /* storage unavailable: the desktop QR flow does not need it */ }
    }
    const collected: unknown[] = [];
    // 5 Dec 2026: the result can arrive twice (the bridge replays it after the app returns). The second POST
    // found the request already used and could show "expired" over a verification that had passed.
    let sent = false;
    setUrl(String(req.url));
    setPhase(resumeKp ? 'generating' : 'waiting');
    req.onRequestReceived?.(() => mine === attempt.current && setPhase('received'));
    req.onGeneratingProof?.(() => mine === attempt.current && setPhase('generating'));
    req.onProofGenerated?.((p: unknown) => { collected.push(p); });
    const finish = (r: { proofs?: unknown[]; result?: unknown }) => {
      if (sent) return;
      sent = true;
      const proofs = Array.isArray(r?.proofs) && r.proofs.length ? r.proofs : collected;
      try { localStorage.removeItem(RESUME_KEY); } catch { /* fine */ }
      void submit(ch, proofs, r?.result, mine);
    };
    if (typeof req.onSuccess === 'function') req.onSuccess(finish);
    else req.onResult?.(finish);
    const forget = () => { try { localStorage.removeItem(RESUME_KEY); } catch { /* fine */ } };
    req.onReject?.(() => { if (mine === attempt.current) { forget(); setError({ code: 'REJECTED' }); setPhase('error'); } });
    req.onError?.(() => { if (mine === attempt.current) { forget(); setError({ code: 'BRIDGE' }); setPhase('error'); } });
  }, [submit]);

  const start = useCallback(async () => {
    const mine = ++attempt.current;
    setError(null);
    setUrl(null);
    setOtherBrowser(false);
    resumed.current = false;
    try { localStorage.removeItem(RESUME_KEY); } catch { /* fine */ }
    setPhase('starting');
    try {
      const res = await fetch('/api/personhood/challenge', { method: 'POST', credentials: 'include', cache: 'no-store', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh: wantsName() }) });
      const ch = (await res.json().catch(() => null)) as (Challenge & { verified?: boolean; code?: string }) | null;
      if (res.ok && ch?.verified) { void enter((ch as any).wallet); return; }
      if (!res.ok || !ch?.nonce) { setError({ code: ch?.code || 'NOT_CONFIGURED' }); setPhase('error'); return; }
      await openRequest(ch, mine);
    } catch (e) {
      // Logged so a failure on the live site can be diagnosed from the browser console.
      console.error('[personhood] could not start the ZKPassport request', e);
      if (mine === attempt.current) { setError({ code: 'START_FAILED', detail: String((e as Error)?.message || e).slice(0, 160) }); setPhase('error'); }
    }
  }, [enter, openRequest]);

  /** Back from the ZKPassport app (?zkresume=1): pick the same request up again in this page. */
  const resume = useCallback(async (): Promise<boolean> => {
    let saved: { ch: Challenge; kp: { privateKey: string; publicKey: string }; at: number } | null = null;
    try { saved = JSON.parse(localStorage.getItem(RESUME_KEY) || 'null'); } catch { saved = null; }
    if (!saved?.ch?.nonce || !saved.kp || Date.now() - Number(saved.at || 0) > RESUME_MS) return false;
    const mine = ++attempt.current;
    setError(null);
    resumed.current = true;
    setPhase('generating');
    try {
      await openRequest(saved.ch, mine, { privateKey: fromHex(saved.kp.privateKey), publicKey: fromHex(saved.kp.publicKey) });
      return true;
    } catch (e) {
      console.error('[personhood] could not resume the ZKPassport request', e);
      return false;
    }
  }, [openRequest]);

  resumeRef.current = resume;

  // A proof that never comes (the app failed, was closed, or lost the connection) never leaves the
  // page spinning: after a while it says so and offers to open the app again or start over.
  useEffect(() => {
    if (phase !== 'received' && phase !== 'generating') return;
    const id = window.setTimeout(() => setPhase((p) => (p === 'received' || p === 'generating' ? 'stalled' : p)), resumed.current ? STALL_MS.resumed : STALL_MS.onPhone);
    return () => window.clearTimeout(id);
  }, [phase]);

  useEffect(() => {
    if (signedOut || !['ready', 'waiting', 'received', 'generating', 'stalled'].includes(phase)) return;
    const id = window.setInterval(async () => {
      if (document.hidden) return;
      const st = await fetch('/api/personhood/status', { credentials: 'include', cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
      if (doneFor(st)) { window.clearInterval(id); void enter(st.wallet); }
    }, 3000);
    return () => window.clearInterval(id);
  }, [phase, signedOut, enter]);

  // Verified: the card stays in view for a few seconds, then Ledger Chat opens (or at once with the button).
  const [countdown, setCountdown] = useState(6);
  useEffect(() => {
    if (phase !== 'done') return;
    setCountdown(6);
    const id = window.setInterval(() => setCountdown((v) => {
      if (v <= 1) { window.clearInterval(id); window.location.replace(returnPath()); return 0; }
      return v - 1;
    }), 1000);
    return () => window.clearInterval(id);
  }, [phase]);
  phoneRef.current = phone;

  const signOut = useCallback(async () => {
    await fetch('/api/siwe/logout', { method: 'POST', credentials: 'include' }).catch(() => {});
    try { localStorage.removeItem('system_session_v2'); localStorage.removeItem('system_wallet_addr'); sessionStorage.removeItem('system_wallet_addr'); } catch { /* storage unavailable */ }
    window.location.replace('/connect');
  }, []);

  const errorText = (code: string, other?: string): string => {
    switch (code) {
      case 'DOCUMENT_TAKEN':
      case 'PERSON_TAKEN':
        return other
          ? t('This person already has a Ledger Chat account ({wallet}). Sign out and enter with that account: each person has exactly one.', { wallet: other })
          : t('This person already has a Ledger Chat account. Sign out and enter with that account: each person has exactly one.');
      case 'WALLET_TAKEN': return t('This account is already verified by another person.');
      case 'CHECK_UNAVAILABLE': return t('Ledger Chat could not finish the check right now. Nothing was saved. Try again in a minute.');
      case 'SUSPENDED': return t('Ledger Chat suspended this person. A new account cannot be opened. To appeal, write to help@ledgerchat.org.');
      case 'FACEMATCH': return t('The face check did not pass. Try again in good light, facing the camera.');
      case 'REQUEST_EXPIRED': return t('This request expired or was already used. Start again.');
      case 'REJECTED': return t('The request was declined in the ZKPassport app.');
      case 'VERIFY_ERROR':
      case 'SDK_MISSING': return t('Ledger Chat could not check the proof from ZKPassport. Start again; if it happens again, send us the detail below.');
      case 'BRIDGE': return t('The connection with the ZKPassport app was lost. Start again.');
      case 'BUSY': return t('Many people are verifying right now. Wait a minute and start again.');
      case 'RATE_LIMITED': return t('Too many attempts. Try again in a few minutes.');
      // 7 Dec 2026: new verifications paused during an incident (PERSONHOOD_DAILY_NEW_MAX, lib/personhood/new-count.ts).
      case 'NEW_PAUSED': return t('New verifications are paused for a while as a safety measure. Accounts that are already verified are not affected. Try again later.');
      case 'WRONG_ACCOUNT':
      case 'WRONG_REQUEST':
      case 'NOT_VERIFIED':
      case 'MOCK_PROOF':
      case 'NO_IDENTIFIER':
      case 'MISSING_DATA': return t('The proof could not be accepted. Start again from this page.');
      default: return t('Verification is not available right now. Try again in a few minutes.');
    }
  };

  const busy = phase === 'starting' || phase === 'submitting' || phase === 'checking';
  const taken = error && (error.code === 'DOCUMENT_TAKEN' || error.code === 'PERSON_TAKEN' || error.code === 'WALLET_TAKEN');

  const steps: Array<{ icon: React.ComponentType<{ size?: number; strokeWidth?: number }>; title: string; text: string }> = [
    { icon: Download, title: t('Install ZKPassport'), text: t('Free on iPhone and Android. Add your passport or ID card by holding the phone against its chip.') },
    { icon: phone ? Smartphone : QrCode, title: phone ? t('Open the request') : t('Scan the code'), text: phone ? t('Tap the button below: the ZKPassport app opens with the request from Ledger Chat.') : t('Open ZKPassport on your phone and scan the code on this page.') },
    { icon: ScanFace, title: t('Confirm with your face'), text: t('The app compares your live face with the chip photo, so a borrowed document does not pass.') },
    { icon: Check, title: t('Come back here'), text: t('This page checks the proof and opens Ledger Chat by itself.') },
  ];

  const activeStep = phase === 'waiting' ? 1 : phase === 'received' || phase === 'generating' ? 2 : phase === 'submitting' || phase === 'done' ? 3 : 0;

  // Folded into the sign-in it is a part of that page, which has its own <main>: a page has one.
  const Main = embedded ? 'div' : 'main';
  return (
    <div className={s.root} data-embedded={embedded ? 'true' : undefined}>
      {embedded ? null : <header className={s.top}>
        <Link href="/" className={s.brand} aria-label={t('Ledger Chat home')}>
          <ShieldCheck size={22} strokeWidth={1.8} aria-hidden="true" />
          <span>Ledger Chat</span>
        </Link>
        <button type="button" className={s.ghost} onClick={signOut}>
          <LogOut size={15} strokeWidth={1.8} aria-hidden="true" />
          {t('Sign out')}
        </button>
      </header>}

      <Main id={embedded ? undefined : 'main-content'} className={s.main}>
        <section className={s.intro} aria-labelledby="ph-title">
          <p className={s.eyebrow}>{t('One person, one account')}</p>
          <h1 id="ph-title" className={s.title}>{t('Verify that you are a real person')}</h1>
          <p className={s.lead}>{t('Ledger Chat uses ZKPassport to check that you are a real person and that you have no other account. The proof is made on your phone from the chip of your passport or ID card.')}</p>

          <ol className={s.steps}>
            {steps.map((st, i) => {
              const Icon = st.icon;
              const state = i < activeStep ? 'done' : i === activeStep && phase !== 'ready' && phase !== 'error' ? 'active' : 'idle';
              return (
                <li key={st.title} className={s.step} data-state={state}>
                  <span className={s.stepIcon} aria-hidden="true">{state === 'done' ? <Check size={16} strokeWidth={2.2} /> : <Icon size={17} strokeWidth={1.8} />}</span>
                  <span className={s.stepText}>
                    <b>{i + 1}. {st.title}</b>
                    <span>{st.text}</span>
                  </span>
                </li>
              );
            })}
          </ol>

          <a className={s.download} href={ZKPASSPORT_SITE} target="_blank" rel="noopener noreferrer">
            <Download size={15} strokeWidth={1.8} aria-hidden="true" />
            {t('Get the ZKPassport app')}
          </a>
        </section>

        <section className={s.card} aria-live="polite">
          {phase === 'checking' || phase === 'starting' ? (
            <div className={s.center}><span className={s.spinner} aria-hidden="true" /><p className={s.muted}>{phase === 'checking' ? t('Checking your account…') : t('Preparing a secure request…')}</p></div>
          ) : phase === 'ready' ? (
            <div className={s.center}>
              <span className={s.badge} aria-hidden="true"><Fingerprint size={30} strokeWidth={1.6} /></span>
              <h2 className={s.cardTitle}>{signedOut ? t('Sign in with ZKPassport') : t('Ready when you are')}</h2>
              {otherBrowser ? (
                <p className={s.error} role="status">{t('ZKPassport opened this page in a different browser from the one where you started. Start again here, or go back to the browser where you started.')}</p>
              ) : null}
              <p className={s.muted}>{t('Have the ZKPassport app installed with your document added, then start.')}</p>
              <button type="button" className={s.primary} onClick={start} disabled={busy}>{signedOut ? t('Sign in with ZKPassport') : t('Start verification')}</button>
            </div>
          ) : phase === 'waiting' && url ? (
            <div className={s.center}>
              {phone ? (
                <>
                  <a className={s.primary} href={url}>{t('Open ZKPassport')}</a>
                  <p className={s.muted}>{t('Approve the request in the app, then come back to this page.')}</p>
                  <button type="button" className={s.ghost} onClick={start}><RotateCcw size={15} strokeWidth={1.9} aria-hidden="true" />{t('Start again')}</button>
                  <AppTrouble />
                  <details className={s.more}>
                    <summary>{t('Use another phone instead')}</summary>
                    <div className={s.qrSmall}><ZkPassportQr value={url} title={t('ZKPassport request code')} /></div>
                  </details>
                </>
              ) : (
                <>
                  <div className={s.qr}><ZkPassportQr value={url} title={t('ZKPassport request code')} /></div>
                  <p className={s.cardTitleSm}>{t('Scan with the ZKPassport app')}</p>
                  <div className={s.qrActions}>
                    <button type="button" className={s.ghost} onClick={() => setBig(true)}>
                      <Maximize2 size={15} strokeWidth={1.9} aria-hidden="true" />
                      {t('Full screen code')}
                    </button>
                  </div>
                  <p className={s.muted}>{t('Waiting for your phone…')}</p>
                  <button type="button" className={s.ghost} onClick={start}><RotateCcw size={15} strokeWidth={1.9} aria-hidden="true" />{t('New code')}</button>
                  <AppTrouble />
                  {big ? <BigCode url={url} onClose={() => setBig(false)} /> : null}
                </>
              )}
            </div>
          ) : phase === 'received' || phase === 'generating' || phase === 'submitting' ? (
            <div className={s.center}>
              <span className={s.spinner} aria-hidden="true" />
              <h2 className={s.cardTitle}>
                {phase === 'received' ? t('Request open on your phone') : phase === 'generating' ? t('Making the proof on your phone') : t('Checking the proof')}
              </h2>
              <p className={s.muted}>
                {phase === 'received' ? t('Review it in the ZKPassport app and accept.') : phase === 'generating' ? t('This takes a few seconds. Keep the app open.') : t('Ledger Chat is verifying the proof and that you have no other account.')}
              </p>
              {phase !== 'submitting' ? <><button type="button" className={s.ghost} onClick={start}><RotateCcw size={15} strokeWidth={1.9} aria-hidden="true" />{t('Start again')}</button><AppTrouble /></> : null}
            </div>
          ) : phase === 'stalled' ? (
            <div className={s.center} data-testid="ph-stalled">
              <h2 className={s.cardTitle}>{t('No answer from the ZKPassport app yet')}</h2>
              <p className={s.muted}>{t('If the app showed an error or was closed, open it again or start over. If it is still working, this page continues by itself when the proof arrives.')}</p>
              {phone && url ? <a className={s.primary} href={url}>{t('Open ZKPassport again')}</a> : null}
              <button type="button" className={phone && url ? s.ghost : s.primary} onClick={start}><RotateCcw size={16} strokeWidth={1.9} aria-hidden="true" />{t('Start again')}</button>
              <AppTrouble open />
            </div>
          ) : phase === 'confirm' && deviceSlot ? (
            deviceSlot
          ) : phase === 'confirm' ? (
            <div className={s.center}>
              <span className={`${s.badge} ${s.badgeOk}`} aria-hidden="true"><Check size={30} strokeWidth={2.2} /></span>
              <h2 className={s.cardTitle}>{t('Identity confirmed')}</h2>
              <p className={s.muted}>{confirmHint || (returning ? t('Welcome back. Confirm with Face ID or your fingerprint to open your account.') : t('Last step: confirm with Face ID or your fingerprint. It protects the keys of your account on your devices.'))}</p>
              <button type="button" className={s.primary} disabled={confirmBusy || !onConfirm} onClick={() => onConfirm?.(returning, account)}>
                <Fingerprint size={17} strokeWidth={1.9} aria-hidden="true" />{confirmBusy ? t('Waiting for Face ID, Touch ID or Windows Hello…') : confirmLabel || t('Confirm with Face ID')}
              </button>
            </div>
          ) : phase === 'done' ? (
            <div className={s.center}>
              <h2 className={s.cardTitle}>{t('You are verified')}</h2>
              {wallet ? <IdentityCard identity={identity} wallet={wallet} verifiedSince={since} method={method} /> : <span className={`${s.badge} ${s.badgeOk}`} aria-hidden="true"><Check size={30} strokeWidth={2.2} /></span>}
              {!identity ? <p className={s.muted}>{t('The details of your card appear on the device where you scanned your document with ZKPassport.')}</p> : null}
              <button type="button" className={s.primary} onClick={goOn}>{t('Enter Ledger Chat')}</button>
              <p className={s.muted}>{t('Opening Ledger Chat in {n} s.', { n: countdown })}</p>
            </div>
          ) : (
            <div className={s.center}>
              <p className={s.error} role="alert">{errorText(error?.code || '', error?.otherWallet)}</p>
              {error?.detail ? <p className={s.muted}><code>{error.detail}</code></p> : null}
              {taken ? (
                <button type="button" className={s.primary} onClick={signOut}>{t('Sign out')}</button>
              ) : (
                <>
                  <button type="button" className={s.primary} onClick={start}><RotateCcw size={16} strokeWidth={1.9} aria-hidden="true" />{t('Start again')}</button>
                  {error?.code === 'BRIDGE' || error?.code === 'REJECTED' ? <AppTrouble /> : null}
                </>
              )}
            </div>
          )}

          <div className={s.privacy}>
            <p className={s.privacyTitle}>{t('What Ledger Chat receives')}</p>
            <ul>
              <li>{t('That your document is genuine and that your face matches its photo.')}</li>
              <li>{t('Your name, date of birth and nationality. The server uses the name and date of birth only while it checks the proof, to find duplicate accounts, and stores two encrypted fingerprints, never the data.')}</li>
              <li>{t('Your identity card is kept encrypted on this device only, for you to see in Settings.')}</li>
              <li>{t('Nothing is written to the blockchain and nothing is shared with other users.')}</li>
            </ul>
          </div>
        </section>
      </Main>

      {embedded ? null : <footer className={s.foot}>
        <Link href="/connect" className={s.ghost}><ArrowLeft size={15} strokeWidth={1.8} aria-hidden="true" />{t('Back to sign in')}</Link>
        <Link href="/privacy" className={s.footLink}>{t('Privacy')}</Link>
      </footer>}
    </div>
  );
}


/**
 * When the ZKPassport app itself fails ("We couldn't verify this phone", the face check, the chip):
 * what usually fixes it, in the order worth trying. The check of the phone is ZKPassport's own; Ledger
 * Chat cannot skip it, but every one of these can be done in a minute.
 */
export function AppTrouble({ open = false }: { open?: boolean }) {
  const t = useT();
  return (
    <details className={s.more} open={open} data-testid="zkpassport-help">
      <summary>{t('The ZKPassport app shows an error?')}</summary>
      <ul style={{ textAlign: 'left', margin: '8px 0 0', paddingLeft: 18, lineHeight: 1.5 }}>
        <li>{t('"We couldn\'t verify this phone": update the ZKPassport app and your phone\'s system, turn off any VPN or iCloud Private Relay, set the date and time to automatic, and try again on Wi-Fi or mobile data.')}</li>
        <li>{t('That check needs a phone with its original system: it fails on phones that are jailbroken, rooted or in developer mode. Use another phone with ZKPassport: on a computer, scan the code with it.')}</li>
        <li>{t('Face check: good light, face the camera, no glasses or hat.')}</li>
        <li>{t('Chip: remove the phone case and hold the top of the phone still on the document until it finishes.')}</li>
        <li>{t('Then tap Start again on this page: each request can be used once.')}</li>
      </ul>
    </details>
  );
}

/** The ZKPassport code on the whole screen, outside the page's zoom (portal to <body>). Esc closes it. */
function BigCode({ url, onClose }: { url: string; onClose: () => void }) {
  const t = useT();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  if (typeof document === 'undefined') return null;
  return createPortal(
    <div className={s.bigOverlay} role="dialog" aria-modal="true" aria-label={t('ZKPassport request code')}>
      <div className={s.bigQr}><ZkPassportQr value={url} title={t('ZKPassport request code')} /></div>
      <p className={s.bigHint}>{t('Scan with the ZKPassport app')}</p>
      <button type="button" className={s.ghost} onClick={onClose} autoFocus>
        <X size={15} strokeWidth={1.9} aria-hidden="true" />
        {t('Close')}
      </button>
    </div>,
    document.body,
  );
}
