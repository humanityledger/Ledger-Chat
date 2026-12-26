'use client';
/**
 * /beta: joining the closed technical beta of private cUSDC payments (docs/beta/CUSDC_BETA.md).
 *
 * One card, three steps: the signed-in wallet, the invitation code (four blocks, paste anywhere),
 * the technical notice (one box, not ticked in advance), then "Unlock cUSDC Beta". On success the
 * cached beta answer is dropped (lib/beta/cusdc-beta-client.ts) so cUSDC appears at the next wallet
 * refresh, and the chat opens. A member who opens /beta goes straight to the chat; a member whose
 * notice changed confirms the new text here. The notice is not legal terms.
 *
 * The wallet shown is the signed session's (/api/beta/cusdc/status), the one the server admits.
 * Logic: lib/beta/gate.ts. Visual language (1 December 2026): the landing and the ZKPassport sign-in
 * of /connect. Two white cards on a quiet grey page: the steps, and a beta pass that shows the wallet
 * and whether its holder is a verified human (ZKPassport, gold tick). Display serif titles, ink
 * actions, hairline rows. Nothing pulses, shimmers or drifts.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { allowAutoRedirect } from '@/lib/auth/session-check';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { HLLogo } from '@/components/shared/HLLogo';
import { invalidateCusdcBeta } from '@/lib/beta/cusdc-beta-client';
import {
  EMPTY_BLOCKS, applyBlockInput, blocksToCode, gateStage, isCompleteCode, redeemErrorView, shortAddress,
  type Blocks, type GateStatus,
} from '@/lib/beta/gate';
import s from './BetaGateView.module.css';
import { BetaRequestForm } from './BetaRequestForm';
import { BetaPlaceRequest } from './BetaPlaceRequest';
import { useLocale, useT } from '@/lib/i18n/client';
import { MAX_BETA_TESTERS } from '@/lib/beta/cusdc-beta';
import { ethereumAccessOpen } from '@/lib/access/ethereum-wallet';
import { BETA_ACCESS_ROWS, PAYMENTS_NOTE, ethereumEntryNote, formatAccessDate } from '@/lib/beta/access-summary';
import { LdStatus } from '@/components/ledger-ds';
import { passName, passNumber } from '@/lib/beta/pass-name';

const CONNECT = '/connect?redirect=%2Fbeta';
const STATUS_URL = '/api/beta/cusdc/status';
type Step = 'wallet' | 'code' | 'notice' | 'done';
const STEPS: { key: Exclude<Step, 'done'>; label: string }[] = [
  { key: 'wallet', label: 'Wallet' },
  { key: 'code', label: 'Invitation' },
  { key: 'notice', label: 'Notice' },
];

const VERIFY = '/connect?verify=1&redirect=%2Fbeta';
const primary = s.primary;
const quiet = s.quiet;

/** ZKPassport status of the signed-in wallet (/api/personhood/status); null while unknown. */
type Human = { verified: boolean; name: string | null } | null;

