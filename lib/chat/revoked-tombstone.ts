/**
 * lib/chat/revoked-tombstone.ts — design 077: a message deleted for everyone leaves one line in the
 * chat ("You deleted this message" / "This message was deleted") instead of disappearing without a
 * trace, as in Signal and WhatsApp. The line keeps only what places it in the conversation: its id,
 * conversation, author and time. The words, files, reactions, reply and forward data are dropped, on
 * screen and in memory.
 *
 * Who may delete is unchanged (lib/chat/message-authority.ts mayRevoke): only the message's own
 * author. The control message `__REVOKE__<id>` stays in the XMTP history, so the line is rebuilt on
 * every load; the original stays out of IndexedDB (chatDB.deleteMessages), as before.
 */

export const REVOKED_MARK = '__REVOKED__';

const KEEP = ['id', 'conversationId', 'senderInboxId', 'senderAddress', 'sentAtNs', 'sentAt', 'sent', 'renderKey'] as const;

export type Tombstone = { content: typeof REVOKED_MARK; revoked: true } & Partial<Record<(typeof KEEP)[number], unknown>>;

export function tombstoneOf(m: Record<string, unknown> | null | undefined): Tombstone {
  const out: Record<string, unknown> = { content: REVOKED_MARK, revoked: true };
  if (m) for (const k of KEEP) if (m[k] !== undefined) out[k] = m[k];
  return out as Tombstone;
}

export function isTombstone(m: { content?: unknown } | null | undefined): boolean {
  return !!m && m.content === REVOKED_MARK;
}
