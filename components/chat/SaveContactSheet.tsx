'use client';
/**
 * Save or edit a contact (design 193, 16 Dec 2026): the name you see for this person, and what
 * happens to it, in words. It was an inline modal in LedgerChatV2 that said the name "stays on this
 * device"; it is also synced, encrypted, to your other devices (lib/chat/contact-name.ts).
 *
 * Same layer and behaviour as before: z-[300000] over the conversation, Enter saves, the scrim and
 * Escape close (Escape through LedgerChatV2's back stack). The board's "Nota privada" field is not
 * here: the app keeps no private note per contact.
 */
import React, { useId } from 'react';
import { X } from 'lucide-react';
import { LdIcon } from '@/components/ledger-ds';
import { useT } from '@/lib/i18n/client';
import {
  CONTACT_NAME_MAX, CONTACT_NAME_NOTE, CONTACT_NAME_VERIFIED_NOTE, cleanContactName, contactSheetMode,
} from '@/lib/chat/contact-name';

export function SaveContactSheet({
  peerAddress, shownName, savedName, verifiedName, value, onChange, onSave, onClose,
}: {
  peerAddress: string;
  /** The name the app shows for this person now. */
  shownName: string;
  /** The name saved on your devices, if any (resolveContactName). */
  savedName: string | null;
  /** The name of their document, when they are verified with ZKPassport. */
  verifiedName: string | null;
  value: string;
  onChange: (next: string) => void;
  onSave: (name: string) => void;
  onClose: () => void;
}) {
  const t = useT();
  const titleId = useId();
  const fieldId = useId();
  const noteId = useId();
  const mode = contactSheetMode(savedName);
  const clean = cleanContactName(value);
  const who = verifiedName || shownName;
  const showAddress = shownName.toLowerCase() !== peerAddress.toLowerCase();

  return (
    <div className="lg-scrim fixed inset-0 z-[300000] flex items-end sm:items-center justify-center sm:p-4" onClick={onClose}>
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        data-testid="save-contact-sheet"
        className="lg-sheet rounded-t-3xl sm:rounded-3xl px-5 pt-4 pb-[calc(20px+env(safe-area-inset-bottom))] w-full sm:max-w-sm flex flex-col gap-4"
        onClick={e => e.stopPropagation()}
        onSubmit={e => { e.preventDefault(); if (clean) onSave(clean); }}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 pt-2">
            <h2 id={titleId} className="ld-title">{mode === 'edit' ? t("Edit contact") : t("Save contact")}</h2>
            <p className="ld-meta truncate">{who}</p>
            {showAddress && <p className="ld-small break-all tabular-nums">{peerAddress}</p>}
          </div>
          <button type="button" className="ld-icon-btn -mr-2" aria-label={t("Close")} onClick={onClose}>
            <X size={18} strokeWidth={1.9} aria-hidden="true" />
          </button>
        </div>

        <label htmlFor={fieldId} className="flex flex-col gap-1.5">
          <span className="ld-label">{t("Name you see")}</span>
          <input
            id={fieldId}
            autoFocus
            type="text"
            value={value}
            maxLength={CONTACT_NAME_MAX}
            onChange={e => onChange(e.target.value)}
            placeholder={t("How you want to see this person")}
            aria-describedby={noteId}
            className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl lg-card text-[15px] text-[var(--ld-ink)] placeholder:text-[var(--ld-text-3)] focus:outline-none focus:border-[var(--ld-ink)] focus:ring-2 focus:ring-[#141900]/10"
          />
        </label>

        <div id={noteId} className="flex flex-col gap-2">
          <div className="ld-note" data-testid="contact-name-note">
            <span style={{ flex: 'none', marginTop: 2 }}><LdIcon name="check" size={16} strokeWidth={2} color="var(--ld-text-2)" /></span>
            <span>{t(CONTACT_NAME_NOTE, { name: who })}</span>
          </div>
          {verifiedName && (
            <div className="ld-note" data-testid="contact-name-verified-note">
              <span style={{ flex: 'none', marginTop: 2 }}><LdIcon name="alert" size={16} strokeWidth={2} color="var(--ld-text-2)" /></span>
              <span>{t(CONTACT_NAME_VERIFIED_NOTE, { name: verifiedName })}</span>
            </div>
          )}
        </div>

        <button type="submit" className="ld-btn ld-btn--primary" disabled={!clean}>{t("Save")}</button>
      </form>
    </div>
  );
}
