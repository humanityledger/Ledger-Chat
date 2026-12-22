'use client';

/**
 * components/chat/SharedTextBanner.tsx: what another app shared into Ledger Chat (lib/chat/share-target.ts).
 *
 *   place="list"      above the chat list: open the chat to send it to, or discard it
 *   place="composer"  above the message box of the open chat: add it to this message, or discard it
 *
 * Nothing is sent from here. "Add to this message" only puts the words into the box.
 */
import React, { useEffect, useState } from 'react';
import { Share2, X } from 'lucide-react';
import { useT } from '@/lib/i18n/client';
import { clearPendingShare, onPendingShare, peekPendingShare } from '@/lib/chat/share-target';

const PREVIEW_CHARS = 140;

export function SharedTextBanner({ place, onInsert }: { place: 'list' | 'composer'; onInsert?: (text: string) => void }) {
  const t = useT();
  const [text, setText] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    peekPendingShare().then((s) => live && setText(s));
    const off = onPendingShare((s) => live && setText(s));
    // The address bar keeps only /chat: ?shared=1 has done its job once the share is read.
    try {
      const u = new URL(window.location.href);
      if (u.searchParams.get('shared') === '1') {
        u.searchParams.delete('shared');
        window.history.replaceState(window.history.state, '', u.pathname + (u.search || '') + u.hash);
      }
    } catch {
      /* keep the address as it is */
    }
    return () => {
      live = false;
      off();
    };
  }, []);

  if (!text) return null;
  const chars = Array.from(text);
  const preview = chars.length > PREVIEW_CHARS ? chars.slice(0, PREVIEW_CHARS).join('') + '…' : text;

  return (
    <div role="status" className="mx-3 mt-2 px-3 py-2.5 rounded-xl bg-white border border-black/10 flex items-start gap-3">
      <Share2 size={16} strokeWidth={1.9} className="mt-0.5 shrink-0 text-[#475061]" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="text-[12.5px] font-semibold text-[#15171c]">{t('Shared from another app')}</p>
        <p className="mt-0.5 text-[13px] text-[#475061] break-words whitespace-pre-line line-clamp-3">{preview}</p>
        {place === 'composer' && onInsert ? (
          <button
            type="button"
            onClick={() => {
              onInsert(text);
              void clearPendingShare();
            }}
            className="lg-ink mt-2 min-h-[36px] px-3 rounded-lg bg-[#15171c] text-white text-[13px] font-semibold"
          >
            {t('Add to this message')}
          </button>
        ) : (
          <p className="mt-1 text-[12.5px] text-[#5b606b]">{t('Open the chat you want to send it to. Nothing is sent until you press Send.')}</p>
        )}
      </div>
      <button
        type="button"
        onClick={() => void clearPendingShare()}
        className="icon-btn shrink-0 w-8 h-8 rounded-full hover:bg-[#eff1f4] flex items-center justify-center text-[#475061]"
        aria-label={t('Discard what was shared')}
      >
        <X size={16} strokeWidth={1.9} />
      </button>
    </div>
  );
}
