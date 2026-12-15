'use client';

/**
 * components/chat/LargeFileBubble.tsx
 *
 * A file sent in encrypted pieces (lib/chat/large-file.ts). It is never opened inside the chat:
 * the person downloads it, each piece is checked and decrypted on this device, and the result goes
 * straight to a file they choose (Chrome and Edge) or to a download (other browsers). Nothing is
 * rendered from it, so a file that lies about its type cannot run here.
 */
import React from 'react';
import { AlertTriangle, CheckCircle2, Download, FileText, Lock, X } from 'lucide-react';
import { blobSink, diskSink, formatBytes, receiveLargeFile, type LargeFileMessage } from '@/lib/chat/large-file';
import { largeFileProgress } from '@/lib/chat/large-file-view';
import { useT } from '@/lib/i18n/client';

export function LargeFileBubble({ file, isMe }: { file: LargeFileMessage; isMe: boolean }) {
  const t = useT();
  const [state, setState] = React.useState<'idle' | 'loading' | 'done' | 'error'>('idle');
  const [done, setDone] = React.useState(0);
  const [error, setError] = React.useState('');
  const ctrl = React.useRef<AbortController | null>(null);
  // Design 059: the tail corner of a bubble, on the ld-card's 16 px radius.
  const corner: React.CSSProperties = isMe ? { borderBottomRightRadius: 6 } : { borderBottomLeftRadius: 6 };
  const { pct, piecesDone, pieces } = largeFileProgress(file.contentLength, done, file.pieceBytes);

  const start = async () => {
    setError('');
    setDone(0);
    ctrl.current = new AbortController();
    let sink;
    try {
      sink = (await diskSink(file.filename)) ?? blobSink(file.mimeType);
    } catch {
      return; // the person closed the save dialog
    }
    setState('loading');
    try {
      const blob = await receiveLargeFile(file, sink, { signal: ctrl.current.signal, onProgress: (p) => setDone(p.done) });
      if (blob) {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = file.filename;
        a.rel = 'noopener';
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 60_000);
      }
      setState('done');
    } catch (e) {
      setState('error');
      setError(e instanceof Error && e.message !== 'Cancelled' ? e.message : t("Download cancelled"));
    }
  };

  // Design 059 (receiving side): the file, its size and that it comes in pieces; while it downloads,
  // a bar, bytes and pieces, and what is happening as an icon and a word; one labelled action.
  return (
    <div className="ld-card ld-card--pad w-[304px] max-w-full" style={corner} data-large-file={state}>
      <div className="flex items-center gap-3">
        <span className="ld-row__icon" aria-hidden="true">
          <FileText size={18} strokeWidth={1.8} />
        </span>
        <span className="flex flex-col min-w-0 flex-1">
          <span className="ld-body truncate" style={{ fontWeight: 500 }} title={file.filename}>{file.filename}</span>
          <span className="ld-small tabular-nums">
            {state === 'loading'
              ? t("{done} of {total} · {piecesDone} of {pieces} pieces", { done: formatBytes(done), total: formatBytes(file.contentLength), piecesDone, pieces })
              : t("{size} · downloads in pieces", { size: formatBytes(file.contentLength) })}
          </span>
        </span>
      </div>
      {state === 'loading' && (
        <div className="mt-3" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={t("Download progress")}>
          <div className="h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--ld-subtle)' }}>
            <div className="h-full" style={{ width: `${pct}%`, background: 'var(--ld-ink)' }} />
          </div>
        </div>
      )}
      <div className="mt-2.5">
        {state === 'loading' ? (
          <span className="ld-status ld-status--muted" role="status"><Lock size={14} strokeWidth={2} aria-hidden="true" />{t("Decrypting on this device")}</span>
        ) : state === 'done' ? (
          <span className="ld-status ld-status--ok" role="status" style={{ alignItems: 'flex-start' }}><CheckCircle2 size={14} strokeWidth={2} aria-hidden="true" style={{ marginTop: 2 }} />{t("Saved. Every piece was checked before it was decrypted.")}</span>
        ) : state === 'error' ? (
          <span className="ld-status ld-status--danger" role="alert" style={{ alignItems: 'flex-start' }}><AlertTriangle size={14} strokeWidth={2} aria-hidden="true" style={{ marginTop: 2 }} />{error}</span>
        ) : (
          <span className="ld-status ld-status--muted"><Lock size={14} strokeWidth={2} aria-hidden="true" />{t("End-to-end encrypted")}</span>
        )}
      </div>
      <div className="mt-3 flex">
        {state === 'loading' ? (
          <button type="button" onClick={() => ctrl.current?.abort()} aria-label={t("Cancel download")} className="ld-btn ld-btn--secondary flex-1">
            <X size={16} strokeWidth={2} aria-hidden="true" />{t("Cancel")}
          </button>
        ) : (
          <button type="button" onClick={() => void start()} aria-label={t("Download {filename}", { filename: file.filename })} className="ld-btn ld-btn--secondary flex-1">
            <Download size={16} strokeWidth={2} aria-hidden="true" />{t("Download")}
          </button>
        )}
      </div>
    </div>
  );
}
