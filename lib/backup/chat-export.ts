/**
 * lib/backup/chat-export.ts — design 216 (23 Dec 2026): export one chat.
 *
 * Ficha: docs/plan/fichas/216-exportar-un-chat.md. The messages of one chat that this device keeps
 * (lib/chat/indexeddb.ts, every page, not only what is on screen), sealed with a passphrase the
 * person chooses (lib/backup/encrypted-archive.ts: PBKDF2-SHA256, AES-256-GCM). The file has the
 * same shape as the full history backup (design 031), so "Restore a backup" (design 032) opens it
 * and adds this chat to a device signed in to the same account. Nothing is uploaded.
 *
 * What it does not hold: photos and files themselves (a message keeps only its reference, as in the
 * full backup), keys or sessions.
 *
 * Pure: no storage, no React.
 */
import type { ChatHistorySnapshot } from '@/lib/chat/indexeddb';

const norm = (v: unknown) => String(v ?? '').trim().toLowerCase();

/** The conversation id the chat stores its messages under (`dm-<peer>`, a group's id as well). */
export const chatConversationId = (peer: string) => `dm-${norm(peer)}`;

/**
 * The part of a full snapshot that belongs to one chat: its messages and its row in the chat list.
 * Same `kind` and account as the full backup, so restoring it is the same merge (never deletes).
 */
export function chatExportSnapshot(full: Pick<ChatHistorySnapshot, 'conversations' | 'messages'> & Partial<ChatHistorySnapshot>, peer: string, now = new Date()): ChatHistorySnapshot {
  const p = norm(peer);
  const conv = chatConversationId(p);
  const messages = (Array.isArray(full.messages) ? full.messages : []).filter((m) => m && typeof m.id === 'string' && norm(m.conversationId) === conv);
  const conversations = (Array.isArray(full.conversations) ? full.conversations : []).filter((c) => c && typeof c.peerAddress === 'string' && norm(c.peerAddress) === p);
  return {
    kind: 'chat-history',
    exportedAt: now.toISOString(),
    ...(full.account ? { account: norm(full.account) } : {}),
    conversations,
    messages,
  };
}

/** The messages a person would recognise as messages: not receipts, typing or other control lines. */
export function countVisibleMessages(messages: ReadonlyArray<{ content?: unknown }>): number {
  let n = 0;
  for (const m of messages) {
    const c = typeof m?.content === 'string' ? m.content : '';
    if (!c) continue;
    if (c.startsWith('__') && !c.startsWith('__BURN_')) continue;
    n++;
  }
  return n;
}

/**
 * The file name: `ledger-chat-<name>-<yyyy-mm-dd>.lcarchive`. Only letters of any language, digits
 * and hyphens survive from the name (a name can hold anything), at most 40 of them; an empty
 * result becomes "chat".
 */
export function chatExportFileName(name: string, now = new Date()): string {
  const slug = String(name ?? '')
    .normalize('NFKC')
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/g, '')
    .toLowerCase();
  return `ledger-chat-${slug || 'chat'}-${now.toISOString().slice(0, 10)}.lcarchive`;
}
