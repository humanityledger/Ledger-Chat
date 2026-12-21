/**
 * Support ticket values shared by the server and the app (no Node imports, safe in client components).
 */
export const TICKET_CATEGORIES = ['abuse', 'child_safety', 'account', 'payments', 'bug', 'appeal', 'other'] as const;
export type TicketCategory = (typeof TICKET_CATEGORIES)[number];

export const TICKET_STATUSES = ['OPEN', 'IN_PROGRESS', 'WAITING_USER', 'RESOLVED', 'CLOSED'] as const;
export type TicketStatus = (typeof TICKET_STATUSES)[number];

export const TICKET_PRIORITIES = ['normal', 'high', 'urgent'] as const;
export type TicketPriority = (typeof TICKET_PRIORITIES)[number];

/** English labels for t(), in the order the form shows them. */
export const CATEGORY_LABELS: Record<TicketCategory, string> = {
  abuse: 'Abuse, harassment or obscene content',
  child_safety: 'A child is at risk or is sexualised',
  account: 'My account or sign-in',
  payments: 'Payments or the private wallet',
  bug: 'Something does not work',
  appeal: 'Appeal a moderation decision',
  other: 'Something else',
};

export const STATUS_LABELS: Record<TicketStatus, string> = {
  OPEN: 'Waiting for Ledger Chat',
  IN_PROGRESS: 'Ledger Chat is on it',
  WAITING_USER: 'Ledger Chat answered',
  RESOLVED: 'Resolved',
  CLOSED: 'Closed',
};
