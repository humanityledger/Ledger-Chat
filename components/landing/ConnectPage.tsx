"use client";

/**
 * /connect — sign-in for Ledger Chat.
 *
 * This file owns the behaviour: wallet connection, the SIWE signature, the
 * phone-to-computer QR handshake and the redirect into the app. Everything
 * the visitor sees is drawn by components/connect/ConnectView.tsx from the
 * stage computed here.
 *
 * Changes in this revision, beyond the visual rebuild:
 *
 *  - The QR handshake only starts when the visitor asks for it. Before, every
 *    visit to /connect generated a session and polled /api/auth/qr-poll once a
 *    second for as long as the tab stayed open, even though the desktop layout
 *    never rendered the code. At scale that was most of the load on the auth
 *    routes. Polling now runs every two seconds, and only while the QR view is
 *    open and the code has not expired.
 *
 *  - The "12,135 registered members" figure is gone. It was the fallback
 *    shown whenever /api/metrics/users did not answer, so most visitors saw a
 *    number nobody had measured.
 *
 *  - "Protected by Privy" is gone. The project uses wagmi and Reown AppKit.
 *
 *  - The pre-ticked age checkbox is gone. A pre-ticked box is not consent, and
 *    it never blocked anything. The age and terms statement is now a sentence
 *    next to the actions, which is what it effectively was.
 *
 * The SIWE flow itself is unchanged from the fix on 21 October 2026.
 */

import React, { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useAccount, useChainId, useConfig, useConnect, useSignMessage } from "wagmi";
import { CAIP25_HELP, isCaip25ScopeError, requestEvmOnlyAccounts, type Eip1193Like } from "@/lib/auth/metamask-scope";
import { signInMessage } from "@/lib/connect/sign-in-message";
import { useWalletWindow } from "@/lib/wallet/walletWindow";
import { allowAutoRedirect, clearLocalSessionMarkers, hasServerSession, serverSession } from "@/lib/auth/session-check";
import { toast } from "sonner";
import { BrandedQr } from "@/components/chat/profile/BrandedQr";
import { useUIStore } from "@/lib/store/ui-store";
import { useSystemSignOut } from "@/hooks/useSystemSignOut";
import { clearSessionActivity, setSessionActivity } from "@/lib/activities/hooks";
import { ConnectView, type ConnectStage, type WalletOption } from "@/components/connect/ConnectView";
import { passkeyAccountsEnabled } from "@/lib/g8/passkeyAccount";
import { anyPasskeyAccountHere } from "@/lib/g8/passkeySession";
import { personhoodVerifyUrl } from "@/lib/personhood/config";
import PersonhoodVerify, { zkResumePending } from "@/components/connect/PersonhoodVerify";
import { ethereumAccessOpen, ethereumExitsOnly, isEthereumAccessPath } from "@/lib/access/ethereum-wallet";
import { chatWithoutDocument, documentNeededFor } from "@/lib/access/chat-without-document";
import { isBackupHost } from "@/lib/auth/site-domains";
import { AddThisDevice } from "@/components/connect/AddThisDevice";
import { PhoneLinkScreen } from "@/components/link/PhoneLinkScreen";
import { inviteFrom } from "@/lib/g8/deviceKey";

import { pendingShortName, saveLocalIdentity, takePendingIdentity } from "@/lib/personhood/identity-local";
import { humanGateEnabled } from "@/lib/g8/humanGateClient";
import { HumanGateCard } from "@/components/connect/HumanGateCard";
import { ConnectFirst } from "@/components/connect/ConnectFirst";
import { needsAnotherTouch, takeFirstPress } from "@/lib/connect/first-press";

import { safeReturnPath } from "@/lib/security/safeRedirect";
import { landingAfterSignIn, readLandingStatus } from "@/lib/beta/landing";
import { signInTime } from "@/lib/auth/signInTime";
import { withSignTimeout } from "@/lib/auth/sign-timeout";
import { classifySignError, SIGN_MESSAGES } from "@/lib/auth/sign-error";
import { failedBeforeWallet, personalSign, relayDidNotTakeRequest, type Eip1193Provider } from "@/lib/auth/wallet-sign";
import {
  holdWalletConnectAutoOpen,
  isIOSBrowser,
  peerWalletLinks,
  restoreHeldWalletLink,
  signRequestLink,
  watchSentSignRequest,
  type HeldWalletLink,
  type WalletOpenLink,
} from "@/lib/auth/wc-sign-request";
import { detectConnectedMobileWallet, isExternalMobileBrowser } from "@/lib/wallet/mobileWallet";
import { purgeLegacyHandshakeSecrets } from "@/lib/scan/sessionHandshake";
import { setSelfLink } from "@/lib/link/channel";
import { ONE_CLICK_AUTH } from "@/config/appkit";
import { justSignedOutElsewhere } from "@/lib/connect/signed-out-elsewhere";
import { keepTicket } from '@/lib/same-person/document-check';
import { useT } from '@/lib/i18n/client';
import { serverWords } from '@/lib/i18n/server-words';
import { useMoneyInApp } from '@/components/edition/useMoneyInApp';

/** A signature request with no answer after this long is abandoned; a late answer is ignored. */
const SIGN_TIMEOUT_MS = 120_000;
/**
 * iPhone: how long "Open … to sign" waits for the relay to confirm it has the request before it is
 * enabled anyway (a wallet whose provider does not report it). The relay usually answers in under a second.
 */
const SIGN_READY_FALLBACK_MS = 8_000;
const DynamicPhoneLinkScanner = dynamic(() => import("@/components/link/PhoneLinkScanner").then((m) => m.PhoneLinkScanner), { ssr: false });
const DynamicUniversalScanModal = dynamic(() => import("@/components/scan/UniversalScanModal"), { ssr: false });

/** Shown when the loop breaker (lib/auth/session-check.ts) stops automatic redirects after sign-in. */
const LOOP_MESSAGE =
  "You are signed in, but Ledger Chat could not open. Wait a minute and tap 'Try again'; if it repeats, sign out and sign in again.";

const QR_LIFETIME_MS = 240_000;
const QR_POLL_MS = 2_000;

function useIsMobile() {
  const [isMobile, setIsMobile] = useState(false);
  useEffect(() => {
    const ua = typeof navigator !== "undefined" ? navigator.userAgent : "";
    // iPadOS Safari reports a Mac user agent; touch support tells them apart (no wallet extensions there).
    const iPadOS = /Macintosh/.test(ua) && typeof navigator !== "undefined" && navigator.maxTouchPoints > 1;
    setIsMobile(iPadOS || /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile/i.test(ua));
  }, []);
  return isMobile;
}

interface DesktopWallet extends WalletOption {
  rdns: string;
  installUrl: string;
}

const DESKTOP_WALLETS: DesktopWallet[] = [
  { id: "metamask", name: "MetaMask", hint: "Browser extension", logo: "/wallets/metamask.svg", rdns: "io.metamask", installUrl: "https://metamask.io/download/" },
  { id: "coinbase", name: "Coinbase Wallet", hint: "Browser extension", logo: "/wallets/coinbase.png", rdns: "com.coinbase.wallet", installUrl: "https://www.coinbase.com/wallet" },
  { id: "rainbow", name: "Rainbow", hint: "Browser extension", logo: "/wallets/rainbow.png", rdns: "me.rainbow", installUrl: "https://rainbow.me/extension" },
];

/**
 * A phone browser (Safari, Chrome) signs in through the AppKit wallet list: MetaMask, Rainbow, Coinbase
 * Wallet, Trust, OKX and the rest of the WalletConnect registry. That list pairs and opens the wallet from
 * the person's tap, which is what iOS requires, and it is the path verified to sign on iPhone (14 Nov 2026).
 * The named buttons this page had before ran a pairing of their own and opened MetaMask by its universal
 * link outside the tap: on iOS that failed to connect or never brought the signature request.
 */
const MOBILE_WALLETS: WalletOption[] = [
  { id: "appkit-mobile", name: "Connect your wallet", hint: "MetaMask, Rainbow, Coinbase Wallet, Trust, OKX and more", logo: "" },
];

