"use client";

import { LanguagePicker } from '@/components/i18n/LanguagePicker';
import { SignaturePreview } from "@/components/auth/SignaturePreview";

import React from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Fingerprint,
  ChevronRight,
  CircleAlert,
  CircleCheck,
  Check,
  KeyRound,
  LoaderCircle,
  Lock,
  QrCode,
  RefreshCw,
  ScanQrCode,
  Wallet,
  ScanFace,
} from "lucide-react";
import { BuiltOnAztec } from "@/components/brand/AztecWordmark";
import { HLLogo } from "@/components/shared/HLLogo";
import { LivePhone } from "@/components/landing/v2/PhoneShowcase";
import { GoldSeal } from "@/components/personhood/IdentityCard";
import s from "./ConnectView.module.css";
import { safeNativeWalletLink, safeWalletHref } from "@/lib/auth/wallet-links";
import { openMobileWalletApp, detectConnectedMobileWallet, METAMASK_DAPP_URL, metamaskOpenHref, phonePlatform, type PhonePlatform } from "@/lib/wallet/mobileWallet";
import { useT } from '@/lib/i18n/client';
import { useMoneyInApp } from '@/components/edition/useMoneyInApp';
import { INDEPENDENCE_NOTICE } from '@/lib/brand/notice';
import { chatWithoutDocument } from "@/lib/access/chat-without-document";

/**
 * ConnectView — the presentational half of /connect.
 *
 * Every decision about wallets, signatures and sessions lives in
 * components/landing/ConnectPage.tsx. This file only draws the state it is
 * handed, which is what lets each state be rendered and checked on its own.
 */

export type ConnectStage = "choose" | "human_check" | "qr" | "connecting" | "signing" | "failed" | "done" | "verify";

export interface WalletOption {
  id: string;
  name: string;
  hint: string;
  /** Empty: no verified logo in /public/wallets, a generic wallet icon is shown instead of another brand's. */
  logo: string;
}

export interface ConnectViewProps {
  stage: ConnectStage;
  isMobile: boolean;
  wallets: WalletOption[];
  pendingWallet?: { name: string; logo?: string | null } | null;
  /** 1 wallet connected, 2 waiting for signature, 3 opening the session. */
  signStep?: 1 | 2 | 3;
  errorMessage?: string | null;
  /** The wallet's own error text, shown under "Details" so a failure on a phone can be reported exactly. */
  errorDetail?: string | null;
  mobileDeepLink?: string | null;
  /**
   * iPhone: the link to this signature request in the connected wallet (lib/auth/wc-sign-request.ts),
   * and whether the relay has the request yet. False keeps "Open … to sign" waiting.
   */
  signLink?: { href: string; target: "_self" | "_blank" } | null;
  signReady?: boolean;
  /** The exact sign-in message the wallet is asked to sign (EIP-4361), shown field by field. */
  signPreview?: string | null;
  /** The rendered QR code, supplied by the container. */
  qr?: React.ReactNode;
  qrPin?: string | null;
  qrExpired?: boolean;

  onWallet: (id: string) => void;
  onOtherWallets: () => void;
  /** False on a phone, where the one wallet button already opens the full wallet list. */
  showOtherWallets?: boolean;
  /**
   * Phone browser that is not a wallet browser (Safari, Chrome). Shows the MetaMask dapp link.
   * The link is a tap. Nothing navigates there by itself.
   */
  externalMobile?: boolean;
  onPhone: () => void;
  onBack: () => void;
  onRetry: () => void;
  onDisconnect: () => void;
  onCancelPending: () => void;
  onRefreshQr: () => void;
  onLinkDevice?: () => void;
  /** G8 passkey account (NEXT_PUBLIC_PASSKEY_ACCOUNTS): sign in or create, no wallet. */
  onPasskey?: (mode: 'signin' | 'create') => void;
  passkeyBusy?: boolean;
  /** Chat first, document later (lib/access/chat-without-document.ts, off by default). */
  chatFirst?: boolean;
  /** Safari made the passkey and needs one more tap to open it. */
  secondTouch?: boolean;
  /** Forgets the passkey that was just created and not used, and shows the first screen again. */
  onStartOver?: () => void;
  /** An account was opened with a passkey on this device before (lib/g8/passkeySession.ts). */
  accountHere?: boolean;
  /** The person asked for their account and no passkey answered. */
  signinMiss?: boolean;
  /** The last try to create an account ended without one. */
  createMiss?: boolean;
  /** Opens "Other ways in" by itself: a ZKPassport check is under way, or this device has to be added. */
  waysOpen?: boolean;
  /** This page is on the second domain (lib/auth/site-domains.ts): the backup passkey opens the account, no document. */
  backupSite?: boolean;
  /** G8 HumanGate card (NEXT_PUBLIC_HUMAN_GATE), shown in place of the choices until it passes. */
  humanGate?: React.ReactNode;
  /** The ZKPassport step, shown in /connect for a signed-in account that has not verified (29 Nov 2026). */
  verifyPanel?: React.ReactNode;
  /** /connect?wallet=1 only: the wallet sign-in for accounts made before ZKPassport. Never shown otherwise. */
  showLegacyWallets?: boolean;
  /** Until its end date, an Ethereum wallet opens its own private wallet without ZKPassport (lib/access/ethereum-wallet.ts). */
  ethereumAccess?: boolean;
  /** R6, option B: after 31 Dec 2026 the Ethereum entry only opens the private wallet, to take money out. */
  ethereumExits?: boolean;
  /** Phone: open the account that is open on the computer, by scanning its code (components/link/PhoneLinkScanner). */
  onScanComputer?: () => void;
  /**
   * "Create a passkey on this device" (8 Dec 2026), right under the ZKPassport step: the account is open on
   * another phone or computer, which shows a code in Settings → Linked devices; scanning it here creates this
   * device's own passkey for the same account (components/connect/AddThisDevice.tsx, invite mode).
   */
  onAddDevice?: () => void;
}

