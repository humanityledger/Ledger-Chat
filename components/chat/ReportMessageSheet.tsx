"use client";
/**
 * Report a message (design 090) or an account (design 195). A reason, what is sent, and two ways out:
 * report and block, or only report. For a message, moderation gets a SHA-256 fingerprint of it and the
 * reason, never its text; for an account, its address and the reason (LedgerChatV2 reportMessage and
 * reportAccount → /api/moderation/report). The note says exactly that. "A child is at risk" is escalated on
 * the first report (Child safety, /child-safety).
 *
 * 16 Dec 2026 (docs/plan/PROMPT_MODERACION_Y_SOPORTE.md): a whole community can be reported too, and for a
 * message the person may choose to attach the text they see (off by default) so moderation can read it.
 * Without that choice, the text never leaves the device.
 */
import React, { useEffect, useState } from 'react';
import { Sheet, PrimaryButton, SecondaryButton } from './ui/kit';
import { LdNote, LdRadioGroup, LdToggleRow } from '@/components/ledger-ds';
import { useT } from '@/lib/i18n/client';

export const REPORT_REASONS = [
  { value: 'spam', label: 'Spam or scam' },
  { value: 'harassment', label: 'Harassment or threats' },
  { value: 'sexual', label: 'Unwanted sexual content' },
  { value: 'child_safety', label: 'A child is at risk or is sexualised' },
  { value: 'other', label: 'Something else' },
] as const;
export type ReportReason = (typeof REPORT_REASONS)[number]['value'];

export function ReportMessageSheet({ open, preview, onReport, onClose, target = 'message' }: {
  open: boolean;
  /** What is reported: one message, the whole account (from Contact info) or a community. */
  target?: 'message' | 'account' | 'community';
  /** The reported message as the person sees it. */
  preview: string;
  /** includeText: for a message, the person chose to attach the text they see. */
  onReport: (reason: ReportReason, alsoBlock: boolean, includeText: boolean) => void;
  onClose: () => void;
}) {
  const t = useT();
  const [reason, setReason] = useState<ReportReason>('spam');
  const [includeText, setIncludeText] = useState(false);
  useEffect(() => { if (open) { setReason('spam'); setIncludeText(false); } }, [open]);
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t("Report")}
      subtitle={target === 'account' ? t("Tell us what is wrong with this account") : target === 'community' ? t("Tell us what is wrong with this community") : t("Tell us what is wrong with this message")}
      footer={target === 'community'
        ? <PrimaryButton onClick={() => onReport(reason, false, false)} className="w-full">{t("Report community")}</PrimaryButton>
        : (
        <div className="grid grid-cols-[1fr_auto] gap-2">
          <PrimaryButton onClick={() => onReport(reason, true, target === 'message' && includeText)} className="w-full">{t("Report and block")}</PrimaryButton>
          <SecondaryButton onClick={() => onReport(reason, false, target === 'message' && includeText)}>{t("Only report")}</SecondaryButton>
        </div>
      )}
    >
      <div className="px-5 pb-4 flex flex-col gap-3" data-testid="report-sheet">
        <div className="ld-card px-4 py-3">
          <p className="ld-small">{target === 'account' ? t("Reported account") : target === 'community' ? t("Reported community") : t("Reported message")}</p>
          <p className="ld-body mt-0.5 line-clamp-3 break-words">{preview}</p>
        </div>
        <LdRadioGroup<ReportReason>
          label={t("Reason")}
          value={reason}
          onChange={setReason}
          options={REPORT_REASONS.map(r => ({ value: r.value, label: t(r.label) }))}
        />
        {target === 'message' && (
          <LdToggleRow
            title={t("Include the message text")}
            subtitle={t("So moderation can read it. Only this message, as you see it.")}
            checked={includeText}
            onChange={setIncludeText}
          />
        )}
        <LdNote>{target === 'account'
          ? t("We send moderation this account's address and the reason. No messages are sent. The chat stays end to end encrypted.")
          : target === 'community'
          ? t("We send moderation this community and the reason. No posts are sent. Follow the report in Support.")
          : includeText
          ? t("We send moderation this message's text, its fingerprint and the reason. The rest of the chat stays end to end encrypted.")
          : t("We send moderation a fingerprint of this message and the reason, not its text. The chat stays end to end encrypted.")}</LdNote>
        {reason === 'child_safety' && <LdNote>{t("This report is escalated for review straight away. If a child is in danger now, call your local emergency number.")}</LdNote>}
      </div>
    </Sheet>
  );
}