/**
 * Inside a wallet's own browser (MetaMask, Rainbow, Coinbase, Trust, OKX and the other in-app browsers)
 * the wallet is already in the page: one button signs in with it, and no other app is opened.
 */
function inAppWalletOption(): WalletOption | null {
  if (typeof window === "undefined") return null;
  const eth = (window as unknown as { ethereum?: Record<string, unknown> }).ethereum;
  if (!eth) return null;
  const name =
    eth.isRainbow ? "Rainbow" :
    eth.isCoinbaseWallet ? "Coinbase Wallet" :
    eth.isTrust || eth.isTrustWallet ? "Trust Wallet" :
    eth.isOkxWallet || eth.isOKExWallet ? "OKX Wallet" :
    eth.isBitKeep || eth.isBitget ? "Bitget Wallet" :
    eth.isZerion ? "Zerion" :
    eth.isPhantom ? "Phantom" :
    eth.isMetaMask ? "MetaMask" : "this wallet";
  return { id: "injected-mobile", name: `Continue with ${name}`, hint: "Sign in here, inside the wallet app", logo: "" };
}

/**
 * An explicit return path from the query (?redirect=, ?returnUrl=), or null. Only same-origin
 * paths are honoured; safeReturnPath refuses other sites, "/\host" and javascript: URLs.
 */
function explicitReturnPath(): string | null {
  if (typeof window === "undefined") return null;
  const rp = new URLSearchParams(window.location.search);
  const raw = rp.get("returnUrl") || rp.get("redirect_url") || rp.get("redirect") || "";
  if (!raw) return null;
  const path = safeReturnPath(raw, "");
  return path && !path.startsWith("/terminal") && path !== "/portfolio" ? path : null;
}

/** /connect?wallet=1: sign-in with an Ethereum wallet. */
function inWalletMode(): boolean {
  try { return new URLSearchParams(window.location.search).get("wallet") === "1"; } catch { return false; }
}

/**
 * After sign-in: an explicit return path wins; otherwise a beta member goes to /chat and someone
 * who can still join goes to /beta (lib/beta/landing.ts). One navigation, no bounce.
 */