/** What everyone else sees of a verified person: the name with the gold seal (example, not a real person). */
function VerifiedChip() {
  const t = useT();
  return (
    <div className={s.verifiedChip} aria-hidden="true">
      <GoldSeal size={34} />
      <span className={s.verifiedText}>
        <span className={s.verifiedName}>Alex M.</span>
        <span className={s.verifiedSub}>{t("Verified human · ZKPassport")}</span>
      </span>
    </div>
  );
}

// 29 Nov 2026: sign-in is ZKPassport + a passkey, no wallet to sign with (docs/ACCOUNT_MODEL.md).
const FACTS: Array<{ icon: typeof ScanFace; title: string; text: string; gold?: boolean }> = [
  {
    icon: ScanFace,
    gold: true,
    title: "One person, one account",
    text: "You sign in by scanning your passport or ID card with the ZKPassport app. Ledger Chat receives a proof, not a copy of your document, and keeps only your given name and surname initial for your gold tick.",
  },
  {
    icon: KeyRound,
    title: "Face ID opens your account",
    text: "After the scan, a passkey on this device (Face ID, Touch ID or Windows Hello) opens your account. Signing in is free and nothing is written to the blockchain.",
  },
  {
    icon: Lock,
    title: "Encrypted on your device",
    text: "Direct messages are end-to-end encrypted with XMTP before they leave your browser. Ledger Chat cannot read them.",
  },
];

// 18 Dec 2026: chat first (lib/access/chat-without-document.ts). The passkey opens the account; ZKPassport is the
// optional step for the gold tick and private payments. The facts follow the build switch, never a rule it does not apply.
const FACTS_CHAT_FIRST: typeof FACTS = [
  {
    icon: KeyRound,
    title: "A passkey opens your account",
    text: "Face ID, Touch ID or Windows Hello on this device. No phone number, no password, and nothing is written to the blockchain.",
  },
  {
    icon: ScanFace,
    gold: true,
    title: "ZKPassport, when you want it",
    text: "Scan your passport or ID card with the ZKPassport app to get the gold tick and send private payments. Ledger Chat receives a proof, not a copy of your document.",
  },
  FACTS[2],
];

