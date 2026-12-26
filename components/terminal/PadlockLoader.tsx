'use client';

import { initErrorKind } from '@/lib/chat/init-errors';
import React from 'react';
import s from './PadlockLoader.module.css';
import { SignaturePreview } from '@/components/auth/SignaturePreview';
import { detectConnectedMobileWallet, openMobileWalletApp, isMobileDevice } from '@/lib/wallet/mobileWallet';
import { safeNativeWalletLink } from '@/lib/auth/wallet-links';
import { hasPasskeySession } from '@/lib/g8/passkeyAccount';
import { getSelfLink } from '@/lib/link/channel';

/**
 * Who signs for this browser (29 Nov 2026): the passkey (accounts opened with ZKPassport, Face ID),
 * the phone (a linked computer: the phone approves with Face ID), or a browser wallet (accounts made
 * before ZKPassport). Only the last one may ever say "wallet" on screen.
 */
type Signer = 'passkey' | 'phone' | 'wallet';
function useSigner(): Signer {
  const [v, setV] = React.useState<Signer>('passkey');
  React.useEffect(() => {
    setV(getSelfLink() ? 'phone' : hasPasskeySession() ? 'passkey' : 'wallet');
  }, []);
  return v;
}
import type { WalletOpenLink } from '@/lib/auth/wc-sign-request';
import { useT } from '@/lib/i18n/client';