export default function BetaGateView() {
  const t = useT();
  const router = useRouter();
  const [status, setStatus] = useState<GateStatus | null>(null);
  const [signedOut, setSignedOut] = useState(false);
  const [failed, setFailed] = useState(false);
  const [step, setStep] = useState<Step>('wallet');
  const [blocks, setBlocks] = useState<Blocks>(EMPTY_BLOCKS);
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The request form for people without a code (components/beta/BetaRequestForm.tsx).
  const [asking, setAsking] = useState(false);
  const [human, setHuman] = useState<Human>(null);
  const inputs = useRef<(HTMLInputElement | null)[]>([]);
  const heading = useRef<HTMLHeadingElement | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await fetch(STATUS_URL, { credentials: 'include', cache: 'no-store' });
      if (r.status === 401) { setSignedOut(true); return; }
      if (!r.ok) { setFailed(true); return; }
      setFailed(false);
      setSignedOut(false);
      setStatus(await r.json());
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);
  // The pass shows whether this wallet's holder is a verified human (ZKPassport).
  useEffect(() => {
    if (!status?.wallet) return;
    let off = false;
    fetch('/api/personhood/status', { credentials: 'include', cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (!off && d) setHuman({ verified: d.verified === true && d.method !== 'chip', name: typeof d.name === 'string' ? d.name : null }); })
      .catch(() => {});
    return () => { off = true; };
  }, [status?.wallet]);
  useEffect(() => { if (step !== 'wallet') heading.current?.focus(); }, [step]);
  useEffect(() => { if (step === 'code') inputs.current[blocks.findIndex((b) => b.length < 4) === -1 ? 3 : blocks.findIndex((b) => b.length < 4)]?.focus(); }, [step]); // eslint-disable-line react-hooks/exhaustive-deps

  const stage = gateStage(status, { signedOut, failed });

  // A member who opens /beta goes straight to the chat: nothing to do here.
  // Guarded by the shared loop breaker: if /chat keeps sending the member back here, show the
  // "Open Ledger Chat" button instead of bouncing between the two pages forever.
  useEffect(() => {
    if (stage !== 'member' || step === 'done') return;
    if (allowAutoRedirect()) router.replace('/chat');
    else setStep('done');
  }, [stage, step, router]);

  const finish = () => {
    invalidateCusdcBeta();
    setStep('done');
    window.setTimeout(() => router.push('/chat'), 2400);
  };

  // An invitation the operator reserved for this wallet joins without a code; otherwise a code is needed.
  const viaReserved = !!status?.reserved && !isCompleteCode(blocks);
  const canUnlock = viaReserved || isCompleteCode(blocks);

  const unlock = async () => {
    if (!status || busy || !agreed || !canUnlock) return;
    setBusy(true);
    setError(null);
    let res: Response | null = null;
    let body: unknown = null;
    try {
      res = await fetch('/api/beta/cusdc/redeem', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          viaReserved
            ? { reserved: true, notice: true, noticeVersion: status.notice.version }
            : { code: blocksToCode(blocks), notice: true, noticeVersion: status.notice.version },
        ),
      });
      body = await res.json().catch(() => null);
    } catch {
      res = null;
    }
    setBusy(false);
    if (res?.ok) return finish();
    const view = redeemErrorView(res ? res.status : null, body);
    setError(t(view.text));
    if (view.step === 'wallet') setSignedOut(true);
    else if (view.step !== 'stay') setStep(view.step);
    if (res?.status === 409) void load();
  };

  const confirmNotice = async () => {
    if (!status || busy || !agreed) return;
    setBusy(true);
    setError(null);
    try {
      const r = await fetch(STATUS_URL, {
        method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ notice: true, noticeVersion: status.notice.version }),
      });
      const data = await r.json().catch(() => null);
      if (r.ok) { invalidateCusdcBeta(); setAgreed(false); await load(); }
      else setError(t(redeemErrorView(r.status, data).text));
    } catch {
      setError(t(redeemErrorView(null, null).text));
    } finally {
      setBusy(false);
    }
  };

  const onBlock = (i: number, value: string) => {
    const r = applyBlockInput(blocks, i, value);
    setBlocks(r.blocks);
    setError(null);
    inputs.current[r.focus]?.focus();
  };

  const onKey = (i: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !blocks[i] && i > 0) { e.preventDefault(); inputs.current[i - 1]?.focus(); }
    if (e.key === 'ArrowLeft' && i > 0 && (e.currentTarget.selectionStart ?? 0) === 0) inputs.current[i - 1]?.focus();
    if (e.key === 'ArrowRight' && i < 3 && (e.currentTarget.selectionStart ?? 0) >= blocks[i].length) inputs.current[i + 1]?.focus();
    if (e.key === 'Enter' && isCompleteCode(blocks)) setStep('notice');
  };

  const capacity = status?.capacity ?? MAX_BETA_TESTERS;
  const remaining = typeof status?.remaining === 'number' ? status.remaining : null;
  const joining = stage === 'join' && step !== 'done';
  const current = STEPS.findIndex((x) => x.key === step);

  let body: React.ReactNode;
  if (stage === 'loading' || (stage === 'member' && step !== 'done')) {
    body = <Skeleton label={stage === 'member' ? t("Opening Ledger Chat") : t("Checking your place in the beta")} />;
  } else if (step === 'done') {
    body = <Granted onOpen={() => router.push('/chat')} />;
  } else if (asking && (stage === 'signedOut' || stage === 'join')) {
    body = (
      <>
        {/* Signed in: one-tap request for a place (POST /api/beta/cusdc/request); the e-mail form stays for everyone. */}
        {stage === 'join' && <BetaPlaceRequest primaryClass={primary} />}
        <BetaRequestForm wallet={status?.wallet} capacity={capacity} chatsOpen={stage === 'join' && (human?.verified === true || ethereumAccessOpen())} primaryClass={primary} quietClass={quiet} onBack={() => setAsking(false)} />
      </>
    );
  } else if (stage === 'signedOut') {
    body = (
      <Panel title={t("Connect your wallet")} text={t("The beta is tied to the Ethereum wallet you sign in with. Your invitation is not used until you unlock.")} headingRef={heading}>
        {error && <ErrorLine text={error} />}
        <Link href={CONNECT} className={`${s.secondary} mt-7`}>
          <img src="/brand/zkpassport-logo.png" srcSet="/brand/zkpassport-logo-192.webp 192w, /brand/zkpassport-logo.png 868w" sizes="22px" alt="" width={22} height={22} style={{ borderRadius: 999 }} />
          {t("Sign in with ZKPassport or your wallet")}
        </Link>
        <button type="button" className={`${quiet} mt-5 block mx-auto`} onClick={() => setAsking(true)} data-testid="beta-ask">
          {t("I don't have a code yet")}
        </button>
      </Panel>
    );
  } else if (stage === 'unavailable') {
    body = (
      <Panel title={t("The beta is not reachable right now")} text={t("Nothing was changed. Check your connection and try again in a minute.")} headingRef={heading}>
        <button type="button" className={`${primary} mt-7`} onClick={() => { setFailed(false); void load(); }}>{t("Try again")}</button>
      </Panel>
    );
  } else if (stage === 'revoked') {
    body = <Panel title={t("Your access was revoked")} text={t("Your cUSDC balance stays visible and you can still move your own funds out. New cUSDC payments are off for this account.")} headingRef={heading} />;
  } else if (stage === 'waiting') {
    body = <Panel title={t("You are a member")} text={status!.accessReasons[0] ?? t("cUSDC payments are paused for now.")} headingRef={heading} />;
  } else if (stage === 'closed') {
    body = <Panel title={t("The beta is not open")} text={status!.reasons[0] ?? t("Invitations work once the beta opens.")} headingRef={heading} />;
  } else if (stage === 'full') {
    body = <Panel title={t("All places are taken")} text={t("The closed beta has reached its limit. Messages, calls and public tips keep working as before.")} headingRef={heading} />;
  } else if (stage === 'notice') {
    body = (
      <Panel title={t("The notice changed")} text={t("Read the new version and confirm it to keep using cUSDC.")} headingRef={heading}>
        <Notice status={status!} agreed={agreed} onAgree={setAgreed} />
        {error && <ErrorLine text={error} />}
        <button type="button" className={`${primary} mt-6`} disabled={!agreed || busy} onClick={confirmNotice}>{busy ? t("Saving") : t("Confirm the notice")}</button>
      </Panel>
    );
  } else if (step === 'wallet') {
    body = (
      <section>
        <div className={s.row} data-testid="beta-wallet">
          <span className={s.avatar} aria-hidden>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#141900" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="6" width="18" height="13" rx="3" /><path d="M16 12.5h2" /><path d="M3 9.5h18" /></svg>
          </span>
          <span className="min-w-0 flex-1">
            <span className={s.rowLabel}>{t("Signed in as")}</span>
            <span className={s.rowValue} title={status?.wallet}>{shortAddress(status?.wallet)}</span>
          </span>
          <span className={s.badge}>{t("Connected")}</span>
        </div>
        <div className={`${s.row} mt-2`} data-testid="beta-human">
          <img src="/brand/zkpassport-logo.png" srcSet="/brand/zkpassport-logo-192.webp 192w, /brand/zkpassport-logo.png 868w" sizes="40px" alt="" width={40} height={40} className={s.zkLogo} />
          <span className="min-w-0 flex-1">
            <span className={s.rowLabel}>{t("ZKPassport")}</span>
            <span className="block text-[15px] font-semibold">
              {human === null ? t("Checking…") : human.verified ? t("Verified human") : t("Not verified yet")}
            </span>
          </span>
          {human?.verified ? <GoldTick label={t("Verified human")} /> : human && (
            <Link href={VERIFY} className={s.badge}>{t("Verify")}</Link>
          )}
        </div>
        {status?.reserved && (
          <p className={`${s.box} mt-3 text-[13.5px]`} data-testid="beta-reserved">
            {t("A place is reserved for this wallet. You can join without a code.")}
          </p>
        )}
        <button type="button" className={`${primary} mt-6`} onClick={() => setStep(status?.reserved ? 'notice' : 'code')}>{t("Continue")}</button>
      </section>
    );
  } else if (step === 'code') {
    body = (
      <section>
        <h2 ref={heading} tabIndex={-1} className={`text-[26px] leading-[1.1] outline-none ${s.display}`}>{t("Your invitation code")}</h2>
        <p className="mt-1.5 text-[14px] text-[#626554]">{t("Sixteen characters. Paste it into any box.")}</p>
        <div className="mt-4 grid grid-cols-[1fr_auto_1fr_auto_1fr_auto_1fr] items-center gap-1.5 sm:gap-2" role="group" aria-label={t("Invitation code")}>
          {blocks.map((b, i) => (
            <React.Fragment key={i}>
              {i > 0 && <span className="h-px w-2 sm:w-2.5 bg-[#b6b8b0]" aria-hidden />}
              <input
                ref={(el) => { inputs.current[i] = el; }}
                value={b}
                onChange={(e) => onBlock(i, e.target.value)}
                onPaste={(e) => { e.preventDefault(); onBlock(i, e.clipboardData.getData('text')); }}
                onKeyDown={(e) => onKey(i, e)}
                onFocus={(e) => e.currentTarget.select()}
                aria-label={t("Code, part {value} of 4", { value: i + 1 })}
                autoComplete="one-time-code"
                autoCapitalize="characters"
                autoCorrect="off"
                spellCheck={false}
                inputMode="text"
                maxLength={i === 0 ? 40 : 19}
                className={s.codeInput}
                placeholder="····"
              />
            </React.Fragment>
          ))}
        </div>
        {error && <ErrorLine text={error} />}
        <button type="button" className={`${primary} mt-6`} disabled={!isCompleteCode(blocks)} onClick={() => { setError(null); setStep('notice'); }}>{t("Continue")}</button>
        <div className={`${s.box} mt-6`} data-testid="beta-request">
          {status?.request === 'pending' ? (
            <p className="text-[13.5px] text-[#4b4f3b]">{requestNoteFor('pending')}</p>
          ) : (
            <>
              <p className="text-[14px] font-semibold">{t("No code yet?")}</p>
              <p className="mt-0.5 text-[13.5px] text-[#626554]">{t("Ask for one and we will reply by email.")}</p>
              <button type="button" className={`${quiet} mt-1 !px-0 !text-[#141900]`} onClick={() => setAsking(true)} data-testid="beta-ask">
                {t("Request an invitation")}
              </button>
            </>
          )}
        </div>
        <button type="button" className={`${quiet} mt-4 block mx-auto`} onClick={() => setStep('wallet')}>{t("Back")}</button>
      </section>
    );
  } else {
    body = (
      <section>
        <h2 ref={heading} tabIndex={-1} className={`text-[26px] leading-[1.1] outline-none ${s.display}`}>{t("Technical notice")}</h2>
        <p className="mt-1.5 text-[14px] text-[#626554]">{t("Real cUSDC, small caps, no independent audit yet.")}</p>
        <Notice status={status!} agreed={agreed} onAgree={setAgreed} />
        {error && <ErrorLine text={error} />}
        <button type="button" className={`${primary} mt-6`} disabled={!agreed || busy || !canUnlock} onClick={unlock}>
          {busy ? t("Unlocking…") : t("Unlock cUSDC Beta")}
        </button>
        <button type="button" className={`${quiet} mt-4 block mx-auto`} disabled={busy} onClick={() => setStep(viaReserved ? 'wallet' : 'code')}>{t("Back")}</button>
      </section>
    );
  }

  return (
    <main id="main-content" className={s.root}>
      <section className={s.panel}>
        <header className={s.panelTop}>
          <Link href="/" aria-label={t("Ledger Chat")} className="rounded-lg outline-none focus-visible:outline-2 focus-visible:outline-[#141900]">
            <HLLogo variant="full" theme="dark" size={24} label={t("Ledger Chat")} />
          </Link>
          <CapacityPill capacity={capacity} remaining={remaining} />
        </header>

        <div className={s.panelBody}>
          {(joining || stage === 'signedOut') && !asking && (
            <div>
              <p className={s.eyebrow}>{t("Private payments on Aztec Alpha")}</p>
              <h1 ref={joining && step === 'wallet' ? heading : undefined} tabIndex={-1} className={`${s.title} outline-none`}>
                {t("Unlock private payments")}
              </h1>
              <p className={s.lede}>
                {t("Send and receive cUSDC privately in your chats. Every payment is proven on your device and settled on Aztec Alpha. Access is by invitation from the operator only.")}
              </p>
              {/* Design 009: what is open and what needs an invitation, before the steps. */}
              <AccessSummary />
              {joining && <Stepper current={current} />}
            </div>
          )}
          <div key={`${stage}-${step}-${asking ? 'ask' : ''}`} className={`${(joining || stage === 'signedOut') && !asking ? 'mt-8' : ''} ${s.step}`}>{body}</div>
        </div>

      </section>

      <BetaPass wallet={status?.wallet} human={human} signedOut={stage === 'signedOut'} active={stage === 'member' || step === 'done'} />
    </main>
  );
}

