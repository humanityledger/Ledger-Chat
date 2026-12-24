'use client';

/**
 * A boundary around one zone of the screen (X-40 of docs/plan/PROMPT_MEJORAS_Y_ESCALA_2026-12-23.md,
 * 23 Dec 2026). When something inside a panel throws while drawing, only that panel is replaced by a
 * short notice with "Try again" (and "Close" when the panel can be closed); the chat behind it keeps
 * working. Before, the error climbed to GlobalErrorBoundary or app/error.tsx and the whole app gave
 * way to an error page.
 *
 * The notice never shows the error's own text (it can be technical or carry data): only a short
 * reference that is also written to the console with the zone, so a report can be matched to it.
 *
 * 24 Dec 2026 (the operator, iPhone): the chat did not download when the page opened, and the notice stayed
 * alone in a corner of an empty screen. "Try again" could not work: React keeps a failed download for ever.
 *  - A piece that did not download: the page is loaded again by itself (lib/errors/chunk-recovery.ts, with
 *    its limit), and "Try again" loads it too.
 *  - `page`, for the boundary around everything: any other failure is drawn once more by itself; if it fails
 *    again, the full error screen (app/error.tsx), not the small notice.
 *  - Every failure leaves a line in the server log (lib/errors/report-crash.ts).
 */
import React, { Component, ErrorInfo, ReactNode } from 'react';
import { t } from '@/lib/i18n/client';
import ErrorPage from '@/app/error';
import { BootMark } from '@/components/layout/BootMark';
import { isChunkLoadError, reloadForFreshChunks } from '@/lib/errors/chunk-recovery';
import { reportCrash } from '@/lib/errors/report-crash';

interface Props {
    children: ReactNode;
    /** Shown instead of the default notice. */
    fallback?: ReactNode;
    /** Which part of the screen this is, for the console ("contact-info", "requests"…). */
    zone?: string;
    /** The panel can be closed: the notice offers "Close" too. */
    onClose?: () => void;
    /** Draw the notice as a floating card (for panels that cover the screen). */
    floating?: boolean;
    /** Around the whole page: the notice is the full error screen. */
    page?: boolean;
}

interface State {
    hasError: boolean;
    errorId: string | null;
    /** A piece of the app did not download: only loading the page again brings it. */
    chunk?: true;
    /** That load is on its way. */
    reloading?: true;
}

/** A short reference for one failure, e.g. "e-7k2q9x". Not secret and not tied to the person. */
export function newErrorId(random: () => number = Math.random): string {
    return 'e-' + Math.floor(random() * 36 ** 6).toString(36).padStart(6, '0');
}

export class SafeErrorBoundary extends Component<Props, State> {
    public state: State = { hasError: false, errorId: null };

    private drawnAgain = false;

    public static getDerivedStateFromError(error?: unknown): State {
        return { hasError: true, errorId: newErrorId(), ...(isChunkLoadError(error) ? { chunk: true as const } : {}) };
    }

    public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
        console.error(`[zone:${this.props.zone ?? 'unnamed'}] ${this.state.errorId ?? ''} drawing failed:`, error, errorInfo?.componentStack);
        reportCrash(this.props.zone ?? 'unnamed', error);
        if (isChunkLoadError(error)) {
            if (reloadForFreshChunks()) this.setState({ reloading: true });
        } else if (this.props.page && !this.drawnAgain) {
            this.drawnAgain = true;
            this.retry();
        }
    }

    private retry = () => {
        if (this.state.chunk) { window.location.reload(); return; }
        this.setState({ hasError: false, errorId: null });
    };

    public render() {
        if (!this.state.hasError) return this.props.children;
        if (this.props.fallback) return this.props.fallback;
        const { onClose, floating, zone, page } = this.props;
        if (page && this.state.reloading) return <div className="fixed inset-0 grid place-items-center"><BootMark label={t("Loading")} /></div>;
        if (page) return <ErrorPage error={Object.assign(new Error(''), { digest: this.state.errorId ?? undefined })} reset={this.retry} />;
        const card = (
            <div
                role="alert"
                data-testid="zone-error"
                data-zone={zone}
                className="p-4 rounded-2xl text-sm"
                style={{ background: 'var(--hl-bg)', color: 'var(--hl-ink)', border: '1px solid var(--hl-border-strong)', maxWidth: 360 }}
            >
                <div className="font-semibold mb-1">{t("Something went wrong")}</div>
                <div className="text-xs tabular-nums" style={{ color: 'var(--hl-ink-3)' }}>{this.state.errorId}</div>
                <div className="mt-3 flex gap-3">
                    <button type="button" onClick={this.retry} className="text-sm font-semibold underline">
                        {t("Try again")}
                    </button>
                    {onClose ? (
                        <button type="button" onClick={onClose} className="text-sm underline opacity-80">
                            {t("Close")}
                        </button>
                    ) : null}
                </div>
            </div>
        );
        if (!floating) return card;
        return (
            <div style={{ position: 'fixed', left: 0, right: 0, bottom: 24, display: 'flex', justifyContent: 'center', zIndex: 1000, padding: '0 16px' }}>
                {card}
            </div>
        );
    }
}
