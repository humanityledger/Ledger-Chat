"use client";

import { useEffect } from "react";
import { AlertTriangle } from "lucide-react";
import Link from "next/link";
import { isChunkLoadError, reloadForFreshChunks } from "@/lib/errors/chunk-recovery";
import { useT } from '@/lib/i18n/client';

export default function ChatError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const t = useT();
  useEffect(() => {
    console.error("[LedgerChat] Rendering fault:", error);

    // A chunk that failed to load (a deploy, or iOS cutting the network while the person was in the
    // wallet app): reload once the page is in front (lib/errors/chunk-recovery.ts).
    if (isChunkLoadError(error)) {
      reloadForFreshChunks();
      return;
    }

    // Wallet provider crash: reload once. It no longer signs the person out: any error whose message
    // contained "timeout" or "socket" (an XMTP or network timeout too) used to mark the tab signed out and
    // send them to /connect, the same bug app/global-error.tsx dropped earlier.
    const msg = (error?.message || "").toLowerCase();
    const isWalletCrash =
      msg.includes("wagmi") ||
      msg.includes("walletconnect") ||
      msg.includes("connector") ||
      msg.includes("appkit");
    if (isWalletCrash) {
      const key = "chat_provider_reload_attempted";
      try {
        if (sessionStorage.getItem(key)) {
          sessionStorage.removeItem(key);
          return;
        }
        sessionStorage.setItem(key, "1");
      } catch {
        return;
      }
      setTimeout(() => window.location.reload(), 100);
    }
  }, [error]);

  // The same screen as app/error.tsx (design 286), with the chat's own sentence and the way back to sign-in.
  return (
    <div className="ld-page min-h-screen flex flex-col">
      <main className="flex-1 flex items-start md:items-center justify-center px-4 pt-8 pb-4">
        <div className="w-full max-w-[440px] text-center">
          <span className="mx-auto grid place-items-center h-16 w-16 rounded-full bg-[#fdeeec] text-[#c0362c]" aria-hidden="true"><AlertTriangle size={28} strokeWidth={2} /></span>
          <h1 className="ld-display" style={{ marginTop: 16 }}>{t("Something went wrong")}</h1>
          <p className="ld-meta" style={{ marginTop: 8, fontSize: 15, lineHeight: "22px" }}>
            {t("The chat stopped because of an unexpected error. Your wallet, keys and messages are not affected.")}
          </p>
          {error.digest ? (
            <div className="ld-card ld-card--pad text-left" style={{ marginTop: 24 }}>
              <p className="ld-meta">{t("Code for support")}</p>
              <p className="ld-body font-mono break-all" style={{ marginTop: 2 }}>{error.digest}</p>
            </div>
          ) : null}
          {process.env.NODE_ENV !== "production" ? <p className="ld-note text-left font-mono text-[12px] break-words" style={{ marginTop: 12 }}>{error.message}</p> : null}
          <Link href="/connect" className="mt-5 inline-flex min-h-[44px] items-center text-[14px] font-semibold text-[#141900] underline underline-offset-4">{t("Reconnect wallet")}</Link>
        </div>
      </main>
      <div className="ld-bar" style={{ paddingBottom: "max(20px, env(safe-area-inset-bottom))" }}>
        <div className="flex gap-2 max-w-[440px] mx-auto">
          <Link href="/" className="ld-btn ld-btn--secondary" style={{ flex: 1, height: 48, fontSize: 15 }}>{t("Home")}</Link>
          <button type="button" onClick={() => reset()} className="ld-btn ld-btn--primary" style={{ flex: 1 }}>{t("Try again")}</button>
        </div>
      </div>
    </div>
  );
}
