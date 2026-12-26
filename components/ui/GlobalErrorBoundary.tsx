"use client";

import React, { Component, ErrorInfo, ReactNode } from "react";
import { t } from '@/lib/i18n/client';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error?: Error;
  errorCount: number;
}

export class GlobalErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    errorCount: 0,
  };

  public static getDerivedStateFromError(error: Error): Partial<State> {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error("[Global Error Boundary] Caught exception:", error, errorInfo);
    this.setState(prev => ({ errorCount: prev.errorCount + 1 }));
  }

  private handleReset = () => {
    this.setState({ hasError: false, error: undefined });
    // Clear any stale wagmi / appkit state that could be causing the crash
    try { sessionStorage.removeItem('WAGMI_CONNECTED'); } catch {}
    try { sessionStorage.removeItem('__enclave_clearance_v2__'); } catch {}
    window.location.reload();
  };

  private handleGoConnect = () => {
    // Purge everything to break the reload loop
    try { sessionStorage.clear(); } catch {}
    try { localStorage.removeItem('__disconnected__'); } catch {}
    try { localStorage.removeItem('system_session_v2'); } catch {}
    
    if (window.location.pathname === "/connect") {
      window.location.href = "/?t=" + Date.now();
    } else {
      window.location.href = "/connect";
    }
  };

  private handleGoHome = () => {
    window.location.href = "/";
  };

  public render() {
    if (this.state.hasError) {
      const errorMsg = this.state.error?.message || "Unknown module error";
      // Check if this looks like a ChunkLoad error (stale deployment)
      const isChunkError = /chunk|dynamically imported|loading chunk/i.test(errorMsg);
      if (isChunkError) return <UpdateNotice message={errorMsg} onUpdate={this.handleReset} onSignIn={this.handleGoConnect} />;

      // The same screen as app/error.tsx (design 286): what happened, that nothing was touched, and the ways on.
      return (
        <div className="ld-page min-h-screen flex flex-col">
          <main id="main-content" className="flex-1 flex items-start md:items-center justify-center px-4 pt-8 pb-4">
            <div className="w-full max-w-[440px] text-center">
              <span className="mx-auto grid place-items-center h-16 w-16 rounded-full bg-[#fdeeec] text-[#c0362c]" aria-hidden="true">
                <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="9" /><path d="M12 8v5M12 16h.01" /></svg>
              </span>
              <h1 className="ld-display" style={{ marginTop: 16 }}>{t("Something went wrong")}</h1>
              <p className="ld-meta" style={{ marginTop: 8, fontSize: 15, lineHeight: "22px" }}>{t("This page hit an unexpected error. Your wallet, keys and messages are not affected.")}</p>
              <div className="ld-card ld-card--pad text-left" style={{ marginTop: 24 }}>
                <p className="ld-meta">{t("Code for support")}</p>
                <p className="ld-body font-mono text-[12px] break-all" style={{ marginTop: 2 }}>{errorMsg.slice(0, 120)}</p>
              </div>
              <button type="button" onClick={this.handleGoConnect} className="mt-5 inline-flex min-h-[44px] items-center text-[14px] font-semibold text-[#141900] underline underline-offset-4">{t("Reconnect wallet")}</button>
            </div>
          </main>
          <div className="ld-bar" style={{ paddingBottom: "max(20px, env(safe-area-inset-bottom))" }}>
            <div className="flex gap-2 max-w-[440px] mx-auto">
              <button type="button" onClick={this.handleGoHome} className="ld-btn ld-btn--secondary" style={{ flex: 1, height: 48, fontSize: 15 }}>{t("Home")}</button>
              <button type="button" onClick={this.handleReset} className="ld-btn ld-btn--primary" style={{ flex: 1 }}>{t("Try again")}</button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

/**
 * Design 287 (update notice), shown when part of the page's code cannot be loaded: usually a new
 * version was published after the page was opened. Its two ways on are the ones this boundary always
 * had: reload (the new version) and the sign in page with this tab's state cleared (the way out of a
 * reload loop). Left out of the board, because nothing backs them: "includes security fixes",
 * "nothing is lost" and "Later" (the page cannot go on without the missing code). "What changed"
 * opens the public changelog. The error text is shown only while developing, as in app/error.tsx.
 */
function UpdateNotice({ message, onUpdate, onSignIn }: { message: string; onUpdate: () => void; onSignIn: () => void }) {
  const dev = process.env.NODE_ENV !== 'production';
  return (
    <div className="ld-page min-h-screen flex flex-col" data-testid="update-notice">
      <main id="main-content" className="flex-1 flex items-start md:items-center justify-center px-4 pt-8 pb-4">
        <div className="w-full max-w-[440px] text-center">
          <span
            className="mx-auto flex items-center justify-center"
            style={{ width: 64, height: 64, borderRadius: 32, background: 'var(--ld-subtle)', color: 'var(--ld-ink)' }}
            aria-hidden="true"
          >
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 12a9 9 0 1 1-2.64-6.36" />
              <path d="M21 4v5h-5" />
            </svg>
          </span>
          <h1 className="ld-display" style={{ marginTop: 16 }}>{t('Update Ledger Chat')}</h1>
          <p className="ld-meta" style={{ marginTop: 8, fontSize: 15, lineHeight: '22px' }}>
            {t('Part of this page could not be loaded. This usually means a new version was published after you opened it. Updating reloads the page.')}
          </p>
          {/* A full page load, not a client-side Link: the old build cannot load the new route's code. */}
          <button type="button" onClick={() => { window.location.href = '/docs/changelog'; }} className="ld-btn ld-btn--text" style={{ marginTop: 8 }}>
            {t('What changed')}
          </button>
          {dev && message ? (
            <p className="ld-note text-left" style={{ marginTop: 12, fontFamily: 'var(--hl-font-mono)', fontSize: 12, wordBreak: 'break-word' }}>
              {message.slice(0, 160)}
            </p>
          ) : null}
        </div>
      </main>
      <div className="ld-bar" style={{ paddingBottom: 'max(20px, env(safe-area-inset-bottom))' }}>
        <div className="flex gap-2 max-w-[440px] mx-auto">
          <button type="button" onClick={onSignIn} className="ld-btn ld-btn--secondary" style={{ flex: 1, height: 48, fontSize: 15 }}>
            {t('Go to sign in')}
          </button>
          <button type="button" onClick={onUpdate} className="ld-btn ld-btn--primary" style={{ flex: 1 }}>
            {t('Update now')}
          </button>
        </div>
      </div>
    </div>
  );
}