function Facts() {
  const t = useT();
  return (
    <ul className={s.facts}>
      {(chatWithoutDocument() ? FACTS_CHAT_FIRST : FACTS).map(({ icon: Icon, title, text, gold }) => (
        <li key={title} className={s.fact}>
          <span className={gold ? `${s.factIcon} ${s.factIconGold}` : s.factIcon} aria-hidden="true">
            {gold ? <GoldSeal size={30} /> : <Icon size={18} strokeWidth={1.75} />}
          </span>
          <div>
            <p className={s.factTitle}>{t(title)}</p>
            <p className={s.factText}>{t(text)}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}

function FooterLinks() {
  const t = useT();
  return (
    <nav className={s.links} aria-label={t("Legal")}>
      <Link href="/docs/whitepaper">{t("Whitepaper")}</Link>
      <Link href="/docs/terms">{t("Terms of Service")}</Link>
      <Link href="/docs/privacy">{t("Privacy Policy")}</Link>
      <Link href="/docs/overview">{t("Help")}</Link>
    </nav>
  );
}

function Option({
  logo,
  icon: Icon,
  name,
  hint,
  onClick,
  disabled,
}: {
  logo?: string;
  icon?: React.ComponentType<{ size?: number; strokeWidth?: number }>;
  name: string;
  hint: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button type="button" className={s.option} onClick={onClick} disabled={disabled}>
      <span className={s.optionLogo} aria-hidden="true">
        {logo ? <img src={logo} alt="" /> : Icon ? <Icon size={18} strokeWidth={1.75} /> : null}
      </span>
      <span className={s.optionText}>
        <span className={s.optionName}>{name}</span>
        <span className={s.optionHint}>{hint}</span>
      </span>
      <ChevronRight size={18} strokeWidth={1.75} className={s.optionArrow} aria-hidden="true" />
    </button>
  );
}

/* ── Stages ─────────────────────────────────────────────────────────────── */

export function MetaMaskDappLink() {
  const t = useT();
  // A plain link, followed only on a tap. Platform from the user agent at render time.
  const [platform, setPlatform] = React.useState<PhonePlatform>("other");
  React.useEffect(() => {
    if (typeof navigator !== "undefined") setPlatform(phonePlatform(navigator.userAgent || "", navigator.maxTouchPoints || 0));
  }, []);
  const href = metamaskOpenHref(platform);
  const install = safeWalletHref(METAMASK_DAPP_URL);
  return (
    <div className={s.metamaskCta}>
      <a href={href} className={`${s.btn} ${s.btnPrimary}`} data-testid="open-in-metamask">
        {t("Open in MetaMask")}
      </a>
      <p className={s.metamaskHint}>{t("This opens the MetaMask app with Ledger Chat inside it. Sign the Ledger Chat message there for ledgerchat.org.{value}{value2}", { value: platform === "ios" ? t(" If your iPhone asks “Open in MetaMask?”, tap Open.") : "", value2: install ? (
          <>
            {t("{value}No MetaMask on this phone? {0}.", { value: " ", 0: <a href={install} className={s.inlineLink}>{t("Get MetaMask")}</a> })}</>
        ) : null })}
      </p>
    </div>
  );
}

/** How to enter (G8 Level 2, docs/PERSONHOOD.md): every account passes ZKPassport once, at /verify. */
function PersonhoodGuide() {
  const t = useT();
  const items: Array<[string, string]> = [
    [t("Install ZKPassport"), t("Free on iPhone and Android. Add your passport or ID card: the app reads its chip.")],
    [t("Create or open your account"), t("With Face ID or your fingerprint (a passkey). No wallet and no password.")],
    [t("Verify with ZKPassport"), t("Scan the code we show you and confirm with your face. Each person can hold one account.")],
  ];
  return (
    <section className={s.phGuide} aria-labelledby="ph-guide-title">
      <p id="ph-guide-title" className={s.phGuideTitle}>{t("How to enter, in three steps")}</p>
      <ol className={s.phGuideList}>
        {items.map(([title, text], i) => (
          <li key={title}>
            <span className={s.phNum} aria-hidden="true">{i + 1}</span>
            <span className={s.phText}><b>{title}</b><span>{text}</span></span>
          </li>
        ))}
      </ol>
      <a href="https://zkpassport.id" target="_blank" rel="noopener noreferrer" className={s.phGuideLink}>{t("Get the ZKPassport app")}</a>
    </section>
  );
}

/** The same sign-in without ?wallet=1, going to the same page after it. */
function passkeyWayIn(): string {
  if (typeof window === "undefined") return "/connect";
  const q = new URLSearchParams(window.location.search);
  q.delete("wallet");
  return "/connect" + (String(q) ? "?" + q : "");
}

/** /connect?wallet=1: while the Ethereum access is open, and after it only for the private wallet (lib/access/ethereum-wallet.ts). */
function EthereumEntry(p: ConnectViewProps) {
  const t = useT();
  const exits = !p.ethereumAccess && !!p.ethereumExits;
  // /wallet sends here whoever is signed out, and most accounts open with a passkey: signing with a wallet would open another, empty one.
  const chat = chatWithoutDocument();
  return (
    <>
      <a href={chat ? passkeyWayIn() : "/connect"} className={s.back} data-testid="passkey-way-in">
        <ArrowLeft size={16} strokeWidth={1.75} aria-hidden="true" />
        {chat ? t("My account opens with a passkey") : t("Sign in with ZKPassport")}
      </a>
      <h1 className={s.title}>{exits && !chatWithoutDocument() ? t("Take out your money with your Ethereum wallet") : t("Enter with your Ethereum wallet")}</h1>
      <p className={s.subtitle}>{chatWithoutDocument()
        ? t("Opens your chat and your private wallet. Your account shows no verified seal until you verify with ZKPassport.")
        : exits
        ? t("Entering without verifying ended on 31 December. Your private wallet still opens, only so you can take out what is yours. The chat needs ZKPassport.")
        : t("Opens all of Ledger Chat until 31 December, without verifying. Your account shows no verified seal. This way in is temporary.")}</p>
      <p className={s.zkHint}>{t("Use the same wallet account as before: your private wallet is made from its signature.")}</p>
      {p.isMobile && p.externalMobile ? <p className={s.zkHint}>{t("On a phone, the simplest way is the browser inside your wallet app: open ledgerchat.org/wallet there.")}</p> : null}
      <div className={s.options}>
        {p.wallets.map((w) => (
          <Option key={w.id} logo={w.logo || undefined} icon={Wallet} name={t(w.name)} hint={t(w.hint)} onClick={() => p.onWallet(w.id)} />
        ))}
        {p.showOtherWallets !== false && (
          <Option icon={Wallet} name={t("Other wallets")} hint={t("Connect with WalletConnect")} onClick={p.onOtherWallets} />
        )}
      </div>
      <p className={s.legal}>{t("By continuing you confirm you are at least 16 years old and agree to the{value}{0}, the {1} and the{value2}{2}.", { value: " ", 0: <Link href="/docs/terms">{t("Terms of Service")}</Link>, 1: <Link href="/docs/community-guidelines">{t("Community Guidelines")}</Link>, value2: " ", 2: <Link href="/docs/privacy">{t("Privacy Policy")}</Link> })}</p>
      <p className={s.legal} data-testid="independence-notice">{t(INDEPENDENCE_NOTICE)}</p>
    </>
  );
}

/**
 * 22 Dec 2026 (prompt v8, phase C): two buttons and one link. Someone who arrives for the first time
 * decides one thing: create an account or open the one they have. On a device where an account was
 * opened before, opening it comes first, so nobody ends with two accounts by habit. Everything else
 * (another device, ZKPassport, an Ethereum wallet) waits under "Other ways in", closed, and opens by
 * itself only when one of those is under way.
 */
function ChatFirst(p: ConnectViewProps) {
  const t = useT();
  const create = { mode: "create" as const, label: p.accountHere ? t("Create another account") : t("Create my account") };
  const open = { mode: "signin" as const, label: p.accountHere ? t("Open my account") : t("I already have an account") };
  const [first, second] = p.accountHere ? [open, create] : [create, open];
  return (
    <div className={s.chatFirst}>
      <h1 className={s.title}>{t("Sign in to Ledger Chat")}</h1>
      <p className={s.subtitle}>{t("With Face ID, your fingerprint or your screen lock. No phone number and no document.")}</p>

      <div className={s.start} data-testid="chat-first">
        <button type="button" className={s.zkPrimary} onClick={() => p.onPasskey?.(p.secondTouch ? "create" : first.mode)} disabled={p.passkeyBusy}>
          <KeyRound size={18} strokeWidth={1.9} aria-hidden="true" />
          {p.secondTouch ? t("One more touch: confirm with Face ID") : first.label}
        </button>
        {p.secondTouch ? (
          <>
            <p className={s.startHint} role="status">{t("Your passkey is created. Confirm once more to open your account with it.")}</p>
            {p.onStartOver ? <button type="button" className={s.btnText} onClick={p.onStartOver} disabled={p.passkeyBusy}>{t("Start over")}</button> : null}
          </>
        ) : (
          <button type="button" className={s.zkSecondary} onClick={() => p.onPasskey?.(second.mode)} disabled={p.passkeyBusy}>{second.label}</button>
        )}
        {p.signinMiss && !p.secondTouch ? (
          <div role="alert" className={s.miss} data-testid="signin-miss">
            <p>{t("No account was opened. If yours is open on another phone or computer, add this device with its code. If it is your first time, create your account.")}</p>
            {p.onAddDevice ? <button type="button" className={s.zkSecondary} onClick={p.onAddDevice} disabled={p.passkeyBusy}>{t("Add this device with a code")}</button> : null}
          </div>
        ) : null}
        {p.createMiss && !p.secondTouch ? (
          <div role="alert" className={s.miss} data-testid="create-miss">
            <p>{t("Your account was not created. If you closed the window, tap the button again.")}</p>
            <p>{t("If it fails every time, this device needs a screen lock (a PIN, a pattern, a fingerprint or your face) and, on Android, a Google account. Add them in the settings of the device and come back.")}</p>
          </div>
        ) : null}
        {p.backupSite ? (
          <div className={s.options}>
            <Option icon={KeyRound} name={t("Open my account with its backup passkey")} hint={t("The one you created in Settings → Linked devices on ledgerchat.org. Same account, same balances.")} onClick={() => p.onPasskey?.("signin")} disabled={p.passkeyBusy} />
          </div>
        ) : null}
      </div>

      <details className={s.ways} open={p.waysOpen || undefined} data-testid="other-ways">
        <summary>{t("Other ways in")}</summary>
        <div className={s.waysBody}>
          <div className={s.options}>
            {p.isMobile ? (
              p.onScanComputer ? (
                <Option icon={QrCode} name={t("Scan the code from your computer")} hint={t("Already signed in on your computer? Open Settings → Linked devices there and scan the code to open the same account here")} onClick={p.onScanComputer} />
              ) : null
            ) : (
              <Option icon={QrCode} name={t("Use your phone")} hint={t("Already signed in on your phone? Scan a code with it to open the same account here")} onClick={p.onPhone} />
            )}
            {p.onAddDevice ? (
              <Option icon={KeyRound} name={t("Create a passkey on this device")} hint={t("Your account is already open on another phone or computer? Show its code in Settings → Linked devices, scan it here and confirm there. Same account, same balances.")} onClick={p.onAddDevice} disabled={p.passkeyBusy} />
            ) : null}
            {/* The chat needs no document here, so the date of lib/access/ethereum-wallet.ts closes nothing: same words before and after it. */}
            {p.ethereumAccess || p.ethereumExits ? (
              <Option icon={Wallet} name={t("Enter with an Ethereum wallet")} hint={t("For accounts opened with a wallet: your chat and your private wallet")} onClick={() => window.location.assign("/connect?wallet=1")} />
            ) : null}
          </div>
          {p.showLegacyWallets ? (
            <details className={s.walletMore}>
              <summary>{t("My older account is a wallet")}</summary>
              <p className={s.zkHint}>{t("Only for accounts created with a wallet before ZKPassport. After signing in you still verify with ZKPassport, and your balances stay where they are.")}</p>
              {p.isMobile && p.externalMobile ? <MetaMaskDappLink /> : null}
              <div className={s.options}>
                {p.wallets.map((w) => (
                  <Option key={w.id} logo={w.logo || undefined} icon={Wallet} name={w.name} hint={t(w.hint)} onClick={() => p.onWallet(w.id)} />
                ))}
                {p.showOtherWallets !== false && (
                  <Option icon={Wallet} name={t("Other wallets")} hint={p.isMobile ? t("Choose any wallet app on this phone") : t("Connect with WalletConnect")} onClick={p.onOtherWallets} />
                )}
              </div>
            </details>
          ) : null}
          <section className={s.zkSlot} aria-labelledby="connect-zk-title">
            <p id="connect-zk-title" className={s.sectionLabel}>{t("Verify with ZKPassport")}</p>
            <p className={s.sectionText}>
              {t("Optional. It adds the gold tick and lets you send private payments. Already verified? Sign in here.")}{" "}
              <a href="https://zkpassport.id" target="_blank" rel="noopener noreferrer" className={s.inlineLink}>{t("Get the ZKPassport app")}</a>
            </p>
            {p.verifyPanel}
          </section>
        </div>
      </details>

      <div className={s.legalBlock}>
        <p className={s.legal}>{t("By continuing you confirm you are at least 16 years old and agree to the{value}{0}, the {1} and the{value2}{2}.", { value: " ", 0: <Link href="/docs/terms">{t("Terms of Service")}</Link>, 1: <Link href="/docs/community-guidelines">{t("Community Guidelines")}</Link>, value2: " ", 2: <Link href="/docs/privacy">{t("Privacy Policy")}</Link> })}</p>
        <p className={s.legal}>{t(INDEPENDENCE_NOTICE)}</p>
      </div>
    </div>
  );
}

function Choose(p: ConnectViewProps) {
  const t = useT();
  if ((p.ethereumAccess || p.ethereumExits) && p.showLegacyWallets) return <EthereumEntry {...p} />;
  if (p.chatFirst && p.onPasskey) return <ChatFirst {...p} />;
  return (
    <>
      <h1 className={s.title}>{t("Sign in to Ledger Chat")}</h1>
      <p className={s.subtitle}>{p.chatFirst ? t("Start chatting now. Verify with ZKPassport when you want private payments and the verified seal.") : t("Create or open your account, then verify with ZKPassport: one person, one account.")}</p>

      {p.onPasskey ? null : <PersonhoodGuide />}

      {p.onPasskey ? (
        <>
          {/* 29 Nov 2026: ZKPassport is the way in. The account is a passkey (Face ID, fingerprint),
              then /verify asks for the ZKPassport proof. Wallets stay only for older accounts. */}
          {/* 29 Nov 2026: sign-in is ZKPassport. The QR comes first; one Face ID touch at the end opens
              (or creates) the account whose keys protect the chats (components/connect/PersonhoodVerify). */}
          {p.chatFirst ? (
            <>
              <div className={s.options} data-testid="chat-first">
                <Option icon={KeyRound} name={p.secondTouch ? t("One more touch: confirm with Face ID") : t("I am new: create my account")} hint={t("With Face ID, your fingerprint or your screen lock. No phone number and no document.")} onClick={() => p.onPasskey?.('create')} disabled={p.passkeyBusy} />
                {p.secondTouch ? null : <Option icon={KeyRound} name={t("I have an account: open it")} hint={t("With the passkey you created before.")} onClick={() => p.onPasskey?.('signin')} disabled={p.passkeyBusy} />}
              </div>
              <div className={s.divider}>{t("or")}</div>
            </>
          ) : null}
          {p.backupSite ? (
            <div className={s.options}>
              <Option icon={KeyRound} name={t("Open my account with its backup passkey")} hint={t("The one you created in Settings → Linked devices on ledgerchat.org. Same account, same balances.")} onClick={() => p.onPasskey?.('signin')} disabled={p.passkeyBusy} />
            </div>
          ) : null}
          {p.verifyPanel}
          {p.onAddDevice ? (
            <div className={s.options}>
              <Option
                icon={KeyRound}
                name={t("Create a passkey on this device")}
                hint={t("Your account is already open on another phone or computer? Show its code in Settings → Linked devices, scan it here and confirm there. Same account, same balances.")}
                onClick={p.onAddDevice}
                disabled={p.passkeyBusy}
              />
            </div>
          ) : null}
          {/* Wallet sign-in is gone from /connect (29 Nov 2026). /connect?wallet=1 still opens it for
              accounts made before ZKPassport, so nobody loses access to their chats or balances. */}
          {p.showLegacyWallets ? (
          <details className={s.walletMore} open>
            <summary>{t("My older account is a wallet")}</summary>
            <p className={s.zkHint}>{t("Only for accounts created with a wallet before ZKPassport. After signing in you still verify with ZKPassport, and your balances stay where they are.")}</p>
            {p.isMobile && p.externalMobile ? <MetaMaskDappLink /> : null}
        <div className={s.options}>
          {p.wallets.map((w) => (
            <Option key={w.id} logo={w.logo || undefined} icon={Wallet} name={w.name} hint={t(w.hint)} onClick={() => p.onWallet(w.id)} />
          ))}
          {p.showOtherWallets !== false && (
            <Option
              icon={Wallet}
              name="Other wallets"
              hint={p.isMobile ? t("Choose any wallet app on this phone") : t("Connect with WalletConnect")}
              onClick={p.onOtherWallets}
            />
          )}
        </div>
          </details>
          ) : null}
        </>
      ) : (
        <>
          {p.isMobile && p.externalMobile ? <MetaMaskDappLink /> : null}
        <div className={s.options}>
          {p.wallets.map((w) => (
            <Option key={w.id} logo={w.logo || undefined} icon={Wallet} name={w.name} hint={t(w.hint)} onClick={() => p.onWallet(w.id)} />
          ))}
          {p.showOtherWallets !== false && (
            <Option
              icon={Wallet}
              name="Other wallets"
              hint={p.isMobile ? t("Choose any wallet app on this phone") : t("Connect with WalletConnect")}
              onClick={p.onOtherWallets}
            />
          )}
        </div>
        </>
      )}

      {!p.isMobile || p.onScanComputer || p.ethereumAccess || p.ethereumExits ? <div className={s.divider}>{t("or")}</div> : null}

      <div className={s.options}>
        {/* On a phone the account starts here, with ZKPassport; computers are linked afterwards from
            Settings → Linked devices. On a computer: open the account of the phone (29 Nov 2026). */}
        {p.isMobile ? (
          p.onScanComputer ? (
            <Option icon={QrCode} name={t("Scan the code from your computer")} hint={t("Already signed in on your computer? Open Settings → Linked devices there and scan the code to open the same account here")} onClick={p.onScanComputer} />
          ) : null
        ) : (
          <Option icon={QrCode} name="Use your phone" hint={t("Already verified on your phone? Scan a code with it to open the same account here")} onClick={p.onPhone} />
        )}
        {/* Temporary (lib/access/ethereum-wallet.ts): a page load, so the wallet mode starts from a clean state. */}
        {p.ethereumAccess ? (
          <Option icon={Wallet} name={t("Enter with an Ethereum wallet")} hint={t("Temporary, until 31 December: all of Ledger Chat, without the verified seal")} onClick={() => window.location.assign("/connect?wallet=1")} />
        ) : p.ethereumExits ? (
          <Option icon={Wallet} name={t("Take out your money with your Ethereum wallet")} hint={t("Your private wallet only, without the chat")} onClick={() => window.location.assign("/connect?wallet=1&redirect=%2Fwallet")} />
        ) : null}
      </div>

      <p className={s.legal}>{t("By continuing you confirm you are at least 16 years old and agree to the{value}{0}, the {1} and the{value2}{2}.", { value: " ", 0: <Link href="/docs/terms">{t("Terms of Service")}</Link>, 1: <Link href="/docs/community-guidelines">{t("Community Guidelines")}</Link>, value2: " ", 2: <Link href="/docs/privacy">{t("Privacy Policy")}</Link> })}</p>
      <p className={s.legal} data-testid="independence-notice">{t(INDEPENDENCE_NOTICE)}</p>
    </>
  );
}

/**
 * The computer's sign-in, WhatsApp Web style: the phone holds the account and links this
 * computer by scanning the code and confirming. The computer never gets the wallet; the phone
 * approves each signature it needs (lib/auth/linkedDevices.ts).
 */
function QrStage(p: ConnectViewProps) {
  const t = useT();
  return (
    <>
      <h1 className={s.title}>{t("Use Ledger Chat on this computer")}</h1>
      <p className={s.subtitle}>{t("Link it to Ledger Chat on your phone, like WhatsApp Web or Signal Desktop.")}</p>

      <div className={s.qrCard}>
        <div className={s.qrBox}>
          {p.qrExpired ? (
            <div className={s.qrExpired}>
              <span>{t("This code has expired.")}</span>
              <button type="button" className={`${s.btn} ${s.btnSecondary}`} onClick={p.onRefreshQr}>
                <RefreshCw size={15} strokeWidth={1.75} aria-hidden="true" />
                {t("New code")}
              </button>
            </div>
          ) : (
            p.qr ?? <span className={s.qrPreparing} role="status">{t("Preparing code")}</span>
          )}
        </div>

        {!p.qrExpired && (
          <span className={s.waiting} role="status">
            <LoaderCircle size={14} strokeWidth={2} className={s.spin} aria-hidden="true" />
            {t("Waiting for your phone")}
          </span>
        )}
      </div>

      <ol className={s.qrSteps}>
        <li><span>{chatWithoutDocument() ? t("Open Ledger Chat on your phone. First time? Go to ledgerchat.org on your phone and create your account there.") : t("Open Ledger Chat on your phone. First time? Go to ledgerchat.org on your phone and sign in with ZKPassport: that creates your account.")}</span></li>
        <li><span>{t("Tap {0}.", { 0: <strong>{t("Settings → Linked devices → Link a computer")}</strong> })}</span></li>
        <li><span>{t("Point your phone at this code and confirm on your phone.")}</span></li>
      </ol>

      <p className={s.legal}>
        {t("Your chats stay end-to-end encrypted. This computer never receives your account keys: when it needs a signature, your phone shows what it is and you approve it there with Face ID.")}
      </p>

      <button type="button" className={s.zkSignin} onClick={p.onBack}>
        <img src="/brand/zkpassport-logo.png" srcSet="/brand/zkpassport-logo-192.webp 192w, /brand/zkpassport-logo.png 868w" sizes="40px" alt="" width={40} height={40} className={s.zkSigninLogo} />
        <span className={s.zkSigninText}>
          <span className={s.zkSigninTitle}>{t("Sign in with ZKPassport")}</span>
          <span className={s.zkSigninSub}>{t("Scan your passport or ID card with the ZKPassport app, then open your account with Face ID.")}</span>
        </span>
        <ChevronRight size={18} strokeWidth={1.9} aria-hidden="true" className={s.zkSigninArrow} />
      </button>
    </>
  );
}

function Connecting(p: ConnectViewProps) {
  const t = useT();
  const name = p.pendingWallet?.name ?? "your wallet";
  return (
    <>
      {p.pendingWallet?.logo ? (
        <span className={s.walletBadge} aria-hidden="true">
          <img src={p.pendingWallet.logo} alt="" />
        </span>
      ) : (
        <span className={`${s.statusIcon} ${s.statusNeutral}`} aria-hidden="true">
          <Wallet size={22} strokeWidth={1.75} />
        </span>
      )}
      <h1 className={s.title}>{t("Waiting for {name}", { name })}</h1>
      <p className={s.subtitle}>
        {p.isMobile
          ? t("Approve the connection in {name}, then come back to this page: on iPhone, tap \"‹ Safari\" at the top left (iOS does not let a wallet return to the browser by itself). This page carries on as soon as you are back.", { name })
          : t("Approve the connection request in {name}. If nothing appears, open the extension from your browser toolbar.", { name })}
      </p>
      <span className={s.waiting} role="status">
        <LoaderCircle size={14} strokeWidth={2} className={s.spin} aria-hidden="true" />
        {t("Waiting for approval")}
      </span>
      <div className={s.actions}>
        {p.isMobile &&
          (safeWalletHref(p.mobileDeepLink) ? (
            // A plain link: a tap on it is the one navigation every phone browser lets open an app.
            <a href={safeWalletHref(p.mobileDeepLink)!} className={`${s.btn} ${s.btnPrimary}`}>{t("Open {name}", { name })}
            </a>
          ) : (
            <button type="button" className={`${s.btn} ${s.btnPrimary}`} disabled aria-disabled="true">{t("Preparing {name}", { name })}
            </button>
          ))}
        <button type="button" className={`${s.btn} ${s.btnSecondary}`} onClick={p.onCancelPending}>
          {t("Cancel")}
        </button>
      </div>
    </>
  );
}

const STEP_LABELS = ["Wallet connected", "Signature requested", "Session opened"] as const;

/** Opens the wallet on this signature request, from the tap. Re-checked here: an app scheme or https only. */
function openSignLink(link: ConnectViewProps["signLink"]): boolean {
  if (!link || typeof window === "undefined") return false;
  if (link.target === "_self" && safeNativeWalletLink(link.href)) {
    window.location.href = link.href;
    return true;
  }
  if (link.target === "_blank" && /^https:\/\/[^\s"'<>`]+$/.test(link.href)) {
    window.open(link.href, "_blank", "noopener,noreferrer");
    return true;
  }
  return false;
}

function Signing(p: ConnectViewProps) {
  const t = useT();
  const current = p.signStep ?? 2;
  const waiting = p.isMobile && p.signReady === false;
  return (
    <>
      <span className={`${s.statusIcon} ${s.statusNeutral}`} aria-hidden="true">
        <KeyRound size={22} strokeWidth={1.75} />
      </span>
      <h1 className={s.title}>{t("Confirm it is you")}</h1>
      <p className={s.subtitle}>
        {waiting
          ? t("Sending the request to your wallet. This takes a second.")
          : t("Your wallet will ask you to sign a message. Signing is free and does not send a transaction.")}
      </p>
      <p className={s.subtitle}>{t("If your wallet says “simulation failed”, that is expected: this is a signature, not a transaction.")}</p>
      {p.signPreview ? <SignaturePreview text={p.signPreview} kind="sign-in" /> : null}

      <ol className={s.steps} aria-label={t("Progress")}>
        {STEP_LABELS.map((label, i) => {
          const n = i + 1;
          const state = n < current ? s.stepDone : n === current ? s.stepActive : "";
          return (
            <li key={label} className={`${s.step} ${state}`} aria-current={n === current ? "step" : undefined}>
              <span className={s.stepMark} aria-hidden="true">
                {n < current ? (
                  <Check size={13} strokeWidth={2.5} />
                ) : n === current ? (
                  <LoaderCircle size={18} strokeWidth={2} className={s.spin} />
                ) : null}
              </span>
              <span>{t(label)}</span>
            </li>
          );
        })}
      </ol>

      <div className={s.actions}>
        {p.isMobile && (
          <button
            type="button"
            className={`${s.btn} ${s.btnPrimary}`}
            disabled={waiting}
            aria-disabled={waiting || undefined}
            onClick={() => {
              if (typeof window === "undefined" || waiting) return;
              if (openSignLink(p.signLink)) return;
              const href = safeWalletHref(p.mobileDeepLink);
              if (href) {
                window.location.href = href;
                return;
              }
              openMobileWalletApp();
            }}
          >
            {waiting ? (
              <>
                <LoaderCircle size={16} strokeWidth={2} className={s.spin} aria-hidden="true" />
                {t("Preparing the request")}
              </>
            ) : (
              <>{t("Open {name} to sign", { name: detectConnectedMobileWallet().name })}</>
            )}
          </button>
        )}
        <button type="button" className={s.btnText} onClick={p.onDisconnect}>
          {t("Cancel and disconnect")}
        </button>
      </div>
    </>
  );
}

function Failed(p: ConnectViewProps) {
  const t = useT();
  return (
    <>
      <span className={`${s.statusIcon} ${s.statusDanger}`} aria-hidden="true">
        <CircleAlert size={24} strokeWidth={1.75} />
      </span>
      <h1 className={s.title}>{t("Sign in did not finish")}</h1>
      <p className={s.errorText} role="alert">
        {p.errorMessage || t("The signature was declined or timed out. Nothing was charged and nothing was sent.")}
      </p>
      <div className={s.actions}>
        {/* On a phone browser without a wallet, signing inside MetaMask is the path that does not depend
            on the WalletConnect relay, so it comes first. */}
        {p.isMobile && p.externalMobile ? <MetaMaskDappLink /> : null}
        <button type="button" className={`${s.btn} ${p.isMobile && p.externalMobile ? s.btnSecondary : s.btnPrimary}`} onClick={p.onRetry}>
          {t("Try again")}
        </button>
        <button type="button" className={`${s.btn} ${s.btnSecondary}`} onClick={p.onDisconnect}>
          {t("Use a different wallet")}
        </button>
      </div>
      {p.errorDetail ? (
        <details className={s.details}>
          <summary>{t("Details")}</summary>
          <code data-testid="sign-error-detail">{p.errorDetail}</code>
        </details>
      ) : null}
    </>
  );
}

function Done(p: ConnectViewProps) {
  const t = useT();
  return (
    <>
      <span className={`${s.statusIcon} ${s.statusSuccess}`} aria-hidden="true">
        <CircleCheck size={26} strokeWidth={1.75} />
      </span>
      <h1 className={s.title}>{t("You are signed in")}</h1>
      <p className={s.subtitle}>{t("Opening Ledger Chat.")}</p>
      <div className={s.actions}>
        {p.isMobile && p.onLinkDevice && (
          <button type="button" className={`${s.btn} ${s.btnSecondary}`} onClick={p.onLinkDevice}>
            <ScanQrCode size={17} strokeWidth={1.75} aria-hidden="true" />
            {t("Link another device")}
          </button>
        )}
        <button type="button" className={s.btnText} onClick={p.onDisconnect}>
          {t("Sign out")}
        </button>
      </div>
    </>
  );
}

/* ── Page ───────────────────────────────────────────────────────────────── */

export function ConnectView(props: ConnectViewProps) {
  const t = useT();
  const money = useMoneyInApp();
  const { stage } = props;

  const body =
    stage === "human_check" && props.humanGate ? props.humanGate :
    stage === "verify" && props.verifyPanel ? (
      props.ethereumAccess || props.ethereumExits ? (
        <>
          {props.verifyPanel}
          {/* Someone who entered with an Ethereum wallet and came back here (lib/access/ethereum-wallet.ts). */}
          <a href="/wallet" className={s.help} data-testid="open-private-wallet">{t("Open my private wallet only")}</a>
        </>
      ) : props.verifyPanel
    ) :
    stage === "qr" ? <QrStage {...props} /> :
    stage === "connecting" ? <Connecting {...props} /> :
    stage === "signing" ? <Signing {...props} /> :
    stage === "failed" ? <Failed {...props} /> :
    stage === "done" ? <Done {...props} /> :
    <Choose {...props} />;

  return (
    <div className={s.root} data-stage={stage}>
      <main className={s.panel}>
        <div className={s.panelTop}>
          <Link href="/" aria-label={t("Ledger Chat home")} className={s.brand}>
            <HLLogo size={30} label="Ledger Chat" />
          </Link>
          <Link href="/docs/overview" className={s.help}>
            {t("Help")}
          </Link>
        </div>

        <div className={s.panelMain}>
          <div className={s.form} key={stage}>
            {body}
          </div>
        </div>

        <p className={s.panelFoot}>{t("Signing in is free. Nothing is written to the blockchain.")}</p>
        <div className="mt-3 flex justify-center">
          <LanguagePicker variant="compact" />
        </div>
        {/* A phone does not show the ink panel, where this stands on a computer. */}
        {money && <BuiltOnAztec label={t("Built on")} align="center" width={96} className={s.builtOnPanel} />}
      </main>

      {/* The panel of a computer or a tablet: its phone shows a payment, so it is not part of the Android app 1.0. */}
      {money && <aside className={s.about} aria-labelledby="connect-about-title">
        {/* The brand's texture on ink (app/brand.css): what everybody else sees of a conversation. */}
        <div className={`${s.aboutField} brand-cipher-ink`} aria-hidden="true" />
        <div className={s.aboutTop}>
          <Link href="/" aria-label={t("Ledger Chat home")} className={s.brand}>
            <HLLogo size={32} label="Ledger Chat" />
          </Link>
          <Link href="/" className={s.home}>
            <ArrowLeft size={15} strokeWidth={1.9} aria-hidden="true" />
            {t("Back to home")}
          </Link>
        </div>

        <div className={s.aboutHead}>
          <h2 id="connect-about-title" className={s.aboutTitle}>
            {chatWithoutDocument() ? t("Private messages and payments, without a phone number.") : t("Private messages and payments, tied to your wallet.")}
          </h2>
          <p className={s.aboutLead}>
            {chatWithoutDocument()
              ? t("A passkey on your device opens your account. Verify with ZKPassport when you want the gold tick and private payments.")
              : t("Your wallet address is your account, so there is no phone number to share and no password to forget.")}
          </p>
        </div>

        <div className={s.showcase}>
          <div className={s.visual}>
            {/* Vector iPhone with the live Ledger Chat conversation: an Aztec
                private invoice settling inside an MLS-encrypted DM. */}
            <LivePhone id="chat" fill={0.86} />
            <VerifiedChip />
          </div>
          <Facts />
        </div>

        <BuiltOnAztec label={t("Built on")} on="ink" width={112} className={s.builtOn} />

        <div className={s.aboutFoot}>
          <p className={s.notice}>{t("Ledger Chat is in early access. Our contracts have not been independently audited yet.")}</p>
          <FooterLinks />
        </div>
      </aside>}
    </div>
  );
}

export default ConnectView;