/**
 * The right card: the beta pass and what the beta is, in three lines. The pass carries no titles:
 * a gold chip, the wallet as a card number, a made-up holder name (lib/beta/pass-name.ts, the same
 * every time for a wallet) and whether the beta is active for it.
 */
function BetaPass({ wallet, human, signedOut, active }: { wallet?: string; human: Human; signedOut: boolean; active: boolean }) {
  const t = useT();
  const verified = !!human?.verified;
  // Before sign-in a random name, fixed for this visit; then the wallet's own.
  // Chosen after the first paint: a random one on the server never matched the browser's, and React drew the whole page again.
  const [visitSeed, setVisitSeed] = useState(0);
  useEffect(() => { setVisitSeed(Math.random()); }, []);
  const name = passName(signedOut ? null : wallet, () => visitSeed);
  return (
    <aside className={s.about} aria-label={t("Beta pass")}>
      <div className={s.aboutInner}>
        <div className={s.pass} data-testid="beta-pass" data-active={active ? 'true' : 'false'}>
          <div className={s.passTop}>
            <span className={s.chipRow}>
              <span className={s.goldChip} aria-hidden />
              <svg className={s.contactless} width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden>
                <path d="M8.5 8.5a5 5 0 0 1 0 7" /><path d="M12 6a8.5 8.5 0 0 1 0 12" /><path d="M15.5 3.5a12 12 0 0 1 0 17" />
              </svg>
            </span>
            <span className={s.passStatus} data-active={active ? 'true' : 'false'} data-testid="beta-pass-status">
              <i aria-hidden />{active ? t("Beta active") : t("Invitation")}
            </span>
          </div>
          <p className={s.passNumber} aria-label={t("Wallet")}>{signedOut || !wallet ? passNumber(null) : passNumber(wallet)}</p>
          <div className={s.passFoot}>
            <span className="min-w-0">
              <span className={s.passLabel}>{t("Holder")}</span>
              <span className={s.passName} data-testid="beta-pass-name">{name}</span>
            </span>
            <span className={s.passHuman} data-verified={verified ? 'true' : 'false'}>
              {verified && <GoldTick label="" />}
              {verified ? t("Verified human") : t("ZKPassport")}
            </span>
          </div>
        </div>
        <ol className={s.facts}>
          <li className={s.fact}>
            <span className={s.factNum}>01</span>
            <span><span className={s.factTitle}>{t("Private in your chats")}</span><p className={s.factText}>{t("Send and receive cUSDC inside a conversation. Amounts and balances stay private.")}</p></span>
          </li>
          <li className={s.fact}>
            <span className={s.factNum}>02</span>
            <span><span className={s.factTitle}>{t("Proven on your device")}</span><p className={s.factText}>{t("Each payment is proven in your browser and settled on Aztec Alpha.")}</p></span>
          </li>
          <li className={s.fact}>
            <span className={s.factNum}>03</span>
            <span><span className={s.factTitle}>{t("One person, one place")}</span><p className={s.factText}>{t("People verify with ZKPassport: a zero-knowledge proof from their passport. The document stays on their phone.")}</p></span>
          </li>
        </ol>
        <p className={s.aboutNote}>{t("Real cUSDC, small caps, no independent audit yet.")}</p>
      </div>
    </aside>
  );
}

