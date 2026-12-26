'use client';
/**
 * Design 088 «PDF viewer» (26 Dec 2026; the operator chose form C of docs/plan/fichas/088-visor-de-pdf.md,
 * with at most 50 pages drawn). Opens over the chat when a person taps a PDF.
 *
 *   header       Back, the file name, «Page N of M · size», Download and, where the system can hand a
 *                file to another app, «Open with…» (after saying it leaves unencrypted)
 *   pages        drawn one under the other on this device by pdf.js (lib/chat/pdf-loader.ts), from
 *                the bytes already decrypted; a page is drawn when it comes near the screen
 *   search       «Search in the PDF» lists the pages that hold the words; tapping one goes there
 *   limits       above PDF_MAX_PAGES the rest is a download; a damaged or locked PDF says so and
 *                offers the download
 *
 * Not from the board: links inside the PDF do nothing (the pages are drawn as pictures, so no link
 * can take anyone out of the app), and matches are not highlighted on the page.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, Download, Search, Share2 } from 'lucide-react';
import { useT } from '@/lib/i18n/client';
import { LdHeader, LdNote } from '@/components/ledger-ds';
import { ConfirmDialog } from '@/components/chat/ui/ConfirmDialog';
import { useBackLayer } from '@/hooks/useMobileBackStack';
import { PDF_MAX_PAGES, canShareFile, formatFileSize, pagesShown, searchPages } from '@/lib/chat/pdf-viewer';
import type { PdfDocument } from '@/lib/chat/pdf-loader';

type Phase = 'opening' | 'ready' | 'damaged' | 'locked';

function PdfPage({ doc, n, onVisible }: { doc: PdfDocument; n: number; onVisible: (n: number) => void }) {
  const tr = useT();
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [near, setNear] = useState(n <= 2);
  const [ratio, setRatio] = useState(1.414);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const el = box.current;
    if (!el || typeof IntersectionObserver === 'undefined') { setNear(true); return; }
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (e.isIntersecting) setNear(true);
        if (e.intersectionRatio >= 0.5) onVisible(n);
      }
    }, { rootMargin: '600px 0px', threshold: [0, 0.5] });
    io.observe(el);
    return () => io.disconnect();
  }, [n, onVisible]);

  useEffect(() => {
    if (!near) return;
    let cancelled = false;
    let task: { cancel: () => void; promise: Promise<unknown> } | null = null;
    (async () => {
      try {
        const page = await doc.getPage(n);
        if (cancelled) return;
        const base = page.getViewport({ scale: 1 });
        setRatio(base.height / base.width);
        const width = box.current?.clientWidth || 360;
        const dpr = Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, 2);
        const viewport = page.getViewport({ scale: (width / base.width) * dpr });
        const c = canvas.current;
        const ctx = c?.getContext('2d');
        if (!c || !ctx) return;
        c.width = Math.floor(viewport.width);
        c.height = Math.floor(viewport.height);
        task = page.render({ canvas: c, canvasContext: ctx, viewport });
        await task.promise;
      } catch {
        if (!cancelled) setFailed(true);
      }
    })();
    return () => { cancelled = true; try { task?.cancel(); } catch {} };
  }, [near, doc, n]);

  return (
    <div ref={box} id={`pdf-page-${n}`} data-page={n} className="ld-card overflow-hidden" role="img" aria-label={tr("Page {page}", { page: n })} style={{ aspectRatio: `1 / ${ratio}` }}>
      {failed ? (
        <p className="ld-meta p-4 flex items-center gap-1.5"><AlertTriangle size={14} aria-hidden="true" />{tr("This page could not be drawn.")}</p>
      ) : (
        <canvas ref={canvas} className="block w-full h-full" />
      )}
    </div>
  );
}

export function PdfViewerSheet({ url, filename, bytes, onDownload, onClose }: {
  /** The decrypted PDF, as the object URL RemoteAttachmentBubble already holds. */
  url: string;
  filename: string;
  /** The size the message gives (contentLength). */
  bytes: number;
  onDownload: () => void;
  onClose: () => void;
}) {
  const tr = useT();
  const [phase, setPhase] = useState<Phase>('opening');
  const [doc, setDoc] = useState<PdfDocument | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [current, setCurrent] = useState(1);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<{ page: number; count: number }[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [askShare, setAskShare] = useState(false);
  const texts = useRef<string[] | null>(null);

  useBackLayer(true, onClose);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    let cancelled = false;
    let opened: PdfDocument | null = null;
    (async () => {
      try {
        const data = new Uint8Array(await (await fetch(url)).arrayBuffer());
        if (!cancelled) setFile(new File([data.slice() as BlobPart], filename, { type: 'application/pdf' }));
        const { openPdf, PdfLockedError } = await import('@/lib/chat/pdf-loader');
        try {
          opened = await openPdf(data);
        } catch (e) {
          if (!cancelled) setPhase(e instanceof PdfLockedError ? 'locked' : 'damaged');
          return;
        }
        if (cancelled) { void opened.destroy(); return; }
        setDoc(opened);
        setPhase('ready');
      } catch {
        if (!cancelled) setPhase('damaged');
      }
    })();
    return () => { cancelled = true; if (opened) void opened.destroy(); };
  }, [url, filename]);

  const total = doc?.numPages ?? 0;
  const { shown, overLimit } = pagesShown(total);
  const pages = useMemo(() => Array.from({ length: shown }, (_, i) => i + 1), [shown]);
  const onVisible = useCallback((n: number) => setCurrent(n), []);
  const shareable = canShareFile(typeof navigator === 'undefined' ? undefined : navigator, file);

  const runSearch = async () => {
    if (!doc || !query.trim()) { setResults(null); return; }
    setSearching(true);
    try {
      if (!texts.current) {
        const { pageText } = await import('@/lib/chat/pdf-loader');
        const all: string[] = [];
        for (const n of pages) all.push(await pageText(doc, n).catch(() => ''));
        texts.current = all;
      }
      setResults(searchPages(texts.current, query));
    } finally {
      setSearching(false);
    }
  };

  const goTo = (n: number) => document.getElementById(`pdf-page-${n}`)?.scrollIntoView({ block: 'start' });

  const share = async () => {
    setAskShare(false);
    if (!file) return;
    try { await navigator.share({ files: [file], title: filename }); } catch { /* the person closed the system sheet */ }
  };

  const subtitle = phase === 'ready'
    ? tr("Page {page} of {total} · {size}", { page: current, total, size: formatFileSize(bytes) })
    : formatFileSize(bytes);

  // Portaled out of the message, but React events still bubble to it: stop them here, so taps and
  // long presses in the viewer never reach the message's own handlers.
  const stop = (e: React.SyntheticEvent) => e.stopPropagation();
  const sheet = (
    <div className="contents" onClick={stop} onContextMenu={stop} onPointerDown={stop} onPointerUp={stop} onTouchStart={stop} onTouchEnd={stop} onMouseDown={stop} onDoubleClick={stop} onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Escape') { if (askShare) setAskShare(false); else onClose(); } }}>
    <div className="lg-scrim fixed inset-0 z-[100001] flex items-stretch justify-center" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={filename}
        data-testid="pdf-viewer"
        onClick={(e) => e.stopPropagation()}
        className="lg-sheet w-full max-w-3xl flex flex-col h-full"
      >
        <LdHeader
          title={filename}
          subtitle={subtitle}
          onBack={onClose}
          backLabel={tr("Back")}
          right={(
            <span className="flex items-center gap-1">
              {shareable && (
                <button type="button" className="ld-icon-btn" onClick={() => setAskShare(true)} aria-label={tr("Open with…")} data-testid="pdf-open-with">
                  <Share2 size={18} aria-hidden="true" />
                </button>
              )}
              <button type="button" className="ld-icon-btn" onClick={onDownload} aria-label={tr("Download")} data-testid="pdf-download">
                <Download size={18} aria-hidden="true" />
              </button>
            </span>
          )}
        />

        {phase === 'ready' && (
          <form
            className="px-4 py-2 flex items-center gap-2"
            style={{ borderBottom: '1px solid var(--ld-divider)' }}
            onSubmit={(e) => { e.preventDefault(); void runSearch(); }}
            role="search"
          >
            <label htmlFor="pdf-search" className="sr-only">{tr("Search in the PDF")}</label>
            <div className="flex-1 flex items-center h-11 px-3 gap-2 rounded-[10px] border bg-[var(--ld-surface)]" style={{ borderColor: 'var(--ld-control-line)' }}>
              <Search size={16} aria-hidden="true" style={{ color: 'var(--ld-text-3)' }} />
              <input id="pdf-search" type="search" value={query} onChange={(e) => { setQuery(e.target.value); setResults(null); }} placeholder={tr("Search in the PDF")} className="flex-1 min-w-0 bg-transparent outline-none ld-body" style={{ color: 'var(--ld-ink)' }} />
            </div>
            <button type="submit" className="ld-btn ld-btn--secondary" disabled={searching || !query.trim()}>{searching ? tr("Searching…") : tr("Search")}</button>
          </form>
        )}

        <div className="flex-1 overflow-y-auto px-4 py-4 flex flex-col gap-3" style={{ background: 'var(--ld-canvas)' }}>
          {results && (
            <div className="ld-card p-3" role="status" data-testid="pdf-results">
              {results.length === 0 ? (
                <p className="ld-meta">{overLimit ? tr("Not found in the first {max} pages.", { max: PDF_MAX_PAGES }) : tr("Not found in this PDF.")}</p>
              ) : (
                <>
                  <p className="ld-meta !mb-2">{tr("Pages with matches:")}</p>
                  <div className="flex flex-wrap gap-2">
                    {results.map((r) => (
                      <button key={r.page} type="button" className="ld-btn ld-btn--secondary" onClick={() => goTo(r.page)}>{tr("Page {page}", { page: r.page })}</button>
                    ))}
                  </div>
                </>
              )}
            </div>
          )}

          {phase === 'opening' && <p className="ld-meta" role="status">{tr("Opening the PDF on this device…")}</p>}
          {(phase === 'damaged' || phase === 'locked') && (
            <div className="ld-card p-4 flex flex-col gap-3" role="alert" data-testid="pdf-cannot-open">
              <p className="ld-body flex items-start gap-2" style={{ color: 'var(--ld-ink)' }}>
                <AlertTriangle size={18} aria-hidden="true" className="shrink-0 mt-0.5" style={{ color: 'var(--ld-warn)' }} />
                {phase === 'locked' ? tr("This PDF is protected with a password, so it cannot be opened here. You can download it.") : tr("This PDF cannot be opened. You can download it.")}
              </p>
              <button type="button" className="ld-btn ld-btn--primary" onClick={onDownload}>{tr("Download")}</button>
            </div>
          )}

          {doc && pages.map((n) => <PdfPage key={n} doc={doc} n={n} onVisible={onVisible} />)}

          {overLimit && (
            <LdNote>{tr("This PDF has {total} pages. Only the first {max} are shown here; download it to read the rest.", { total, max: PDF_MAX_PAGES })}</LdNote>
          )}
        </div>
      </div>
    </div>
    {/* Outside the scrim, so a tap in the dialog does not close the viewer. */}
    <ConfirmDialog
        open={askShare}
        title={tr("Open with another app?")}
        text={tr("The file leaves Ledger Chat unencrypted and goes to the app you choose.")}
        confirmLabel={tr("Open with…")}
        danger={false}
        onConfirm={() => void share()}
      onCancel={() => setAskShare(false)}
    />
    </div>
  );

  return typeof document === 'undefined' ? null : createPortal(sheet, document.body);
}