async function goAfterSignIn(): Promise<void> {
  const explicit = explicitReturnPath();
  // Always read the status: it also renews the beta pass cookie the middleware checks for /chat.
  const status = await readLandingStatus();
  const target = landingAfterSignIn(explicit, status);
  // G8 Level 2: an account that has not passed ZKPassport goes to /verify first (the middleware
  // would send it there anyway; this saves the extra hop). The status also renews the pass cookie.
  const ph = await fetch("/api/personhood/status", { credentials: "include", cache: "no-store" })
    .then((r) => (r.ok ? r.json() : null))
    .catch(() => null) as { required?: boolean; verified?: boolean } | null;
  // 8 Dec 2026: while the Ethereum wallet access is open, an unverified account goes where everyone goes and
  // uses the whole app, without the verified seal (lib/access/ethereum-wallet.ts).
  // R6, option B (13 Dec 2026): after the date, an unverified account that came for its private wallet still opens it.
  const targetPath = target.split(/[?#]/)[0];
  const mustVerify = !!ph && ph.required !== false && ph.verified === false && !ethereumAccessOpen() && !isEthereumAccessPath(targetPath) && documentNeededFor(targetPath);
  window.location.replace(mustVerify ? personhoodVerifyUrl(target) : target);
}

function readDisconnectGuard(): boolean {
  try {
    return sessionStorage.getItem("__disconnected__") === "1" || localStorage.getItem("__disconnected__") === "1";
  } catch {
    return false;
  }
}

function clearDisconnectGuard() {
  try {
    sessionStorage.removeItem("__disconnected__");
    localStorage.removeItem("__disconnected__");
  } catch {
    /* storage unavailable */
  }
}

/** Short, non-secret description of a failed signature: the wallet's error code and text, and the browser. */
function signErrorDetailOf(e: unknown, connector?: string): string {
  const err = e as { code?: unknown; name?: unknown; message?: unknown; cause?: { message?: unknown } } | null;
  const code = err?.code !== undefined ? `code ${String(err.code)}` : "";
  const msg = [err?.message, err?.cause?.message].filter((x) => typeof x === "string" && x).join(" / ");
  const ua = typeof navigator !== "undefined" ? navigator.userAgent.replace(/\s+/g, " ").slice(0, 160) : "";
  return [connector ? `wallet ${connector}` : "", code, msg.slice(0, 300), ua].filter(Boolean).join("\n");
}

/** /connect?verify=1: the ZKPassport step for a signed-in account (lib/personhood/config.ts personhoodVerifyUrl). */
function inVerifyStep(): boolean {
  try { const q = new URLSearchParams(window.location.search); return q.get("verify") === "1" || q.get("zkresume") === "1"; } catch { return false; }
}

export default function ConnectPage({ signedIn = false }: { signedIn?: boolean }) {
  const t = useT();
  const money = useMoneyInApp(); // false in the Android app 1.0: a passkey or another device, never a wallet
  const isMobile = useIsMobile();
  const [externalMobile, setExternalMobile] = useState(false);
  const { isConnected, address, status: accountStatus, connector: activeConnector } = useAccount();
  const chainId = useChainId();
  const { connect, connectors, isPending, isError, error } = useConnect();
  const wagmiConfig = useConfig();
  const { signMessageAsync } = useSignMessage();
  const { open: openAppKit } = useWalletWindow();
  const { isLinked, setLinked } = useUIStore();
  const { nuclearDisconnect } = useSystemSignOut();

  const [mounted, setMounted] = useState(false);
  // A computer starts on the QR code (WhatsApp Web style); a phone signs in with its wallet.
  const [view, setView] = useState<"choose" | "qr">("choose");
  const desktopQrStartedRef = useRef(false);
  const qrRefreshesRef = useRef(0);

  const [pendingWallet, setPendingWallet] = useState<{ id: string; name: string; logo: string } | null>(null);
  const [authStatus, setAuthStatus] = useState<"idle" | "verifying" | "failed">("idle");
  /* ── G8 HumanGate: a human presence check before any sign-in (lib/g8/humanGate.ts) ── */
  const [gatePassed, setGatePassed] = useState(false);
  /** What somebody chose on the first screen, waiting for that check. The sign-in is what opens, and the check comes when it is needed (26 Dec 2026). */
  const [afterGate, setAfterGate] = useState<(() => void) | null>(null);
  const [waysWanted, setWaysWanted] = useState(false), [checkDone, setCheckDone] = useState(false);
  const [signStep, setSignStep] = useState<1 | 2 | 3>(2);
  const [signError, setSignError] = useState<string | null>(null);
  const [signErrorDetail, setSignErrorDetail] = useState<string | null>(null);
  const [mobileDeepLink, setMobileDeepLink] = useState<string | null>(null);
  // iPhone: the link "Open … to sign" follows (this request's id and topic), and whether the relay has the
  // request yet. Until it does, the button waits: leaving for the wallet earlier is what lost the request.
  const [signLink, setSignLink] = useState<WalletOpenLink | null>(null);
  const [signReady, setSignReady] = useState(true);
  /** The exact SIWE text the wallet is asked to sign, shown in full before the person approves it. */
  const [signPreview, setSignPreview] = useState<string | null>(null);

  const [qrSession, setQrSession] = useState<string | null>(null);
  const [qrData, setQrData] = useState("");
  const [qrPin, setQrPin] = useState<string | null>(null);
  const [qrExpired, setQrExpired] = useState(false);
  const [ephemeral, setEphemeral] = useState<import("@/lib/link/pairing").LinkKeyPair | null>(null);
  const [syncStatus, setSyncStatus] = useState<"IDLE" | "AWAITING" | "SYNCED" | "ERROR">("IDLE");
  const qrTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [showMobileScanner, setShowMobileScanner] = useState(false);

  const redirectingRef = useRef(false);
  const signingRef = useRef(false);
  // Each signature attempt gets an id; a result from an older, abandoned attempt is never used.
  const signAttemptRef = useRef(0);
  const signingStartTimeRef = useRef(0);
  // True while a wallet signature request is awaiting an answer (the user may be in the wallet app).
  const signPendingRef = useRef(false);

  // 29 Nov 2026: sign-in is ZKPassport. A browser wallet that wagmi reconnects on its own (MetaMask
  // remembered from before) must not flash "connect / sign in your wallet" or ask for a signature.
  // Wallet stages and the SIWE signature exist only on /connect?wallet=1 (accounts made with a wallet).
  const legacyWalletMode = mounted && inWalletMode();
  const effectiveIsConnected = legacyWalletMode && isConnected && !readDisconnectGuard();

  /* ── Wallet connection errors ─────────────────────────────────────────── */
  useEffect(() => {
    if (!isError || !error) return;
    setPendingWallet(null);
    const msg = (error.message ?? "").toLowerCase();
    if (msg.includes("already connected")) return;
    if (isCaip25ScopeError(error)) {
      // MetaMask pre-selected Tron and refused its own approval (lib/auth/metamask-scope.ts). The next
      // tap on MetaMask revokes that permission and asks for Ethereum only.
      toast.error(t("MetaMask could not connect."), { description: CAIP25_HELP, duration: 10000 });
      return;
    }
    if (msg.includes("provider not found") || msg.includes("not installed")) {
      toast.error(t("That wallet extension is not installed in this browser."), {
        action: { label: t("Get MetaMask"), onClick: () => window.open("https://metamask.io/download/", "_blank") },
        duration: 7000,
      });
    } else if (msg.includes("rejected")) {
      toast.error(t("You declined the connection request."));
    } else {
      toast.error(t("The wallet could not connect."), { description: error.message });
    }
  }, [isError, error]);

  /* ── First mount ──────────────────────────────────────────────────────── */
  useEffect(() => {
    setMounted(true);
    setExternalMobile(isExternalMobileBrowser());
    purgeLegacyHandshakeSecrets(); // leftovers from older builds
    restoreHeldWalletLink(); // a sign-in interrupted by a reload had held back the wallet link (wc-sign-request.ts)
    try {
      // Set by sign-out when an Aztec wallet store could not be deleted (lib/aztec/wallet/wipe.ts).
      if (sessionStorage.getItem("hl.aztec.wipe_incomplete")) {
        sessionStorage.removeItem("hl.aztec.wipe_incomplete");
        toast.warning(t("Some private wallet data could not be removed from this browser. Close other Ledger Chat tabs and sign out again, or clear this site's data."));
      }
    } catch {
      /* storage unavailable */
    }
    const p = new URLSearchParams(window.location.search);
    // A G8 invite link (/connect?invite=…) is kept until the person is signed in (lib/g8/inviteClient.ts).
    void import("@/lib/g8/inviteClient").then((m) => m.rememberInviteFromUrl(window.location.search)).catch(() => {});
    if (p.has("s") && p.has("p")) {
      window.location.replace("/scan?payload=" + encodeURIComponent(window.location.href));
      return;
    }
    // Not after a sign-out: it may still be on its way in another tab, and a session made now would outlive it.
    if (!readDisconnectGuard() && !justSignedOutElsewhere() && !document.cookie.includes("system_handshake=")) {
      fetch("/api/auth/session-heal", { credentials: "include", cache: "no-store" })
        .then((r) => r.json())
        .then((d) => {
          if (d.healed) window.dispatchEvent(new Event("storage"));
        })
        .catch(() => {});
    }
  }, []);

  /* ── Already signed in on this device ─────────────────────────────────── */
  useEffect(() => {
    if (readDisconnectGuard()) return;
    // The code of a computer, opened by the phone's own camera: this page is leaving for /scan with it (first mount, above).
    const leaving = new URLSearchParams(window.location.search);
    if (leaving.has("s") && leaving.has("p")) return;
    const hasCookie = document.cookie.split("; ").some((r) => r.startsWith("system_handshake="));
    const hasLocal = (() => {
      try {
        const r = localStorage.getItem("system_session_v2");
        if (!r) return false;
        const p = JSON.parse(r);
        return Boolean(p && p.exp && p.exp > Date.now());
      } catch {
        return false;
      }
    })();
    if (!hasCookie && !hasLocal) return;
    // Local hints are not a session: only the server's answer (the same one the chat gate gets) may
    // send the user on. When it says there is none the hints are stale and are cleared, or /connect and /chat bounce
    // the user between them forever (in-app wallet browsers especially). Without an answer nothing is forgotten.
    let live = true;
    (async () => {
      const said = await serverSession();
      if (!live || said === "unknown") return;
      if (said === "yes" && (inVerifyStep() || allowAutoRedirect())) {
        setLinked(true);
        if (inVerifyStep()) return; // the ZKPassport step stays on /connect
        redirectingRef.current = true;
        void goAfterSignIn();
      } else {
        clearLocalSessionMarkers();
      }
    })();
    return () => {
      live = false;
    };
  }, [setLinked]);

  /* ── QR handshake: only while the QR view is open ─────────────────────── */
  const startQr = useCallback(async () => {
    if (qrTimerRef.current) clearTimeout(qrTimerRef.current);
    setQrExpired(false);
    setQrData("");
    try {
      const [{ generateVisualPin }, { newLinkKeyPair, linkCommitment }, { b64u }] = await Promise.all([import("@/lib/web-crypto"), import("@/lib/link/pairing"), import("@/lib/g8/deviceKey")]);
      const pair = await newLinkKeyPair();
      const pub = b64u(pair.pub);
      setEphemeral(pair);
      const generatedPin = generateVisualPin();
      setQrPin(generatedPin);
      const sessId = crypto.randomUUID?.() ?? Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
      // Register the code's public key; the reply sets the cookie that lets
      // only this browser poll the session and finish the sign-in.
      const init = await fetch("/api/auth/qr-init", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ uuid: sessId, pub, exp: Date.now() + QR_LIFETIME_MS }),
      });
      if (!init.ok) throw new Error("qr-init failed");
      setQrSession(sessId);
      const url = new URL("/connect", window.location.origin);
      url.searchParams.set("s", sessId);
      // The key's hash, not the key: the phone fetches the key and refuses any other (lib/link/pairing.ts).
      url.searchParams.set("p", await linkCommitment(pub));
      if (generatedPin) url.searchParams.set("pin", generatedPin);
      setQrData(url.toString());
      setSyncStatus("AWAITING");
      qrTimerRef.current = setTimeout(() => {
        setQrSession(null);
        setSyncStatus("IDLE");
        // Like WhatsApp Web: a fresh code a few times while the page is in view, then a button.
        if (qrRefreshesRef.current < 4 && document.visibilityState === "visible") {
          qrRefreshesRef.current++;
          startQrRef.current?.();
        } else {
          setQrExpired(true);
        }
      }, QR_LIFETIME_MS);
    } catch {
      setSyncStatus("ERROR");
    }
  }, []);

  const startQrRef = useRef<(() => void) | null>(null);
  useEffect(() => { startQrRef.current = startQr; }, [startQr]);

  // On a computer the phone-link code used to be the first thing shown. Since 29 Nov 2026 the first
  // thing is ZKPassport; the phone-link code opens from "Use your phone" (handlePhone), or with
  // /connect?link=1 (Settings → Linked devices on the phone points there).
  useEffect(() => {
    let wantLink = false;
    try { wantLink = new URLSearchParams(window.location.search).get("link") === "1"; } catch { /* no URL */ }
    if (!wantLink) return;
    if (!mounted || isMobile || desktopQrStartedRef.current || isLinked || effectiveIsConnected) return;
    desktopQrStartedRef.current = true;
    setView("qr");
    startQr();
  }, [mounted, isMobile, isLinked, effectiveIsConnected, startQr]);

  const stopQr = useCallback(() => {
    if (qrTimerRef.current) clearTimeout(qrTimerRef.current);
    setQrSession(null);
    setQrData("");
    setQrPin(null);
    setEphemeral(null);
    setSyncStatus("IDLE");
    setQrExpired(false);
  }, []);

  useEffect(() => () => {
    if (qrTimerRef.current) clearTimeout(qrTimerRef.current);
  }, []);

  useEffect(() => {
    if (view !== "qr" || qrExpired || !qrSession || !ephemeral) return;
    if (syncStatus === "SYNCED" || syncStatus === "ERROR") return;

    // One question at a time: on a slow connection two answers could both carry the phone's reply, and the second try to use the
    // claim, which works once, said the link had failed when it had not (25 Dec 2026).
    let asking = false;
    const poll = setInterval(async () => {
      if (asking) return;
      asking = true;
      try {
        const res = await fetch(`/api/auth/qr-poll?uuid=${qrSession}&t=${Date.now()}`, { cache: "no-store", signal: AbortSignal.timeout(10_000) });
        if (!res.ok) return;
        const data = await res.json();
        if (!data.encryptedPayload || !data.iv || !data.enc) return;
        clearInterval(poll);

        // The phone encrypted a one-time claim code (and its chat keys) to this
        // browser's key mixed with the PIN on screen. Only the claim code
        // turns into a session, and only here, in HttpOnly cookies.
        let claim: string | null = null;
        let linkFromPhone: { deviceId: string; key: string; wallet: string } | null = null;
        try {
          const { openFromPhone } = await import("@/lib/link/pairing");
          const p = await openFromPhone<Record<string, unknown>>(ephemeral, { uuid: qrSession, pin: qrPin }, data);
          // The claim, and the channel key for signing requests to the phone (lib/link/channel.ts).
          // Older phones may still send `seed`/`vault`: ignored, never stored.
          if (typeof p.claim === "string") claim = p.claim;
          if (typeof p.deviceId === "string" && typeof p.channelKey === "string" && typeof p.wallet === "string") {
            linkFromPhone = { deviceId: p.deviceId, key: p.channelKey, wallet: p.wallet };
          }
        } catch (e) {
          console.warn("[QR] could not decrypt the phone's answer (wrong PIN?)", e);
        }
        if (!claim) {
          setSyncStatus("ERROR");
          return;
        }

        setSyncStatus("SYNCED");
        setSessionActivity("signing-in");
        const { hydrateFromPhone } = await import("@/lib/link/hydrate");
        const hd = await hydrateFromPhone({ uuid: qrSession, claim, wallet: linkFromPhone?.wallet, deviceId: linkFromPhone?.deviceId });
        if (!hd) {
          clearSessionActivity();
          setSyncStatus("ERROR");
          return;
        }
        const normalized = hd.address;
        if (normalized) {
          purgeLegacyHandshakeSecrets();
          const did = hd.deviceId;
          if (linkFromPhone && linkFromPhone.wallet.toLowerCase() === normalized && did === linkFromPhone.deviceId) {
            setSelfLink(linkFromPhone);
          }
          localStorage.setItem("system_session_v2", JSON.stringify({ wallet: normalized, exp: Date.now() + 604_800_000, source: "qr-handshake" }));
          sessionStorage.setItem("system_wallet_addr", normalized);
          sessionStorage.setItem("portfolio_unlocked", "true");
          clearDisconnectGuard();
          document.cookie = `system_handshake=${normalized}; path=/; max-age=604800; SameSite=Lax`;
          setLinked(true);
        }
        redirectingRef.current = true; // no wallet signature may start while the page leaves
        await new Promise((r) => setTimeout(r, 800));
        void goAfterSignIn();
      } catch {
        /* transient network error, keep polling */
      } finally {
        asking = false;
      }
    }, QR_POLL_MS);

    return () => clearInterval(poll);
  }, [view, qrExpired, qrSession, ephemeral, syncStatus, qrPin, setLinked]);

  /* ── SIWE signature once a wallet is connected ────────────────────────── */
  useEffect(() => {
    if (!mounted || accountStatus !== "connected" || !address) return;
    if (!legacyWalletMode) return;
    if (redirectingRef.current || signingRef.current || authStatus === "failed") return;
    // G8 HumanGate: no signature is requested before the human presence check has passed. The page
    // shows the check instead; passing it re-runs this effect (gatePassed is a dependency). A visitor
    // who already has a session is still sent on by the session-heal check on mount.
    if (humanGateEnabled() && !gatePassed) return;

    // `isLinked` is not a session: LinkedGate sets it whenever wagmi has a wallet connected, and on phones
    // WalletConnect reconnects the wallet on every page load. Redirecting on it alone (as this effect did)
    // sent a phone whose server session had expired /connect → /chat → middleware → /connect … with no
    // loop breaker (23/11/2026). The server check below decides, through the same loop breaker as the rest
    // of this page; without a session the connected wallet is asked to sign.
    if (readDisconnectGuard()) return;

    setMobileDeepLink(null);

    signingRef.current = true;
    signingStartTimeRef.current = Date.now();
    const attempt = ++signAttemptRef.current;
    const stale = () => attempt !== signAttemptRef.current || redirectingRef.current;
    (async () => {
      setAuthStatus("verifying");
      setSignStep(2);
      setSignError(null);
      setSignErrorDetail(null);

      // A session may already exist for this address.
      try {
        const r = await fetch("/api/auth/verify-session", {
          cache: "no-store",
          credentials: "include",
          signal: AbortSignal.timeout(10_000),
        });
        if (r.ok) {
          const d = await r.json();
          if (d.authenticated && d.user?.address?.toLowerCase() === address.toLowerCase() && (await hasServerSession())) {
            if (stale()) return;
            if (allowAutoRedirect()) {
              setSignStep(3);
              setLinked(true);
              redirectingRef.current = true;
              void goAfterSignIn();
              return;
            }
            // The server already has this wallet's session, yet the app keeps sending the user back here.
            // A new signature would not change that and would only restart the loop: stop and say so.
            setSignError(t(LOOP_MESSAGE));
            setAuthStatus("failed");
            signingRef.current = false;
            return;
          }
        }
      } catch {
        /* fall through to a fresh signature */
      }

      // One-Click Auth (config/appkit.tsx): AppKit already had the wallet sign the SIWE message and
      // /api/siwe/verify set the session. Asking for a second signature here would send the visitor to
      // the wallet again; wait for that session instead, for this address only.
      const inAppWallet = typeof window !== "undefined" && Boolean((window as unknown as { ethereum?: unknown }).ethereum);
      if (ONE_CLICK_AUTH && !inAppWallet) {
        const deadline = Date.now() + SIGN_TIMEOUT_MS;
        while (!stale() && Date.now() < deadline) {
          await new Promise((r) => setTimeout(r, 1_500));
          if (stale()) return;
          if (document.visibilityState !== "visible") continue;
          try {
            const r = await fetch("/api/auth/verify-session", { cache: "no-store", credentials: "include" });
            const d = r.ok ? await r.json() : null;
            if (d?.authenticated && d.user?.address?.toLowerCase() === address.toLowerCase()) {
              if (stale()) return;
              try {
                const addrLower = address.toLowerCase();
                localStorage.setItem("system_session_v2", JSON.stringify({ wallet: addrLower, exp: Date.now() + 604_800_000, source: "siwe" }));
                sessionStorage.setItem("system_wallet_addr", addrLower);
                localStorage.setItem("system_wallet_addr", addrLower);
                clearDisconnectGuard();
              } catch {
                /* storage unavailable */
              }
              setSignStep(3);
              setLinked(true);
              redirectingRef.current = true;
              void goAfterSignIn();
              return;
            }
          } catch {
            /* keep waiting */
          }
        }
        if (stale()) return;
        setSignError(t("The sign-in was not completed in your wallet. Tap 'Try again'."));
        setAuthStatus("failed");
        signingRef.current = false;
        return;
      }

      try {
        // SIWE (EIP-4361). The nonce is always issued by the server and comes
        // back as an httpOnly cookie, so every call sends credentials. A
        // client-generated nonce is a replay window, so there is no fallback.
        const nonceRes = await fetch("/api/siwe/nonce", {
          cache: "no-store",
          credentials: "include",
          signal: AbortSignal.timeout(12_000),
        });
        if (!nonceRes.ok) {
          setSignError(
            nonceRes.status === 429
              ? t("Too many attempts to sign in from this network. Wait a minute and try again.")
              : t("We could not start signing you in. Try again in a moment."),
          );
          setAuthStatus("failed");
          signingRef.current = false;
          return;
        }
        const nonce = (await nonceRes.text()).trim();

        const message = signInMessage({
          // The server checks the domain without the port.
          domain: window.location.hostname,
          address,
          uri: window.location.origin,
          chainId: chainId ?? 1,
          nonce,
          issuedAt: signInTime(nonceRes.headers),
        });
        setSignPreview(message);

        // On mobile (iOS / Android), when WalletConnect requests a signature:
        // 1. If in an in-app browser (e.g. MetaMask in-app browser), do NOT redirect
        //    because MetaMask renders the signature prompt natively on the current view.
        // 2. If in external browser (Safari / Chrome), store the deep link in state.
        //    The "Open wallet to sign" button uses this link with a user-gesture
        //    onClick — the ONLY context where iOS Safari allows navigation.
        //    DO NOT use setTimeout + window.location.href here: async context,
        //    Safari blocks it silently since iOS 15.
        const isInAppBrowser =
          typeof window !== "undefined" &&
          Boolean((window as unknown as { ethereum?: unknown }).ethereum);

        // iPhone (Safari, Chrome, any iOS browser) over WalletConnect: the request is published first and the
        // wallet is opened from the person's tap only (lib/auth/wc-sign-request.ts explains the failure this
        // prevents). Android, computers and wallet browsers keep the flow they had.
        const iosWalletConnect = isMobile && !isInAppBrowser && isIOSBrowser();
        setSignLink(null);
        setSignReady(!iosWalletConnect);

        if (isMobile && !isInAppBrowser) {
          // No stored link: the "Open … to sign" button then opens the wallet that is actually connected,
          // by the native deep link from its WalletConnect session (lib/wallet/mobileWallet.ts, validated).
          // WalletConnect recommends deep links over universal links, which iOS may open in the browser;
          // and the brand tapped on this page may not be the wallet picked in the AppKit sheet.
          setMobileDeepLink(null);
        }

        // One request per attempt, straight to the connected wallet's provider (lib/auth/wallet-sign.ts).
        // It is awaited until it is answered or times out, including while the tab is suspended in the
        // wallet app. It is sent again only if it failed before the wallet received it.
        let provider: Eip1193Provider | null = null;
        let signature = "";
        let held: HeldWalletLink | null = null;
        let stopWatching: (() => void) | null = null;
        let readyFallback: ReturnType<typeof setTimeout> | undefined;
        // Whether the person may have left for the wallet while this request was out.
        let wentHidden = false;
        const onHidden = () => {
          if (document.visibilityState === "hidden") wentHidden = true;
        };
        try {
          for (let attempt = 0; attempt < 3; attempt++) {
            try {
              if (!provider) {
                try {
                  provider = ((await activeConnector?.getProvider?.()) as Eip1193Provider | undefined) ?? null;
                } catch {
                  provider = null;
                }
              }
              if (iosWalletConnect) {
                held?.release();
                stopWatching?.();
                clearTimeout(readyFallback);
                setSignReady(false);
                setSignLink(null);
                held = holdWalletConnectAutoOpen(provider);
                const peer = peerWalletLinks(provider);
                const bases = [held.href, peer.native, detectConnectedMobileWallet(activeConnector?.name).deepLink, peer.universal];
                stopWatching = watchSentSignRequest(provider, (req) => {
                  if (stale()) return;
                  clearTimeout(readyFallback);
                  setSignLink(signRequestLink(bases, req));
                  setSignReady(true);
                });
                readyFallback = setTimeout(() => {
                  if (!stale()) setSignReady(true);
                }, stopWatching ? SIGN_READY_FALLBACK_MS : 0);
              }
              wentHidden = document.visibilityState === "hidden";
              document.addEventListener("visibilitychange", onHidden);
              signPendingRef.current = true;
              try {
                signature = await withSignTimeout(
                  provider && typeof provider.request === "function"
                    ? personalSign(provider, address, message)
                    : signMessageAsync({ message }),
                  SIGN_TIMEOUT_MS,
                  { pauseWhileHidden: iosWalletConnect },
                );
              } finally {
                signPendingRef.current = false;
                document.removeEventListener("visibilitychange", onHidden);
              }
              if (stale()) return; // a newer attempt or a redirect took over
              if (signature) break;
            } catch (e: unknown) {
              if (stale()) return;
              // Sent again only if the wallet cannot have seen it: it failed before reaching the wallet, or the
              // relay never took it while the page stayed in view (so the person never went to the wallet).
              const neverShown = relayDidNotTakeRequest(e) && !wentHidden;
              if (classifySignError(e) === "declined" || (!failedBeforeWallet(e) && !neverShown) || attempt === 2) throw e;
              console.warn(`[SIWE] the wallet was not ready (attempt ${attempt + 1}); asking again.`);
              provider = null;
              await new Promise((r) => setTimeout(r, 1500));
              while (!stale() && document.visibilityState !== "visible") {
                await new Promise((r) => setTimeout(r, 500));
              }
              if (stale()) return;
            }
          }
        } finally {
          clearTimeout(readyFallback);
          stopWatching?.();
          held?.release();
        }

        if (stale()) return;
        const vr = await fetch("/api/siwe/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ message, signature, ...(humanGateEnabled() ? { humanGateRequired: true } : {}) }),
        });

        if (vr.ok) {
          try {
            const addrLower = address.toLowerCase();
            localStorage.setItem(
              "system_session_v2",
              JSON.stringify({ wallet: addrLower, exp: Date.now() + 604_800_000, source: "siwe" })
            );
            sessionStorage.setItem("system_wallet_addr", addrLower);
            localStorage.setItem("system_wallet_addr", addrLower);
            clearDisconnectGuard();
          } catch {
            /* storage unavailable */
          }
          // The same loop breaker as every other automatic redirect from this page: if the app has sent
          // the user back here too often, stop instead of opening the chat only to be bounced again.
          if (!allowAutoRedirect()) {
            setSignError(t(LOOP_MESSAGE));
            setAuthStatus("failed");
            signingRef.current = false;
            return;
          }
          setSignStep(3);
          setLinked(true);
          redirectingRef.current = true;
          void goAfterSignIn();
          return;
        }

        const detail = await vr.json().catch(() => null);
        // The human presence receipt expired or was used: show the check again, not a failed sign-in.
        if (vr.status === 403 && detail?.detail === "human_gate" && humanGateEnabled()) {
          setGatePassed(false);
          setSignError(null);
          setAuthStatus("idle");
          signingRef.current = false;
          return;
        }
        setSignError(detail?.error || t("Your signature could not be verified. Try again."));
        setAuthStatus("failed");
        signingRef.current = false;
      } catch (e: unknown) {
        if (stale()) return;
        console.warn("[SIWE] signature did not complete:", (e as { message?: string })?.message);
        setSignError(t(SIGN_MESSAGES[classifySignError(e)]));
        setSignErrorDetail(t(signErrorDetailOf(e, activeConnector?.name)));
        setAuthStatus("failed");
        signingRef.current = false;
      }
    })();
  }, [mounted, legacyWalletMode, accountStatus, address, authStatus, chainId, signMessageAsync, setLinked, activeConnector, gatePassed]);

  /* ── Auto-heal / Resume when returning from wallet app ────────────────── */
  useEffect(() => {
    const onVisibilityChange = async () => {
      if (typeof document === "undefined" || document.visibilityState !== "visible") return;
      if (redirectingRef.current) return;

      // 0. Purge pending state if user has been away or stuck for > 45 seconds
      const wakeupTs = localStorage.getItem("system_pending_wakeup_ts");
      if (wakeupTs && Date.now() - parseInt(wakeupTs, 10) > 45_000) {
        setPendingWallet(null);
        setMobileDeepLink(null);
        localStorage.removeItem("system_pending_wakeup");
        localStorage.removeItem("system_pending_wakeup_ts");
      }

      // 1. Check if session was completed in background or already valid.
      //    On mobile, the user just returned from the wallet app — give the
      //    browser 800ms to deliver the response cookies before we check.
      //    Without this delay, the fetch races the cookie write and returns 401.
      await new Promise((r) => setTimeout(r, 800));

      try {
        const r = await fetch("/api/auth/verify-session", { cache: "no-store", credentials: "include" });
        if (r.ok) {
          const d = await r.json();
          if (d.authenticated && d.user?.address && (await hasServerSession()) && allowAutoRedirect()) {
            setSignStep(3);
            setLinked(true);
            redirectingRef.current = true;
            void goAfterSignIn();
            return;
          }
        }
      } catch {}

      // 2. If stuck in failed state or hung in verifying (before a signature was requested) after tab
      //    background restore, enable auto-retry if still connected. A pending signature request is
      //    never abandoned here: the user is returning from the wallet and the same request is still
      //    awaited until its timeout. A failed attempt is restarted only by the "Try again" button.
      if (effectiveIsConnected && authStatus === "verifying" && !signPendingRef.current && Date.now() - signingStartTimeRef.current > 15_000) {
        signAttemptRef.current++; // abandon the hung request before a new one is made
        signingRef.current = false;
        setSignError(null);
        setAuthStatus("idle");
      }
    };

    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => document.removeEventListener("visibilitychange", onVisibilityChange);
  }, [effectiveIsConnected, authStatus, setLinked]);

  /* ── Actions ──────────────────────────────────────────────────────────── */
  const openAppKitSafe = useCallback(() => {
    try {
      (openAppKit as unknown as (o?: { view: string }) => void)({ view: "Connect" });
    } catch {
      try {
        openAppKit();
      } catch {
        try {
          const el = (document.querySelector("appkit-modal") || document.querySelector("w3m-modal")) as
            | (HTMLElement & { open?: boolean; openModal?: () => void })
            | null;
          if (el) {
            el.open = true;
            el.openModal?.();
          }
        } catch {
          /* no modal available */
        }
      }
    }
  }, [openAppKit]);

  const handleDesktopWallet = useCallback(
    (walletId: string) => {
      const w = DESKTOP_WALLETS.find((x) => x.id === walletId);
      if (!w) return;
      clearDisconnectGuard();
      const conn =
        connectors.find((c) => c.id === w.rdns) ||
        connectors.find((c) => c.name.toLowerCase().includes(walletId)) ||
        connectors.find((c) => c.id === "injected" || (c as { type?: string }).type === "injected");
      if (conn) {
        setPendingWallet({ id: w.id, name: w.name, logo: w.logo });
        if (w.id === "metamask") {
          // Ethereum only, so MetaMask does not pre-select Tron and refuse its own approval.
          void (async () => {
            try {
              const provider = (await conn.getProvider()) as Eip1193Like | undefined;
              if (provider?.request) {
                const scoped = await requestEvmOnlyAccounts(provider, wagmiConfig.chains.map((c) => c.id));
                if (scoped === "rejected") {
                  setPendingWallet(null);
                  toast.error(t("You declined the connection request."));
                  return;
                }
              }
            } catch {
              /* no provider yet: the usual connect below reports it */
            }
            connect({ connector: conn });
          })();
          return;
        }
        connect({ connector: conn });
      } else {
        openAppKitSafe();
        toast.info(t("{name} is not installed here. Scan the code with the {name2} app on your phone instead.", { name: w.name, name2: w.name }));
      }
    },
    [connect, connectors, openAppKitSafe, wagmiConfig],
  );

  const handleMobileWallet = useCallback(
    (_walletId: string) => {
      try {
        clearDisconnectGuard();
        localStorage.setItem("system_pending_wakeup", "1");
        localStorage.setItem("system_pending_wakeup_ts", Date.now().toString());
        // The wallet is chosen in the list now: "Open … to sign" follows the connected session's own
        // metadata (lib/wallet/mobileWallet.ts), not a brand tapped on an earlier visit.
        sessionStorage.removeItem("preferred_mobile_wallet");
        localStorage.removeItem("preferred_mobile_wallet");
      } catch {
        /* storage unavailable */
      }
      // Every wallet on a phone goes through the AppKit list, in Safari as in a wallet's own browser.
      // In MetaMask's browser, connecting its injected provider from this page directly did not bring a
      // working signature request, while choosing MetaMask in the list did (report of 14 Nov 2026).
      setPendingWallet(null);
      setMobileDeepLink(null);
      openAppKitSafe();
    },
    [openAppKitSafe],
  );

  const handleDisconnect = useCallback(() => {
    signAttemptRef.current++; // a signature arriving after Cancel is ignored
    stopQr();
    setView("choose");
    setPendingWallet(null);
    setMobileDeepLink(null);
    setSignLink(null);
    setSignReady(true);
    setAuthStatus("idle");
    setSignError(null);
    signingRef.current = false;
    toast.success(t("Signed out."));
    nuclearDisconnect();
  }, [nuclearDisconnect, stopQr]);

  const handleRetry = useCallback(() => {
    signingRef.current = false;
    setSignError(null);
    setMobileDeepLink(null);
    setSignLink(null);
    setAuthStatus("idle");
  }, []);

  /* ── G8 passkey account: no wallet, no MetaMask signature (lib/g8/passkeyAccount.ts) ── */
  const [passkeyBusy, setPasskeyBusy] = useState(false);
  // Safari on iOS opens Face ID only right after a tap: the modules, the PRF salt and the capability
  // check are ready before the tap, so the tap goes straight to WebAuthn (29 Nov 2026).
  const pkMods = useRef<{ pk: typeof import("@/lib/aztec/wallet/passkey"); g8: typeof import("@/lib/g8/passkeyAccount") } | null>(null);
  const pkAvailable = useRef<boolean | null>(null);
  // Safari gives no PRF when the passkey is created: one more tap reads it (see createPasskeyCredential).
  const pendingCred = useRef<ArrayBuffer | null>(null);
  const [secondTouch, setSecondTouch] = useState(false);
  // A returning person whose passkey is on another device adds this one (components/connect/AddThisDevice).
  const [noPasskeyHere, setNoPasskeyHere] = useState(false);
  // First screen (22 Dec 2026): an account opened here before, a sign-in no passkey answered, and a
  // ZKPassport check left half way (its panel is folded under "Other ways in").
  const [accountHere, setAccountHere] = useState(false);
  const [signinMiss, setSigninMiss] = useState(false);
  /** Creating the account ended without one: the window was closed, or the phone has nothing to lock it with. */
  const [createMiss, setCreateMiss] = useState(false);
  const [zkPending, setZkPending] = useState(false);
  useEffect(() => { setAccountHere(anyPasskeyAccountHere()); setZkPending(zkResumePending()); }, []);
  // The passkey opened another account than this person's (claim 409): shown above "Add this device".
  const [wrongAccount, setWrongAccount] = useState<string | null>(null);
  const expectedAccount = useRef<string | null>(null);
  // Link this phone to the account open on the computer (29 Nov 2026): the code from Settings →
  // Linked devices, scanned here or opened by the phone's camera as /connect#link=…
  const [linkInvite, setLinkInvite] = useState<string | null>(null);
  const [linkScanner, setLinkScanner] = useState(false);
  useEffect(() => {
    try {
      const inv = inviteFrom(window.location.hash);
      if (!inv) return;
      // Out of the address at once: the code is single use and should not stay in the history.
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
      setLinkInvite(inv);
    } catch { /* no invite */ }
  }, []);

  const loadPasskeyMods = useCallback(async () => {
    if (pkMods.current) return pkMods.current;
    const [pk, g8] = await Promise.all([import("@/lib/aztec/wallet/passkey"), import("@/lib/g8/passkeyAccount")]);
    pkMods.current = { pk, g8 };
    return pkMods.current;
  }, []);

  useEffect(() => {
    let off = false;
    (async () => {
      const { pk, g8 } = await loadPasskeyMods();
      void g8.prfSalt();
      const ok = await pk.passkeysAvailable().catch(() => true);
      if (!off) pkAvailable.current = ok;
    })().catch(() => {});
    return () => { off = true; };
  }, [loadPasskeyMods]);

  /** The passkey gave the account root: sign in, claim the ZKPassport identity, enter. */
  const finishSignIn = useCallback(async (prf: Uint8Array, afterSession?: () => Promise<void>, credentialId?: string): Promise<boolean> => {
    const { g8 } = await loadPasskeyMods();
    const account = await g8.accountFromPrf(prf);
    const res = await g8.siweWithAccount(account, {
      root: prf,
      fetch: window.fetch.bind(window),
      domain: window.location.hostname,
      origin: window.location.origin,
      buildMessage: signInMessage,
      extraBody: humanGateEnabled() ? { humanGateRequired: true } : undefined,
    });
    if (!res.ok) {
      if (res.status === 403 && res.detail === "human_gate") { setGatePassed(false); setAfterGate(() => () => {}); }
      toast.error(serverWords(res.error, t("We could not sign you in. Try again in a moment."), t));
      return false;
    }
    try {
      localStorage.setItem("system_session_v2", JSON.stringify({ wallet: res.address, exp: Date.now() + 604_800_000, source: "passkey" }));
      sessionStorage.setItem("system_wallet_addr", res.address);
      localStorage.setItem("system_wallet_addr", res.address);
      g8.markPasskeySession(res.address);
      // Which passkey opens this account here: later signatures (chat, private wallet) ask for it alone,
      // so on a phone two people share, the other person's passkey is never offered (6 Dec 2026).
      if (credentialId) g8.rememberPasskeyCredential(res.address, credentialId);
      clearDisconnectGuard();
    } catch { /* storage unavailable */ }
    if (afterSession) await afterSession().catch(() => {});
    // Sign-in with ZKPassport: the account just opened claims the identity verified a moment ago in
    // this browser (/api/personhood/claim), and the card is saved encrypted on this device.
    const claim = await fetch("/api/personhood/claim", { method: "POST", credentials: "include" }).catch(() => null);
    if (claim?.ok) {
      // The same document as before: the chat tells the contacts that this device is the same person (lib/same-person).
      keepTicket(((await claim.json().catch(() => null)) as { sameDocument?: string } | null)?.sameDocument);
      const id = takePendingIdentity();
      if (id) await saveLocalIdentity({ ...id, wallet: String(res.address).toLowerCase() }).catch(() => {});
    } else if (claim?.status === 409) {
      // 4 Dec 2026: the passkey opened an account that is not this person's (another passkey of this
      // site, an empty account made earlier). Leave it at once: going on sent the person to the
      // ZKPassport step of an account they can never verify, again and again. The verified request
      // is still there (the claim uses it up only on success), so the right passkey, or adding this
      // device, works without scanning the document again.
      const b = (await claim.json().catch(() => null)) as { otherWallet?: string } | null;
      await fetch("/api/siwe/logout", { method: "POST", credentials: "include" }).catch(() => {});
      try {
        localStorage.removeItem("system_session_v2");
        localStorage.removeItem("system_wallet_addr");
        sessionStorage.removeItem("system_wallet_addr");
      } catch { /* storage unavailable */ }
      setWrongAccount(b?.otherWallet || "");
      setNoPasskeyHere(true);
      pendingCred.current = null;
      return false;
    }
    if (!allowAutoRedirect()) { toast.error(t(LOOP_MESSAGE)); return false; }
    setLinked(true);
    redirectingRef.current = true;
    void goAfterSignIn();
    return true;
  }, [loadPasskeyMods, setLinked, t]);

  const handlePasskey = useCallback(async (mode: "signin" | "create", expected?: string | null) => {
    if (passkeyBusy) return;
    if (expected !== undefined) expectedAccount.current = expected ? expected.toLowerCase() : null;
    setPasskeyBusy(true);
    setSigninMiss(false);
    setCreateMiss(false);
    try {
      const { pk, g8 } = pkMods.current ?? (await loadPasskeyMods());
      const api = pk.browserWebAuthn();
      if (!api || pkAvailable.current === false) { toast.error(t("This browser cannot use passkeys here. Use a wallet instead.")); return; }
      const rpId = pk.passkeyRpId(window.location.hostname);
      let prf: Uint8Array;
      let credentialId = "";
      if (pendingCred.current) {
        ({ root: prf, credentialId } = await g8.unlockPasskeyAccountWithId(api, rpId, [pendingCred.current]));
      } else if (mode === "create") {
        // Named after the person ("Ledger Chat · Ana G."): two people on one phone tell their passkeys apart.
        const c = await g8.createPasskeyCredential(api, rpId, g8.passkeyLabelFor(pendingShortName()));
        // Kept until the account is open: if the connection fails now, the next touch uses this same
        // passkey instead of making a second one, and with it a second account.
        pendingCred.current = c.rawId;
        if (!c.prf) {
          setSecondTouch(true);
          return;
        }
        prf = c.prf;
        credentialId = c.credentialId;
      } else {
        // A returning person whose passkey is known on this device: only that passkey is offered.
        const want = expectedAccount.current;
        ({ root: prf, credentialId } = await g8.unlockPasskeyAccountWithId(api, rpId, want ? g8.knownPasskeysFor(want) : undefined));
      }
      // A returning person: the passkey must open the account this person already has. Another
      // passkey of this site would open a second, empty account; add this device instead.
      const want = mode === "signin" ? expectedAccount.current : null;
      if (want && (await g8.accountFromPrf(prf)).address.toLowerCase() !== want) {
        pendingCred.current = null;
        setSecondTouch(false);
        setNoPasskeyHere(true);
        return;
      }
      const opened = await finishSignIn(prf, undefined, credentialId || undefined);
      if (opened) pendingCred.current = null;
      setSecondTouch(!opened && !!pendingCred.current);
    } catch (e: unknown) {
      const m = String((e as { message?: string; name?: string })?.name || (e as { message?: string })?.message || "");
      const msg = String((e as { message?: string })?.message || "");
      if (pendingCred.current) setSecondTouch(true);
      // A remembered passkey that did not answer (deleted from the keychain): the next try offers them all.
      if (mode === "signin" && expectedAccount.current && !pendingCred.current) {
        try { (pkMods.current?.g8 ?? (await loadPasskeyMods()).g8).forgetPasskeyCredentials(expectedAccount.current); } catch { /* storage unavailable */ }
      }
      if (mode === "signin" && !pendingCred.current && /NotAllowed|Abort|CANCELLED|NO_PRF/.test(m + " " + msg)) {
        // No passkey of this account on this device (or Face ID closed): offer to add the device.
        // Opened from the first screen (chat first), no document was scanned and that offer is not on screen.
        if (chatWithoutDocument() && !expectedAccount.current) { setSigninMiss(true); return; }
        setNoPasskeyHere(true);
        return;
      }
      // The message of a toast is gone in seconds, and a phone without a screen lock fails the same way every time: say it, and leave it said.
      if (chatWithoutDocument() && mode === "create" && !pendingCred.current && /NotAllowed|Abort|CANCELLED|NotSupported/.test(m)) { setCreateMiss(true); return; }
      toast.error(/DEVICE_RECORD_UNAVAILABLE/.test(msg)
        ? t("Ledger Chat could not be reached to open the key of this passkey. Check your connection and try again.")
        : /DEVICE_RECORD/.test(msg)
          ? t("This passkey's saved key could not be opened. Add this device again from your other device.")
          : /NO_PRF/.test(m + " " + msg)
            ? t("This passkey cannot derive a secret. Use iCloud Keychain, Google Password Manager, 1Password or a security key with PRF.")
            : /NotAllowed|Abort|CANCELLED/.test(m) ? t("The passkey request was closed.")
              : /Failed to fetch|Load failed|NetworkError/i.test(msg) || navigator.onLine === false ? t("There is no connection with Ledger Chat. Your account is not lost: try again when the connection is back.")
                : t("We could not sign you in. Try again in a moment."));
    } finally {
      setPasskeyBusy(false);
    }
  }, [passkeyBusy, loadPasskeyMods, finishSignIn, t]);

  const handlePhone = useCallback(() => {
    if (isMobile) {
      setShowMobileScanner(true);
      return;
    }
    setView("qr");
    startQr();
  }, [isMobile, startQr]);

  const handleBack = useCallback(() => {
    stopQr();
    setView("choose");
  }, [stopQr]);

  const handleRefreshQr = useCallback(() => {
    qrRefreshesRef.current = 0;
    startQr();
  }, [startQr]);

  /* ── Stage ────────────────────────────────────────────────────────────── */
  // Test builds only (NEXT_PUBLIC_E2E_HARNESS, never set in production; the Dockerfile has no such ARG): /connect?e2e=connect
  // shows the sign-in card without the human check, so scripts/ui/screenshots.mjs can shoot it. The server still asks
  // for the check at sign-in; this only changes which card a test build draws.
  const e2eConnect = process.env.NEXT_PUBLIC_E2E_HARNESS === "1" && mounted && typeof window !== "undefined" && new URLSearchParams(window.location.search).get("e2e") === "connect";
  const needsGate = humanGateEnabled() && !gatePassed && !e2eConnect;
  const gated = (run: () => void) => { setCheckDone(false); if (needsGate) setAfterGate(() => run); else run(); };
  const choosePasskey = (mode: "signin" | "create") => gated(() => void handlePasskey(mode));
  const passGate = () => {
    setGatePassed(true);
    setAfterGate(null);
    if (afterGate && needsAnotherTouch()) setCheckDone(true); else afterGate?.();
  };
  // A button of the first screen pressed before this code had arrived (components/connect/ConnectFirst.tsx).
  const pressedEarly = useRef(choosePasskey);
  pressedEarly.current = choosePasskey;
  useEffect(() => { const mode = mounted ? takeFirstPress() : null; if (mode) pressedEarly.current(mode); }, [mounted]);

  if (!mounted) return <ConnectFirst signedIn={signedIn} />;

  let stage: ConnectStage = "choose";
  if (isLinked) stage = mounted && inVerifyStep() ? "verify" : "done";
  else if (effectiveIsConnected && authStatus === "failed") stage = "failed";
  else if (effectiveIsConnected) stage = "signing";
  else if (legacyWalletMode && pendingWallet && isPending) stage = "connecting";
  else if (view === "qr") stage = "qr";
  // The check stays first where the next step is not one of the two buttons: a wallet, a ZKPassport check under way, a code of another device.
  const checkFirst = !!afterGate || legacyWalletMode || !chatWithoutDocument() || !passkeyAccountsEnabled() || zkPending || !!linkInvite;
  if (((stage === "choose" && checkFirst) || (stage === "signing" && authStatus !== "verifying")) && needsGate) stage = "human_check";

  return (
    <>
      <ConnectView
        stage={stage}
        isMobile={isMobile}
        externalMobile={money && externalMobile}
        wallets={!money ? [] : isMobile ? (inAppWalletOption() ? [inAppWalletOption()!] : MOBILE_WALLETS) : DESKTOP_WALLETS}
        pendingWallet={pendingWallet}
        signStep={signStep}
        errorMessage={signError}
        errorDetail={signErrorDetail}
        mobileDeepLink={mobileDeepLink}
        signLink={signLink}
        signReady={signReady}
        signPreview={stage === "signing" ? signPreview : null}
        qr={qrData ? <BrandedQr value={qrData} title={t("Sign-in QR code")} /> : null}
        qrPin={qrPin}
        qrExpired={qrExpired}
        onWallet={(id) => (isMobile ? handleMobileWallet(id) : handleDesktopWallet(id))}
        onOtherWallets={openAppKitSafe}
        showOtherWallets={money && !isMobile}
        onPhone={handlePhone}
        // 8 Dec 2026: "Create a passkey on this device" sits under ZKPassport on every device and replaces the
        // phone-only "Scan the code from your computer" lower down (same scanner, same invite flow).
        onAddDevice={passkeyAccountsEnabled() ? () => setLinkScanner(true) : undefined}
        onBack={handleBack}
        onRetry={handleRetry}
        onDisconnect={handleDisconnect}
        onCancelPending={() => {
          setPendingWallet(null);
          setMobileDeepLink(null);
          const wc = connectors.find((c) => c.id === "walletConnect");
          wc?.disconnect?.().catch(() => {});
        }}
        onRefreshQr={handleRefreshQr}
        onLinkDevice={() => setShowMobileScanner(true)}
        onPasskey={passkeyAccountsEnabled() ? choosePasskey : undefined}
        passkeyBusy={passkeyBusy}
        chatFirst={chatWithoutDocument()}
        secondTouch={secondTouch}
        onStartOver={() => { pendingCred.current = null; setSecondTouch(false); }}
        accountHere={accountHere}
        signinMiss={signinMiss}
        createMiss={createMiss}
        waysOpen={noPasskeyHere || zkPending || waysWanted}
        onWays={needsGate ? () => gated(() => setWaysWanted(true)) : undefined}
        checkDone={checkDone}
        backupSite={typeof window !== "undefined" && isBackupHost(window.location.hostname)}
        humanGate={<HumanGateCard onPassed={passGate} onBack={afterGate ? () => setAfterGate(null) : undefined} />}
        verifyPanel={<PersonhoodVerify
          embedded
          onConfirm={(returning, account) => void handlePasskey(returning ? "signin" : "create", account ?? null)}
          confirmBusy={passkeyBusy}
          confirmLabel={secondTouch ? t("One more touch: confirm with Face ID") : undefined}
          confirmHint={secondTouch ? t("Your passkey is created. Safari asks for Face ID once more to finish opening your account.") : undefined}
          deviceSlot={noPasskeyHere ? (
            <>
              {wrongAccount !== null ? (
                <p role="alert" data-testid="wrong-passkey" style={{ margin: "0 0 12px", padding: "12px 14px", borderRadius: 14, background: "#fdeeec", color: "#a82e25", fontSize: 15, lineHeight: 1.45 }}>
                  {t("That passkey opens a different Ledger Chat account, so nothing was opened. Choose the passkey of your own account: if it is on your phone, choose \"Use a phone or tablet\" and scan the code. Or add this device below.")}
                </p>
              ) : null}
              <AddThisDevice
                expectedWallet={expectedAccount.current}
                busy={passkeyBusy}
                onRoot={finishSignIn}
                onRetry={() => { setNoPasskeyHere(false); setWrongAccount(null); void handlePasskey("signin"); }}
              />
            </>
          ) : undefined}
        />}
        showLegacyWallets={money && legacyWalletMode}
        ethereumAccess={money && ethereumAccessOpen()}
        ethereumExits={money && ethereumExitsOnly()}
      />

      {linkScanner ? (
        <DynamicPhoneLinkScanner
          isOpen={linkScanner}
          onClose={() => setLinkScanner(false)}
          onInvite={(inv) => { setLinkScanner(false); setLinkInvite(inv); }}
        />
      ) : null}
      {/* The server asks for the check before it opens the account, so it comes before the code is spent. */}
      {linkInvite && !needsGate ? (
        <PhoneLinkScreen
          invite={linkInvite}
          busy={passkeyBusy}
          onRoot={finishSignIn}
          onCancel={() => setLinkInvite(null)}
          // Design 029: a spent code opens the scanner again for a new one.
          onScanAgain={() => { setLinkInvite(null); setLinkScanner(true); }}
        />
      ) : null}

      {isMobile && (
        <DynamicUniversalScanModal
          isOpen={showMobileScanner}
          onClose={() => setShowMobileScanner(false)}
          address={address ?? ""}
          mode="session-only"
          onScan={() => {
            setShowMobileScanner(false);
            toast.success(t("The other device is now signed in."));
          }}
        />
      )}

      {/* AppKit's web component, used by the mobile wallet hand-off. Nobody sees it, so the keyboard does not stop on it (inert), and the
          Android app, which has no wallet, does not have a «Connect Wallet» button at all. */}
      {money && (
        <div aria-hidden="true" inert style={{ position: "absolute", opacity: 0, width: 1, height: 1, pointerEvents: "none", overflow: "hidden" }}>
          {/* @ts-ignore AppKit registers this custom element at runtime */}
          <appkit-button />
        </div>
      )}
    </>
  );
}
