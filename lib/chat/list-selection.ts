/**
 * Several chats at once in the Chats list (design 056). Pure: LedgerChatV2 keeps the selection
 * (a set of chat keys, null when not selecting) and runs the same per-chat actions as the swipe
 * and the right-click menu (archive, mute, mark as read, delete); this file decides who is
 * selected, what each button does and what the notice says. Nothing here is stored or synced.
 */

/** Chat keys are compared in lower case, like everywhere else in the list. */
const keyOf = (peer: string) => String(peer || '').trim().toLowerCase();

/** Start selecting, with the chat the menu was opened on already marked (or none). */
export function startChatSelection(peer?: string | null): Set<string> {
  const k = peer ? keyOf(peer) : '';
  return new Set(k ? [k] : []);
}

/** Mark or unmark one chat. Always a new set, so React sees the change. */
export function toggleChatSelection(sel: ReadonlySet<string> | null, peer: string): Set<string> {
  const next = new Set(sel ?? []);
  const k = keyOf(peer);
  if (!k) return next;
  if (next.has(k)) next.delete(k); else next.add(k);
  return next;
}

/**
 * The selected chats that are still in the list being shown, in the order they were marked.
 * A chat deleted or archived from another device while marked stops counting and gets no action.
 */
export function liveSelection(sel: ReadonlySet<string> | null, isListed: (key: string) => boolean): string[] {
  if (!sel) return [];
  const out: string[] = [];
  for (const raw of sel) {
    const k = keyOf(raw);
    if (k && !out.includes(k) && isListed(k)) out.push(k);
  }
  return out;
}

export interface SelectionPlan {
  count: number;
  /** In the archived view the archive button brings the chats back to the inbox. */
  archive: 'archive' | 'unarchive';
  /** Every selected chat is muted already: the button turns their sound back on. */
  mute: 'mute' | 'unmute';
  /** The chats the mute sheet applies to (those already muted keep their own end). */
  toMute: string[];
  /** The chats with unread messages; "Read" is off when there are none. */
  unread: string[];
}

export function planSelection(keys: readonly string[], ctx: {
  muted: ReadonlySet<string>;
  unreadOf: (key: string) => number;
  archivedView: boolean;
}): SelectionPlan {
  const ks = keys.map(keyOf).filter(Boolean);
  const isMuted = (k: string) => ctx.muted.has(k);
  const allMuted = ks.length > 0 && ks.every(isMuted);
  return {
    count: ks.length,
    archive: ctx.archivedView ? 'unarchive' : 'archive',
    mute: allMuted ? 'unmute' : 'mute',
    toMute: allMuted ? [] : ks.filter(k => !isMuted(k)),
    unread: ks.filter(k => (Number(ctx.unreadOf(k)) || 0) > 0),
  };
}

/** A text key and its values, translated by the caller with tr(). */
export type Phrase = [key: string, params?: Record<string, number>];

/** The title while selecting: "1 selected" or "N selected" (chats). */
export function selectedTitle(count: number): Phrase {
  const n = Math.max(0, Math.floor(Number(count) || 0));
  return n === 1 ? ['1 chat selected'] : ['{count} chats selected', { count: n }];
}

export type BulkAction = 'archive' | 'unarchive' | 'mute' | 'unmute' | 'read' | 'delete';

/** The notice after an action. For one chat, the same words as doing it on that chat alone. */
export function bulkNotice(action: BulkAction, count: number): Phrase {
  const n = Math.max(0, Math.floor(Number(count) || 0));
  const one: Record<BulkAction, string> = {
    archive: 'Archived', unarchive: 'Moved to your inbox', mute: 'Muted', unmute: 'Unmuted', read: 'Marked as read', delete: 'Chat deleted',
  };
  const many: Record<BulkAction, string> = {
    archive: '{count} chats archived', unarchive: '{count} chats moved to your inbox', mute: '{count} chats muted',
    unmute: '{count} chats unmuted', read: '{count} chats marked as read', delete: '{count} chats deleted',
  };
  return n === 1 ? [one[action]] : [many[action], { count: n }];
}

/** The question before deleting: one chat asks as it always did. */
export function deleteQuestion(count: number): { title: Phrase; text: Phrase; confirm: Phrase } {
  return count === 1
    ? {
      title: ['Delete this chat?'],
      text: ['The chat and its messages are removed from your devices. The other person keeps their copy. If they write again, the chat comes back.'],
      confirm: ['Delete chat'],
    }
    : {
      title: ['Delete {count} chats?', { count }],
      text: ['The chats and their messages are removed from your devices. The other people keep their copy. If someone writes again, their chat comes back.'],
      confirm: ['Delete chats'],
    };
}