/** Opens the wallet on this exact request, from the tap. An app scheme or https only. */
function openSignLink(link: WalletOpenLink | null | undefined): boolean {
  if (!link || typeof window === 'undefined') return false;
  if (link.target === '_self' && safeNativeWalletLink(link.href)) {
    window.location.href = link.href;
    return true;
  }
  if (link.target === '_blank' && /^https:\/\/[^\s"'<>`]+$/.test(link.href)) {
    window.open(link.href, '_blank', 'noopener,noreferrer');
    return true;
  }
  return false;
}

/**
 * PadlockLoader: the screen Ledger Chat shows before the encrypted channel is open. The name is
 * kept so LedgerChatV2 does not change.
 *
 * Design (21 November 2026): a session panel, not a splash. The company mark sits small in a
 * lockup with the product name; under it a three-part rule shows how far the session has opened,
 * and a ledger of three rows names each real step (wallet, device key, inbox) with its state in
 * monospace. No spinning emblem, no illustration: the screen reads like the sign-in of a system a
 * security team would deploy. Motion is one sliding segment in the active part of the rule, off
 * under prefers-reduced-motion.
 *
 * Copy rules: the status names what is actually happening, never a made up stage, and nothing
 * here claims more than the product does. "End to end encrypted" alone would overstate it while
 * the fallback path exists, so the text says where decryption happens instead.
 */

interface PadlockLoaderProps {
  isInitializing: boolean;
  isWaitingForSignature: boolean;
  initError: string;
  onActivate: () => void;
  onClearAndRetry: () => void;
  onReconnect: () => void;
  onRefreshSession: () => void;
  onClearError: () => void;
  /** Ends the app session and the wallet connector, then lands on /connect. */
  onSignOut: () => void;
  /** The copy of the messages could not be put in order several times: offer to start again without it. */
  canStartAgain?: boolean;
  /** While the person reads what that means, nothing is tried again under their finger. */
  onHoldRetry?: (hold: boolean) => void;
  connectorName?: string;
  /** Phone over WalletConnect: the link to this request once the relay has it (null: not yet). */
  signLink?: WalletOpenLink | null;
  /** The exact text the wallet is asked to sign, when it is readable; shown field by field. */
  signText?: string | null;
}

/** The app session exists but no usable wallet signer: offer reconnect or sign out, never a local wipe. */
/** Kept for callers outside the chat: true for an error whose remedy is the wallet (lib/chat/init-errors.ts). */
export function isWalletInitError(initError: string, translate?: (s: string) => string): boolean {
  return initErrorKind(initError, translate) === 'wallet';
}

type Step = 'done' | 'active' | 'todo';

/** The lockup: the Ledger Chat logo (Dialogue, 3 Dec 2026), small, beside the product name. */
function Lockup() {
  const tr = useT();
  return (
    <div className={s.lockup}>
      <span className={s.mark} aria-hidden="true">
        <img src="/boot-mark.webp" alt="" width={28} height={28} draggable={false} />
      </span>
      <span className={s.product}>{tr("Ledger Chat")}</span>
    </div>
  );
}

/** Three parts, one per step: filled when done, a sliding segment while active, a hairline before. */
function Rule({ steps, tone }: { steps: Step[]; tone?: 'error' }) {
  return (
    <div className={`${s.rule} ${tone === 'error' ? s.ruleError : ''}`} aria-hidden="true">
      {steps.map((st, i) => <span key={i} className={`${s.part} ${s[st]}`} />)}
    </div>
  );
}

function Ledger({ rows }: { rows: { label: string; value: string; state: Step }[] }) {
  return (
    <dl className={s.ledger}>
      {rows.map((r) => (
        <div key={r.label} className={`${s.row} ${s[r.state]}`} aria-current={r.state === 'active' ? 'step' : undefined}>
          <dt>{r.label}</dt>
          <dd>
            <span className={s.state} aria-hidden="true" />
            {r.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

const SPEC = [
  { label: 'Encryption', value: 'MLS (RFC 9420) over XMTP' },
  { label: 'Signature', value: 'Free. It only opens your messages' },
  { label: 'Custody', value: 'Non-custodial' },
];


/** Escape when the wallet never answers the signature request: after 60 s, retry or sign out. */
function SignatureEscapeHatch({ onRetry, onSignOut, signer }: { onRetry: () => void; onSignOut: () => void; signer: Signer }) {
  const tr = useT();
  const [secs, setSecs] = React.useState(60);
  React.useEffect(() => {
    const id = setInterval(() => setSecs((v) => (v <= 1 ? (clearInterval(id), 0) : v - 1)), 1000);
    return () => clearInterval(id);
  }, []);
  return (
    <div className={s.escapeHatch} aria-live="polite">
      {secs > 0 ? (
        <p className={s.escapeHint}>{signer === 'wallet' ? tr('Wallet not responding? Cancel in {n} s.', { n: secs }) : tr('No answer? Cancel in {n} s.', { n: secs })}</p>
      ) : (
        <>
          <p className={s.escapeHint}>{signer === 'wallet' ? tr("Your wallet didn't respond. You can cancel and try again, or sign out.") : signer === 'phone' ? tr("Your phone didn't answer. Open Ledger Chat on your phone, or cancel and try again.") : tr("Face ID was not completed. You can cancel and try again, or sign out.")}</p>
          <div className={s.escapeActions}>
            <button type="button" className={s.secondary} onClick={onRetry}>{tr('Cancel and try again')}</button>
            <button type="button" className={s.quiet} onClick={onSignOut}>{tr('Sign out')}</button>
          </div>
        </>
      )}
    </div>
  );
}

export function PadlockLoader({
  isInitializing,
  isWaitingForSignature,
  initError,
  onActivate,
  onClearAndRetry,
  onReconnect,
  onRefreshSession,
  onClearError,
  onSignOut,
  canStartAgain = false,
  onHoldRetry,
  connectorName,
  signLink,
  signText,
}: PadlockLoaderProps) {
  const tr = useT();
  const walletInfo = detectConnectedMobileWallet(connectorName);
  const signer = useSigner();

  // No automatic open: switching to the wallet before the request reaches the relay leaves the wallet
  // with nothing to show (iPhone suspends the tab mid-publish), and Android Chrome blocks an open that
  // is not a tap. The person taps the button below once the request has been sent.
  // If the relay never confirms (old wallet, slow network), the button opens the wallet anyway after 8 s.
  const [waitedLong, setWaitedLong] = React.useState(false);
  React.useEffect(() => {
    setWaitedLong(false);
    if (signLink !== null) return;
    const t = setTimeout(() => setWaitedLong(true), 8000);
    return () => clearTimeout(t);
  }, [signLink]);
  const preparing = signLink === null && !waitedLong;
  const walletName = walletInfo.name && !/^wallet( app)?$/i.test(walletInfo.name) ? walletInfo.name : 'your wallet';

  // V37: the kind is found in the reader's language too (lib/chat/init-errors.ts).
  const kind = initErrorKind(initError, tr);
  const isLimitError = kind === 'limit';
  const isWalletError = kind === 'wallet';

  const state: 'idle' | 'working' | 'error' = initError ? 'error' : isInitializing ? 'working' : 'idle';

  const [asking, setAsking] = React.useState(false);
  const mending = state === 'error' && kind === 'mending';
  React.useEffect(() => { if (!mending) setAsking(false); }, [mending]);
  React.useEffect(() => { onHoldRetry?.(mending && asking); }, [mending, asking, onHoldRetry]);

  // One signature request per tap: a double tap must not open two wallet prompts (a second prompt
  // races the first and is the classic way this flow gets stuck). Re-armed whenever we return to idle.
  const armed = React.useRef(true);
  React.useEffect(() => {
    if (state === 'idle') armed.current = true;
  }, [state]);
  const activate = React.useCallback(() => {
    if (!armed.current) return;
    armed.current = false;
    onActivate();
  }, [onActivate]);

  const signed = !isWaitingForSignature;
  const steps: Step[] = state === 'working'
    ? ['done', signed ? 'done' : 'active', signed ? 'active' : 'todo']
    : state === 'error' ? ['done', 'done', 'todo'] : ['todo', 'todo', 'todo'];

  return (
    <div className={s.root}>
      <section className={s.panel} aria-labelledby="hl-session-title">
        <Lockup />
        <Rule steps={steps} tone={state === 'error' && kind !== 'busy' && kind !== 'mending' ? 'error' : undefined} />

        {state === 'error' && (
          <div key="error" className={s.fade} role="alert">
            <p className={s.kicker}>{kind === 'busy' || kind === 'mending' ? tr("Waiting") : tr("Session not opened")}</p>
            <h1 id="hl-session-title" className={s.title}>{kind === 'busy' ? tr("Ledger Chat is open in another tab") : tr("We could not open your channel")}</h1>
            <p className={s.errorText}>{initError}</p>
            <div className={s.actions}>
              {isLimitError ? (
                <>
                  <button type="button" className={s.primary} onClick={onClearAndRetry}>
                    {tr("Clear this device and retry")}
                  </button>
                  <button
                    type="button"
                    className={s.secondary}
                    onClick={() => {
                      onClearError();
                      onActivate();
                    }}
                  >
                    {tr("Retry without clearing")}
                  </button>
                </>
              ) : isWalletError ? (
                <>
                  {signer === 'wallet' ? (
                    <button type="button" className={s.primary} onClick={onReconnect}>
                      {tr("Reconnect wallet")}
                    </button>
                  ) : null}
                  <button type="button" className={s.secondary} onClick={onRefreshSession}>
                    {tr("Refresh session")}
                  </button>
                  {/* Was "Sign in with new wallet", which wiped this device's message database instead. */}
                  <button type="button" className={s.quiet} onClick={onSignOut}>
                    {tr("Sign out and connect again")}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className={s.primary}
                  onClick={() => {
                    onClearError();
                    onActivate();
                  }}
                >
                  {tr("Try again")}
                </button>
              )}
              {mending && canStartAgain && !asking ? (
                <button type="button" className={s.quiet} onClick={() => setAsking(true)}>
                  {tr("Start again without these messages")}
                </button>
              ) : null}
            </div>
            {mending && canStartAgain && asking ? (
              <>
                <p className={s.errorText}>{tr("This deletes the message database of this browser, for every account used in it, and cannot be undone. The people you wrote to and your other devices keep their messages.")}</p>
                <div className={s.actions}>
                  <button type="button" className={s.secondary} onClick={onClearAndRetry}>{tr("Clear this device and retry")}</button>
                  <button type="button" className={s.quiet} onClick={() => setAsking(false)}>{tr("Cancel")}</button>
                </div>
              </>
            ) : null}
          </div>
        )}

        {state === 'working' && (
          <div key="work" className={s.fade} aria-live="polite" aria-busy="true">
            <p className={s.kicker}>{isWaitingForSignature ? tr("Unlock this device") : tr("Opening your channel")}</p>
            <h1 id="hl-session-title" className={s.title}>
              {!isWaitingForSignature ? tr("Decrypting your inbox on this device")
                : signer === 'passkey' ? tr("Confirm with Face ID")
                : signer === 'phone' ? tr("Approve on your phone")
                : tr("Approve the signature in your wallet")}
            </h1>
            <Ledger
              rows={[
                signer === 'wallet'
                  ? { label: tr("Wallet"), value: walletInfo.name && !/^wallet( app)?$/i.test(walletInfo.name) ? tr("{name}, connected", { name: walletInfo.name }) : tr("Connected"), state: 'done' }
                  : { label: tr("Account"), value: signer === 'phone' ? tr("Linked to your phone") : tr("Opens with your passkey"), state: 'done' },
                { label: tr("Device key"), value: isWaitingForSignature ? tr("Signature requested") : tr("Unlocked"), state: isWaitingForSignature ? 'active' : 'done' },
                { label: tr("Encrypted inbox"), value: isWaitingForSignature ? tr("Waiting") : tr("Opening on this device"), state: isWaitingForSignature ? 'todo' : 'active' },
              ]}
            />
            {isWaitingForSignature && signer === 'phone' ? (
              <p className={s.lede}>{tr("Open Ledger Chat on your phone: it asks for Face ID to approve this computer.")}</p>
            ) : null}
            {isWaitingForSignature && signer === 'wallet' && isMobileDevice() && (
              <button
                type="button"
                className={`${s.primary} ${s.wide}`}
                disabled={preparing}
                aria-busy={preparing}
                onClick={() => { if (!openSignLink(signLink)) openMobileWalletApp(connectorName); }}
              >
                {preparing ? tr("Sending the request to your wallet…") : tr("Open {walletName} to approve", { walletName })}
              </button>
            )}
            {isWaitingForSignature && signText ? <SignaturePreview text={signText} kind="unlock" /> : null}
            {isWaitingForSignature && signer === 'wallet' && (
              <p className={s.guard}>{tr("The request is free and sends no transaction. Your wallet should name {0}; never sign this message on any other site.", { 0: <strong>{tr("ledgerchat.org")}</strong> })}</p>
            )}
            {isWaitingForSignature && <SignatureEscapeHatch signer={signer} onRetry={() => { onClearError(); onActivate(); }} onSignOut={onSignOut} />}
            <span className={s.srOnly} role="progressbar" aria-label={isWaitingForSignature ? (signer === 'wallet' ? tr("Waiting for your wallet") : tr("Waiting for your confirmation")) : tr("Opening your encrypted inbox")} />
          </div>
        )}

        {state === 'idle' && (
          <div key="idle" className={s.fade}>
            <p className={s.kicker}>{tr("Secure session")}</p>
            <h1 id="hl-session-title" className={s.title}>{tr("Your messages are decrypted only on this device")}</h1>
            <p className={s.lede}>{signer === 'wallet' ? tr("Unlocking this device takes one signature from your wallet. Nothing is sent to the chain.")
              : signer === 'phone' ? tr("Unlocking this computer takes one approval on your phone, with Face ID. Nothing is sent to the chain.")
              : tr("Unlocking this device takes one Face ID check. Nothing is sent to the chain.")}</p>
            <div className={s.actions}>
              <button type="button" className={`${s.primary} ${s.cta}`} onClick={activate}>
                {tr("Enter Ledger Chat")}
                <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true"><path d="M4 10h11M11 5.5 15.5 10 11 14.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
              </button>
            </div>
            <dl className={s.spec}>
              {SPEC.map((p) => (
                <div key={p.label}>
                  <dt>{tr(p.label)}</dt>
                  <dd>{tr(p.value)}</dd>
                </div>
              ))}
            </dl>
          </div>
        )}
      </section>
      <p className={s.domain}>
        <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="M4.5 7V5.2a3.5 3.5 0 0 1 7 0V7M3.5 7h9v6.5h-9z" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" /></svg>
        {tr("Check that the address bar reads ledgerchat.org")}
      </p>
    </div>
  );
}

export default PadlockLoader;