function GoldTick({ label }: { label: string }) {
  return (
    <span className={s.tick} role={label ? 'img' : undefined} aria-label={label || undefined} aria-hidden={label ? undefined : true}>
      <svg width="10" height="10" viewBox="0 0 12 12" aria-hidden><path d="M2.5 6.3l2.3 2.3L9.5 3.8" fill="none" stroke="#141900" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" /></svg>
    </span>
  );
}

function CapacityPill({ capacity, remaining }: { capacity: number; remaining: number | null }) {
  const t = useT();
  const taken = remaining === null ? null : Math.min(capacity, Math.max(0, capacity - remaining));
  return (
    <div
      className={s.capacity}
      data-testid="beta-capacity"
      aria-label={remaining === null ? t("Closed beta, {capacity} spots", { capacity }) : t("Closed beta, {remaining} of {capacity} spots left", { remaining, capacity })}
    >
      <span className="tabular-nums text-[#626554]">
        {remaining === null ? t("{capacity} spots", { capacity }) : <>{t("{0} of {capacity} left", { 0: <b className="text-[#141900]">{remaining}</b>, capacity })}</>}
      </span>
      {taken !== null && (
        <span className={s.capacityBar} aria-hidden><span style={{ width: `${Math.max(6, (taken / capacity) * 100)}%` }} /></span>
      )}
    </div>
  );
}

