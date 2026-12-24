'use client';
/**
 * A question before something that cannot be undone (design 076 and its kind): title, what happens,
 * Cancel and the action. Escape and the scrim cancel; focus starts on Cancel so Enter never destroys
 * by accident. Portalled into <body> above the chat's sheets.
 */
import React, { useEffect, useId, useRef } from 'react';
import { BodyPortal } from './BodyPortal';
import { useT } from '@/lib/i18n/client';

export function ConfirmDialog({ open, title, text, confirmLabel, danger = true, onConfirm, onCancel }: {
  open: boolean;
  title: string;
  text: string;
  confirmLabel: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const t = useT();
  const titleId = useId();
  const textId = useId();
  const cancelRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    cancelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); onCancel(); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onCancel]);
  if (!open) return null;
  return (
    <BodyPortal>
      <div className="lg-scrim fixed inset-0 z-[260600] flex items-center justify-center p-5" onClick={onCancel}>
        <div role="alertdialog" aria-modal="true" aria-labelledby={titleId} aria-describedby={textId} className="w-full max-w-[360px] lg-sheet rounded-3xl p-5" onClick={e => e.stopPropagation()} data-testid="confirm-dialog">
          <h2 id={titleId} className="ld-title">{title}</h2>
          <p id={textId} className="ld-meta !mt-2">{text}</p>
          <div className="grid grid-cols-2 gap-2 mt-5">
            <button ref={cancelRef} type="button" onClick={onCancel} className="h-11 rounded-xl lg-card text-[15px] font-semibold text-[#141900] hover:bg-[#f9f3ea]">
              {t("Cancel")}
            </button>
            <button type="button" onClick={onConfirm} className={`h-11 rounded-xl text-[15px] font-semibold ${danger ? 'lg-card text-[#c0362c] border border-[#f1c7c3] hover:bg-[#fdeeec]' : 'bg-[#141900] lg-ink text-white hover:bg-[#292e17]'}`}>
              {confirmLabel}
            </button>
          </div>
        </div>
      </div>
    </BodyPortal>
  );
}
