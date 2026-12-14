"use client";
/**
 * Report a message (design 090). A reason, what is sent, and two ways out: report and block, or only
 * report. What goes to moderation is a SHA-256 fingerprint of the message and the reason, never its
 * text (LedgerChatV2 reportMessage → /api/moderation/report); the note says exactly that.
 */
import React, { useEffect, useState } from 'react';
import { Sheet, PrimaryButton, SecondaryButton } from './ui/kit';
import { LdNote, LdRadioGroup } from '@/components/ledger-ds';
import { useT } from '@/lib/i18n/client';

export const REPORT_REASONS = [
  { value: 'spam', label: 'Spam or scam' },
  { value: 'harassment', label: 'Harassment or threats' },
  { value: 'sexual', label: 'Unwanted sexual content' },
  { value: 'other', label: 'Something else' },
] as const;
export type ReportReason = (typeof REPORT_REASONS)[number]['value'];

export function ReportMessageSheet({ open, preview, onReport, onClose }: {
  open: boolean;
  /** The reported message as the person sees it. */
  preview: string;
  onReport: (reason: ReportReason, alsoBlock: boolean) => void;
  onClose: () => void;
}) {
  const t = useT();
  const [reason, setReason] = useState<ReportReason>('spam');
  useEffect(() => { if (open) setReason('spam'); }, [open]);
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t("Report")}
      subtitle={t("Tell us what is wrong with this message")}
      footer={
        <div className="grid grid-cols-[1fr_auto] gap-2">
          <PrimaryButton onClick={() => onReport(reason, true)} className="w-full">{t("Report and block")}</PrimaryButton>
          <SecondaryButton onClick={() => onReport(reason, false)}>{t("Only report")}</SecondaryButton>
        </div>
      }
    >
      <div className="px-5 pb-4 flex flex-col gap-3" data-testid="report-sheet">
        <div className="ld-card px-4 py-3">
          <p className="ld-small">{t("Reported message")}</p>
          <p className="ld-body mt-0.5 line-clamp-3 break-words">{preview}</p>
        </div>
        <LdRadioGroup<ReportReason>
          label={t("Reason")}
          value={reason}
          onChange={setReason}
          options={REPORT_REASONS.map(r => ({ value: r.value, label: t(r.label) }))}
        />
        <LdNote>{t("We send moderation a fingerprint of this message and the reason, not its text. The chat stays end to end encrypted.")}</LdNote>
      </div>
    </Sheet>
  );
}
