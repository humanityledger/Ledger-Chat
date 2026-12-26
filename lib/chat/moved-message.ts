/**
 * lib/chat/moved-message.ts — a message that was written again (lib/xmtp/settle.ts), in what this device keeps of the chat.
 */
import { deletedForMe, markDeletedForMe } from './deleted-messages';

interface Store {
  getMessage(id: string): Promise<any | null>;
  saveMessages(messages: any[]): Promise<unknown>;
  deleteMessages(ids: string[]): Promise<unknown>;
}

const same = (a: unknown, b: unknown) => String(a ?? '').toLowerCase() === String(b ?? '').toLowerCase();

/**
 * The copy takes the place of the first one, with what had been done to it: an edit, a reaction, "delete for me". Only when both
 * are of `by`, who wrote them, and the copy says what the first said: nothing of anybody else is touched.
 */
export async function moveStored(db: Store, from: string, to: string, by: string): Promise<void> {
  const first = await db.getMessage(from);
  if (!first || (first.senderInboxId && !same(first.senderInboxId, by))) return;
  const copy = await db.getMessage(to);
  if (copy && ((copy.senderInboxId && !same(copy.senderInboxId, by)) || (typeof copy.content === 'string' && typeof first.content === 'string' && copy.content !== first.content && !first.edited))) return;
  if (deletedForMe(from)) markDeletedForMe(null, to);
  await db.saveMessages([{ ...copy, ...first, id: to, ...(copy ? { status: copy.status, sentAtNs: copy.sentAtNs, senderInboxId: copy.senderInboxId ?? first.senderInboxId } : {}) }]);
  await db.deleteMessages([from]);
}
