"use client";

import React, { useEffect, useState } from "react";
import { X, Download, Share, Bell } from "lucide-react";
import { Sheet, PrimaryButton } from "@/components/chat/ui/kit";
import { useT } from '@/lib/i18n/client';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export function PWAInstallBanner() {
  const t = useT();
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [show, setShow] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [steps, setSteps] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;

    // Check if already in standalone PWA mode
    const isStandalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;

    if (isStandalone) return;

    // Check if dismissed recently (within 7 days)
    const dismissedAt = localStorage.getItem("hl_pwa_dismissed");
    if (dismissedAt && Date.now() - parseInt(dismissedAt, 10) < 7 * 86400000) {
      return;
    }

    const ua = window.navigator.userAgent;
    const isIosDevice = /iPhone|iPad|iPod/i.test(ua);
    setIsIOS(isIosDevice);

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
      // Only show banner if user has an active session
      const hasSession =
        document.cookie.includes("system_handshake=") ||
        Boolean(localStorage.getItem("system_session_v2"));
      if (hasSession) {
        setShow(true);
      }
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);

    // For iOS users with an active session, show the helpful Share prompt
    if (isIosDevice) {
      const hasSession =
        document.cookie.includes("system_handshake=") ||
        Boolean(localStorage.getItem("system_session_v2"));
      if (hasSession) {
        const timer = setTimeout(() => setShow(true), 3500);
        return () => clearTimeout(timer);
      }
    }

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
    };
  }, []);

  if (!show) return null;

  const handleInstallClick = async () => {
    if (installPrompt) {
      await installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      if (choice.outcome === "accepted") {
        setShow(false);
      }
    }
  };

  const handleDismiss = () => {
    setShow(false);
    localStorage.setItem("hl_pwa_dismissed", Date.now().toString());
  };

  // Design 293 (14 Dec 2026): a light card on the norm's tokens; on iPhone, "How" opens the three
  // steps, because Safari has no install button a page can call.
  return (
    <>
      <div
        role="region"
        aria-label={t("Install Ledger Chat")}
        data-testid="pwa-install"
        className="ld-card"
        style={{
          position: "fixed",
          bottom: "max(16px, env(safe-area-inset-bottom, 16px))",
          left: "16px",
          right: "16px",
          maxWidth: "420px",
          margin: "0 auto",
          zIndex: 9999,
          padding: "12px 12px 12px 14px",
          display: "flex",
          alignItems: "center",
          gap: "12px",
          boxShadow: "0 12px 32px rgba(16, 24, 40, 0.16)",
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/apple-touch-icon.png" alt="" width={40} height={40} style={{ borderRadius: "10px", flexShrink: 0 }} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <p className="ld-body" style={{ fontWeight: 600 }}>{t("Install Ledger Chat")}</p>
          <p className="ld-small">{t("Open it from your home screen, like an app.")}</p>
        </div>
        {isIOS ? (
          <button type="button" onClick={() => setSteps(true)} className="ld-btn ld-btn--secondary ld-btn--compact" style={{ width: "auto" }}>
            {t("How")}
          </button>
        ) : installPrompt ? (
          <button type="button" onClick={handleInstallClick} className="ld-btn ld-btn--primary" style={{ width: "auto", minHeight: 36, padding: "0 14px" }}>
            <Download size={14} strokeWidth={2.2} aria-hidden="true" />{t("Install")}
          </button>
        ) : null}
        <button type="button" onClick={handleDismiss} aria-label={t("Dismiss")} className="ld-icon-btn">
          <X size={16} strokeWidth={2.2} />
        </button>
      </div>
      <Sheet
        open={steps}
        onClose={() => setSteps(false)}
        title={t("Install Ledger Chat")}
        footer={<PrimaryButton className="w-full" onClick={() => { setSteps(false); handleDismiss(); }}>{t("Got it")}</PrimaryButton>}
      >
        <div className="px-5 pb-4 flex flex-col gap-3" data-testid="pwa-install-steps">
          <ol className="ld-card ld-card--pad list-decimal pl-9 space-y-2 ld-body">
            <li><span className="inline-flex items-center gap-1">{t("Tap Share in Safari's bar")} <Share size={14} strokeWidth={2.2} aria-hidden="true" /></span></li>
            <li>{t("Choose \"Add to Home Screen\".")}</li>
            <li>{t("Open Ledger Chat from the new icon.")}</li>
          </ol>
          <div className="ld-note"><span style={{ flex: "none", marginTop: 2 }}><Bell size={16} aria-hidden="true" /></span><span>{t("On iPhone, notifications only work when the app is added to the Home Screen.")}</span></div>
        </div>
      </Sheet>
    </>
  );
}

export default PWAInstallBanner;