/**
 * Design 009 (wave 33): messages, calls and communities are open; private payments need an invitation.
 * The Ethereum sign-in sentence shows only while ETHEREUM_ACCESS_UNTIL has not passed (lib/beta/access-summary.ts).
 */
function AccessSummary() {
  const t = useT();
  const locale = useLocale();
  const eth = ethereumEntryNote();
  return (
    <div className="mt-6" data-testid="beta-access-summary">
      <p className="ld-label">{t("What needs an invitation")}</p>
      <div className="ld-card mt-2">
        {BETA_ACCESS_ROWS.map((r) => (
          <div key={r.label} className="ld-row">
            <span className="ld-row__text ld-body">{t(r.label)}</span>
            <LdStatus kind={r.kind}>{t(r.state)}</LdStatus>
          </div>
        ))}
      </div>
      <p className="ld-meta !mt-2" data-testid="beta-access-note">
        {eth ? `${t(eth.key, { date: formatAccessDate(eth.until, locale) })} ` : ''}{t(PAYMENTS_NOTE)}
      </p>
    </div>
  );
}

function Stepper({ current }: { current: number }) {
  const t = useT();
  return (
    <ol className={s.steps} aria-label={t("Steps")}>
      {STEPS.map((x, i) => {
        const done = i < current;
        const active = i === current;
        return (
          <li key={x.key} className={s.stepItem} aria-current={active ? 'step' : undefined} data-done={done ? 'true' : undefined}>
            <span className={s.stepMark} aria-hidden>
              {done ? <svg width="11" height="11" viewBox="0 0 12 12"><path d="M2.5 6.3l2.3 2.3L9.5 3.8" fill="none" stroke="#141900" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" /></svg> : i + 1}
            </span>
            <span className="truncate">{t(x.label)}</span>
          </li>
        );
      })}
    </ol>
  );
}

function Panel({ title, text, headingRef, children }: { title: string; text: string; headingRef: React.RefObject<HTMLHeadingElement | null>; children?: React.ReactNode }) {
  return (
    <section>
      <h2 ref={headingRef} tabIndex={-1} className={`text-[30px] leading-[1.08] outline-none ${s.display}`}>{title}</h2>
      <p className="mt-2 text-[15px] leading-relaxed text-[#4b4f3b]">{text}</p>
      {children}
    </section>
  );
}

function Notice({ status, agreed, onAgree }: { status: GateStatus; agreed: boolean; onAgree: (v: boolean) => void }) {
  const t = useT();
  return (
    <>
      <ul className={`${s.box} mt-4 max-h-[34vh] space-y-2 overflow-y-auto text-[13.5px] leading-relaxed text-[#4b4f3b]`}>
        {status.notice.text.map((line) => (
          <li key={line} className="flex gap-2.5"><span className="mt-[10px] h-px w-2 shrink-0 bg-[#93958a]" aria-hidden />{line}</li>
        ))}
      </ul>
      <p className="mt-2 text-[12px] text-[#626554]">{t("Technical notice {version}. Not legal terms.", { version: status.notice.version })}</p>
      <label className="mt-4 flex cursor-pointer items-start gap-3 select-none">
        <input type="checkbox" checked={agreed} onChange={(e) => onAgree(e.target.checked)} className="peer sr-only" />
        <span className={s.check} aria-hidden>
          <svg width="12" height="12" viewBox="0 0 12 12" className={agreed ? 'opacity-100' : 'opacity-0'}>
            <path d="M2.5 6.2l2.3 2.3L9.5 3.8" fill="none" stroke="#fff9f2" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
        <span className="text-[14px] leading-snug">{t("I have read the beta notice and I understand it.")}</span>
      </label>
    </>
  );
}

function ErrorLine({ text }: { text: string }) {
  return <p role="alert" className={s.error}>{text}</p>;
}

function Skeleton({ label }: { label: string }) {
  // Waiting is said in words: no shimmer, no spinner.
  return (
    <div className="py-6" role="status" aria-live="polite">
      <p className="text-[15px] text-[#4b4f3b]">{label}…</p>
    </div>
  );
}

function Granted({ onOpen }: { onOpen: () => void }) {
  const t = useT();
  return (
    <section className="flex flex-col items-center py-4 text-center" aria-live="polite">
      <div className={s.granted} aria-hidden>
        <span className={s.grantedInner}>
          <svg width="40" height="40" viewBox="0 0 76 76">
            <path d="M24 39l9.5 9.5L53 29" fill="none" stroke="#141900" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" className={s.successCheck} />
          </svg>
        </span>
      </div>
      <h1 className={`mt-5 text-[36px] leading-[1.05] ${s.display}`}>{t("Access granted")}</h1>
      <p className="mt-2 max-w-[340px] text-[15px] leading-relaxed text-[#4b4f3b]">
        {t("cUSDC is unlocked for this wallet. It appears in your private wallet at its next refresh.")}
      </p>
      <div className="mt-6 h-[3px] w-40 overflow-hidden rounded-full bg-[#e8e8e6]" aria-hidden>
        <span className={s.redirectBar} />
      </div>
      <button type="button" className={`${primary} mt-6`} onClick={onOpen}>{t("Open Ledger Chat")}</button>
    </section>
  );
}

/** What the page says about a request for a place, by its state. */
function requestNoteFor(state: string | undefined): string {
  if (state === 'approved') return 'Your request was approved. Go back and continue: you join without a code.';
  if (state === 'declined') return 'This request was not approved. You can still join with an invitation code.';
  return 'Request sent. If a place is approved for this wallet, open ledgerchat.org/beta with it again: you will join without a code.';
}
