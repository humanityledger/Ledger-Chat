/**
 * The personal notifications behind the bell in the chat list (23 Dec 2026).
 *
 * The bell counts two things, and only things its panel shows and can clear:
 *  - incoming contact requests still waiting (their source of truth is /api/chat/contacts/request,
 *    so a CONTACT_REQUEST notification is never counted twice), and
 *  - personal notifications not read yet ("X accepted your contact request"), which the panel lists
 *    and marks read on the server when it opens.
 *
 * Global rows (isGlobal) are left out: they have a single `read` flag shared by everybody, so nobody
 * could ever clear them, and the bell would show a "1" forever.
 */

export const INBOX_TYPES_COUNTED_ELSEWHERE: ReadonlySet<string> = new Set(['CONTACT_REQUEST']);

/** v2: the payload no longer carries global rows, so a cached v1 answer must not be served. */
export const inboxCacheKey = (wallet: string): string => `notif:inbox:v2:${wallet.toLowerCase()}`;

export interface InboxRow {
  id: string;
  title: string;
  message: string;
  type: string;
  actionUrl: string | null;
  read: boolean;
  createdAt: Date | string;
  isGlobal?: boolean;
  userId?: string | null;
}

export interface InboxItem {
  id: string;
  title: string;
  message: string;
  type: string;
  actionUrl: string | null;
  read: boolean;
  createdAt: string;
}

/** What the bell and its panel get: the person's own notifications, newest first, and how many are unread. */
export function inboxPayload(rows: readonly InboxRow[], userId: string): { notifications: InboxItem[]; unreadCount: number } {
  const notifications = rows
    .filter((r) => !r.isGlobal && (r.userId === undefined || r.userId === userId) && !INBOX_TYPES_COUNTED_ELSEWHERE.has(r.type))
    .map((r) => ({
      id: r.id,
      title: r.title,
      message: r.message,
      type: r.type,
      actionUrl: r.actionUrl ?? null,
      read: !!r.read,
      createdAt: new Date(r.createdAt).toISOString(),
    }));
  return { notifications, unreadCount: notifications.filter((n) => !n.read).length };
}

/** The bell's number: waiting requests plus unread notifications. Bad input counts as nothing. */
export function bellCount(pendingRequests: unknown, unreadNotifications: unknown): number {
  const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
  return n(pendingRequests) + n(unreadNotifications);
}

const PEER_IN_URL = /^\/chat\?peer=(0x[0-9a-fA-F]{40})$/;
/** The chat a notification opens, when it names one (`/chat?peer=0x…`), else null. */
export function peerOfAction(actionUrl: string | null | undefined): string | null {
  const m = actionUrl ? PEER_IN_URL.exec(actionUrl) : null;
  return m ? m[1].toLowerCase() : null;
}

const ACCEPTED_RE = /^(.{1,80}?) accepted your contact request\b/;
/** The name in "<name> accepted your contact request…", so the panel can say it in the person's language. */
export function acceptedBy(message: string): string | null {
  const m = ACCEPTED_RE.exec(message);
  return m ? m[1] : null;
}
