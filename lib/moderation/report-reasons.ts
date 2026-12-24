/**
 * Reporting an account (design 195, 24 Dec 2026). No I/O: the sheet, the chat and the tests use these.
 *
 * An account gets two reasons a message does not need, «Scam or fake investment» and «Pretends to be
 * someone else», and the person may add a few lines of their own. Those lines travel in the report's
 * existing `evidence` field (app/api/moderation/report/route.ts keeps it for kind "account" as it does for
 * a message), so nothing new is stored and the operator reads them where attached text already shows.
 * Nothing else changes: the same escalation (three different people, or one child-safety report), one
 * report per person, and the reported account is never told who reported it.
 */
import { REPORT_REASON_VALUES } from './policy';

export const ACCOUNT_REPORT_REASONS = [
  { value: 'investment_scam', label: 'Scam or fake investment' },
  { value: 'impersonation', label: 'Pretends to be someone else' },
  { value: 'spam', label: 'Spam' },
  { value: 'harassment', label: 'Harassment or threats' },
  { value: 'sexual', label: 'Unwanted sexual content' },
  { value: 'child_safety', label: 'A child is at risk or is sexualised' },
  { value: 'other', label: 'Something else' },
] as const;
export type AccountReportReason = (typeof ACCOUNT_REPORT_REASONS)[number]['value'];

/** What the person may write about an account. Shorter than the attached-text limit on purpose. */
export const REPORT_DETAILS_MAX = 500;

/** The details as they are sent: without NUL, trimmed, cut to the limit, or null when empty. */
export function cleanReportDetails(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const s = v.replace(/\u0000/g, '').trim();
  return s ? s.slice(0, REPORT_DETAILS_MAX) : null;
}

/** True for a reason the server stores as is (every account reason must be one). */
export function isKnownReportReason(v: unknown): boolean {
  return typeof v === 'string' && (REPORT_REASON_VALUES as readonly string[]).includes(v);
}

/** The body LedgerChatV2 sends to /api/moderation/report for an account. Details only when written. */
export function accountReportBody(address: string, reason: string, details: unknown, now: number) {
  const evidence = cleanReportDetails(details);
  return { kind: 'account' as const, reportedAddress: address, timestamp: now, reason, ...(evidence ? { evidence } : {}) };
}
