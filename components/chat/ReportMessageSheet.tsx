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
 *
 * 24 Dec 2026, design 195 (report an account): the title says what is reported, an account gets its own
 * reasons (ACCOUNT_REPORT_REASONS: scam or fake investment, pretends to be someone else, spam, and the
 * ones every report has) and an optional «Details» field, sent only when written. The note says so, and
 * that the account is not told who reported it. Left out of the board: the review time ([PLAZO DE
 * RESPUESTA] is the operator's) and a single «Send report» button (report and block stays).
 *
 * 25 Dec 2026: a member of a community (the reasons and details of an account; blocking stays in the private chat)
 * and a story (components/chat/status/StoryReport.tsx) can be reported too, each with what is sent said in the note.
 */
import React, { useEffect, useState } from 'react';
import { Sheet, PrimaryButton, SecondaryButton } from './ui/kit';
import { LdNote, LdRadioGroup, LdToggleRow } from '@/components/ledger-ds';
import { useT } from '@/lib/i18n/client';
import { ACCOUNT_REPORT_REASONS, REPORT_DETAILS_MAX, type AccountReportReason } from '@/lib/moderation/report-reasons';

export const REPORT_REASONS = [
  { value: 'spam', label: 'Spam or scam' },
  { value: 'harassment', label: 'Harassment or threats' },
  { value: 'sexual', label: 'Unwanted sexual content' },
  { value: 'child_safety', label: 'A child is at risk or is sexualised' },
  { value: 'other', label: 'Something else' },
] as const;
export type ReportReason = (typeof REPORT_REASONS)[number]['value'] | AccountReportReason;

export function ReportMessageSheet({ open, preview, onReport, onClose, target = 'message' }: {
  open: boolean;
  /** What is reported: one message, the whole account (from Contact info) or a community. */
  target?: 'message' | 'account' | 'community' | 'member' | 'story';
  /** The reported message as the person sees it. */
  preview: string;
  /** includeText: for a message, the person chose to attach the text they see. details: for an account, what they wrote ('' if nothing). */
  onReport: (reason: ReportReason, alsoBlock: boolean, includeText: boolean, details: string) => void;
  onClose: () => void;
}) {
  const t = useT();
  const [reason, setReason] = useState<ReportReason>('spam');
  const [includeText, setIncludeText] = useState(false);
  const [details, setDetails] = useState('');
  useEffect(() => { if (open) { setReason('spam'); setIncludeText(false); setDetails(''); } }, [open]);
  const account = target === 'account' || target === 'member';
  const sendDetails = account ? details.trim() : '';
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={target === 'account' ? t("Report an account") : target === 'member' ? t("Report a member") : target === 'story' ? t("Report a story") : t("Report")}
      subtitle={account ? t("Tell us what is wrong with this account") : target === 'story' ? t("Tell us what is wrong with this story") : target === 'community' ? t("Tell us what is wrong with this community") : t("Tell us what is wrong with this message")}
      footer={target === 'community' || target === 'member' || target === 'story'
        ? <PrimaryButton onClick={() => onReport(reason, false, false, sendDetails)} className="w-full">{target === 'community' ? t("Report community") : target === 'member' ? t("Report a member") : t("Report a story")}</PrimaryButton>
        : (
        <div className="grid grid-cols-[1fr_auto] gap-2">
          <PrimaryButton onClick={() => onReport(reason, true, target === 'message' && includeText, sendDetails)} className="w-full">{t("Report and block")}</PrimaryButton>
          <SecondaryButton onClick={() => onReport(reason, false, target === 'message' && includeText, sendDetails)}>{t("Only report")}</SecondaryButton>
        </div>
      )}
    >
      <div className="px-5 pb-4 flex flex-col gap-3" data-testid="report-sheet">
        <div className="ld-card px-4 py-3">
          <p className="ld-small">{account ? t("Reported account") : target === 'story' ? t("Reported story") : target === 'community' ? t("Reported community") : t("Reported message")}</p>
          <p className="ld-body !mt-0.5 line-clamp-3 break-words">{preview}</p>
        </div>
        <LdRadioGroup<ReportReason>
          label={t("Reason")}
          value={reason}
          onChange={setReason}
          options={(account ? ACCOUNT_REPORT_REASONS : REPORT_REASONS).map(r => ({ value: r.value, label: t(r.label) }))}
        />
        {account && (
          <div>
            <label htmlFor="report-account-details" className="ld-body block !mb-1.5" style={{ fontWeight: 600 }}>{t("Details (optional)")}</label>
            <textarea
              id="report-account-details"
              data-testid="report-account-details"
              rows={3}
              maxLength={REPORT_DETAILS_MAX}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder={t("What happened, in your own words")}
              className="w-full px-3 py-2.5 rounded-[10px] border border-[var(--ld-control-line)] bg-[var(--ld-surface)] text-[15px] text-[var(--ld-ink)] outline-none focus:border-[var(--ld-ink)] resize-none"
            />
          </div>
        )}
        {target === 'message' && (
          <LdToggleRow
            title={t("Include the message text")}
            subtitle={t("So moderation can read it. Only this message, as you see it.")}
            checked={includeText}
            onChange={setIncludeText}
          />
        )}
        <LdNote>{target === 'member'
          ? <>{sendDetails
              ? t("We send moderation this account's address, the community, the reason and the details you wrote. No posts are sent.")
              : t("We send moderation this account's address, the community and the reason. No posts are sent.")}{' '}{t("The account is not told who reported it.")}</>
          : target === 'story'
          ? <>{t("We send moderation which story it is and the reason. Stories are kept on our server for 24 hours; the words of a text story stay with the report.")}{' '}{t("The account is not told who reported it.")}</>
          : account
          ? <>{sendDetails
              ? t("We send moderation this account's address, the reason and the details you wrote. No messages are sent. The chat stays end to end encrypted.")
              : t("We send moderation this account's address and the reason. No messages are sent. The chat stays end to end encrypted.")}{' '}{t("The account is not told who reported it.")}</>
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
