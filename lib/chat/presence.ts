/**
 * lib/chat/presence.ts — the line under a contact's name in a conversation (design 103).
 *
 * Text only, in the reader's language: "Typing…", "Online", or when the person was last seen.
 * Nothing animates (docs/design/NORMA.md §7). Whether "typing…" is sent and shown at all is the
 * typing_indicators setting (lib/settings/schema.ts), applied in LedgerChatV2.
 */
export type PresenceTr = (text: string, vars?: Record<string, string | number>) => string;

export type PresenceKind = 'typing' | 'online' | 'idle';

export function presenceKind(p: { typing: boolean; online: boolean }): PresenceKind {
  return p.typing ? 'typing' : p.online ? 'online' : 'idle';
}

/** The header line: typing wins over online, online over the idle text the chat passes in. */
export function presenceText(p: { typing: boolean; online: boolean; idle: string }, tr: PresenceTr): string {
  const kind = presenceKind(p);
  if (kind === 'typing') return tr('Typing…');
  if (kind === 'online') return tr('Online');
  return p.idle;
}

const defaultTime = (d: Date) => d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
const defaultDate = (d: Date) => d.toLocaleDateString([], { day: 'numeric', month: 'short' });

/**
 * "Last seen today at 10:40", "Last seen yesterday at 22:15" or "Last seen 3 Dec", translated.
 * Null when the value is not a date, so the caller shows its own fallback instead of "Invalid Date".
 */
export function lastSeenText(
  lastSeen: string | number | Date,
  now: Date,
  tr: PresenceTr,
  fmt: { time?: (d: Date) => string; date?: (d: Date) => string } = {},
): string | null {
  const d = lastSeen instanceof Date ? lastSeen : new Date(lastSeen);
  if (Number.isNaN(d.getTime())) return null;
  const time = (fmt.time ?? defaultTime)(d);
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  if (d.toDateString() === now.toDateString()) return tr('Last seen today at {time}', { time });
  if (d.toDateString() === yesterday.toDateString()) return tr('Last seen yesterday at {time}', { time });
  return tr('Last seen {date}', { date: (fmt.date ?? defaultDate)(d) });
}
