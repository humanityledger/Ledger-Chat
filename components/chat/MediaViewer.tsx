'use client';

/**
 * Design 067: the photo viewer. Dark screen with who sent it and when, the photo, and the actions
 * this app really has for a photo: Reply (quotes the message in the composer) and Save (download).
 * Forward and Delete stay in the message menu: forwarding sends only the text preview, not the photo.
 * Escape, the close button or a tap outside the photo close it. It fades in once and not at all
 * with reduced motion (ld-m-fade).
 */

import React, { useEffect, useId } from 'react';
import { createPortal } from 'react-dom';
import { CornerUpLeft, Download, X } from 'lucide-react';
import { useT } from '@/lib/i18n/client';

export interface MediaViewerProps {
  url: string;
  /** Who sent it; falls back to "Photo". */
  title: string;
  /** Chat (in groups) and time. */
  meta?: string;
  onClose: () => void;
  /** Present only when the photo is a message that can be quoted. */
  onReply?: () => void;
}

const ACTION = 'flex flex-col items-center justify-center gap-1.5 min-w-[64px] min-h-[56px] px-2 rounded-xl text-[12.5px] leading-[17px] text-[#f2ede4] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#f2ede4]';

export function MediaViewer({ url, title, meta, onClose, onReply }: MediaViewerProps) {
  const t = useT();
  const titleId = useId();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  if (typeof document === 'undefined') return null;
  const stop = (e: React.MouseEvent) => e.stopPropagation();

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      data-media-viewer=""
      className="ld-m-fade fixed inset-0 z-[99999] flex flex-col bg-[#141900]"
      onClick={onClose}
    >
      <header
        className="flex-none flex items-center gap-2 px-2 border-b border-[#292e17]"
        style={{ minHeight: 64, paddingTop: 'max(8px, env(safe-area-inset-top, 8px))', paddingBottom: 8 }}
        onClick={stop}
      >
        <button type="button" className="ld-icon-btn text-white" aria-label={t('Close')} onClick={onClose} autoFocus>
          <X size={20} strokeWidth={2} aria-hidden="true" />
        </button>
        <div className="flex-1 min-w-0">
          <h1 id={titleId} className="ld-title truncate !text-white">{title || t('Photo')}</h1>
          {meta ? <p className="ld-meta truncate !text-[#93958a]">{meta}</p> : null}
        </div>
      </header>

      <div className="flex-1 min-h-0 flex items-center justify-center p-4">
        <img decoding="async" src={url} alt={t('Photo')} className="max-w-full max-h-full object-contain rounded-xl select-none" onClick={stop} />
      </div>

      <div
        className="flex-none flex justify-around gap-2 px-4 pt-3 border-t border-[#292e17]"
        style={{ paddingBottom: 'max(20px, env(safe-area-inset-bottom, 20px))' }}
        onClick={stop}
      >
        {onReply ? (
          <button type="button" className={ACTION} onClick={onReply}>
            <CornerUpLeft size={22} strokeWidth={1.9} aria-hidden="true" />
            {t('Reply')}
          </button>
        ) : null}
        <a href={url} download="ledger-chat-photo" target="_blank" rel="noopener noreferrer" className={ACTION}>
          <Download size={22} strokeWidth={1.9} aria-hidden="true" />
          {t('Save')}
        </a>
      </div>
    </div>,
    document.body,
  );
}
