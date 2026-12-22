/**
 * Files and links of one chat (design 060, ficha docs/plan/fichas/060-archivos-y-enlaces.md).
 *
 * Built on this device from the messages of the chat that are already loaded, with the same
 * classifier the communities use (lib/communities/media-index.ts): nothing is sent to make the list.
 * Three tabs, as on the board: photos and videos, files, links. Voice notes, GIFs and polls stay in
 * the conversation. Messages that disappear once read (__BURN_…) are never indexed.
 */
import { buildMediaIndex, type IndexInput, type MediaItem } from '@/lib/communities/media-index';
import { toMs } from '@/lib/chat/cleared-chats';

export type ChatFilesTab = 'media' | 'files' | 'links';
export const CHAT_FILES_TABS: readonly ChatFilesTab[] = ['media', 'files', 'links'];
export type ChatFilesIndex = Record<ChatFilesTab, MediaItem[]>;

/** Who sent an item: you, or the other side of the chat. */
export const AUTHOR_ME = 'me';
export const AUTHOR_PEER = 'peer';

export interface ChatSelf { inboxId?: string | null; address?: string | null }

/** The same rule as the message list (components/chat/VirtualizedMessageList.tsx). */
export function isOwnChatMessage(m: any, self: ChatSelf): boolean {
  if (!m) return false;
  const inbox = (self.inboxId || '').toLowerCase();
  const addr = (self.address || '').toLowerCase();
  const sender = String(m.senderInboxId ?? '').toLowerCase();
  return (
    (typeof m.isMe === 'boolean' ? m.isMe : false) ||
    (typeof m.fromPeer === 'boolean' ? !m.fromPeer : false) ||
    (!!inbox && !!sender && sender === inbox) ||
    (!!addr && !!sender && sender === addr) ||
    (!!addr && typeof m.senderAddress === 'string' && m.senderAddress.toLowerCase() === addr)
  );
}

export function buildChatFiles(messages: readonly any[] | null | undefined, self: ChatSelf): ChatFilesIndex {
  const posts: IndexInput[] = [];
  for (const m of messages || []) {
    if (!m || typeof m.content !== 'string') continue;
    if (m.content.startsWith('__BURN_')) continue;
    posts.push({
      id: String(m.id ?? ''),
      content: m.content,
      authorAddress: isOwnChatMessage(m, self) ? AUTHOR_ME : AUTHOR_PEER,
      createdAt: toMs(m.sentAtNs ?? m.sentAt ?? m.sent),
    });
  }
  const idx = buildMediaIndex(posts);
  return { media: idx.media, files: idx.files, links: idx.links };
}

/** The tab to open from «Photos and files»: photos, else files, else photos (empty). */
export function firstChatFilesTab(idx: ChatFilesIndex): ChatFilesTab {
  if (idx.media.length) return 'media';
  if (idx.files.length) return 'files';
  return 'media';
}

/** PDF, ZIP, XLSX… from the file name, else from the MIME type; FILE when neither says. */
export function fileBadge(name: string | undefined, mime?: string): string {
  const n = String(name || '');
  const dot = n.lastIndexOf('.');
  if (dot > 0 && dot < n.length - 1) {
    const ext = n.slice(dot + 1).replace(/[^a-z0-9]/gi, '');
    if (ext) return ext.slice(0, 4).toUpperCase();
  }
  const sub = String(mime || '').split(';')[0].split('/')[1] || '';
  const clean = sub.replace(/^x-/, '').replace(/[^a-z0-9]/gi, '');
  if (clean && clean !== 'octetstream') return clean.slice(0, 4).toUpperCase();
  return 'FILE';
}

/** A link as the board shows it: no scheme, no www, no trailing slash. */
export function linkLabel(url: string): string {
  return String(url || '').replace(/^https?:\/\//i, '').replace(/^www\./i, '').replace(/\/$/, '');
}

/** Groups items (already newest first) by month, in list order. The year only when it is not this one. */
export function groupByMonth<T extends { at: number }>(items: readonly T[], locale?: string, now: number = Date.now()): { key: string; label: string; items: T[] }[] {
  const out: { key: string; label: string; items: T[] }[] = [];
  const thisYear = new Date(now).getFullYear();
  for (const it of items) {
    const d = it.at ? new Date(it.at) : null;
    const key = d ? `${d.getFullYear()}-${d.getMonth()}` : 'none';
    let g = out[out.length - 1];
    if (!g || g.key !== key) {
      let label = '';
      if (d) {
        try {
          label = d.toLocaleDateString(locale || undefined, d.getFullYear() === thisYear ? { month: 'long' } : { month: 'long', year: 'numeric' });
        } catch {
          label = `${d.getMonth() + 1}/${d.getFullYear()}`;
        }
        label = label.charAt(0).toLocaleUpperCase() + label.slice(1);
      }
      g = { key, label, items: [] };
      out.push(g);
    }
    g.items.push(it);
  }
  return out;
}

/** Bytes as the board writes them, with the decimal sign of the language: 88 KB, 2,4 MB, 1,2 GB. */
export function formatFileSize(n?: number, locale?: string): string {
  if (n === undefined || !Number.isFinite(n) || n < 0) return '';
  const one = (v: number) => {
    try { return v.toLocaleString(locale || 'en', { minimumFractionDigits: 1, maximumFractionDigits: 1 }); } catch { return v.toFixed(1); }
  };
  if (n < 1024) return `${n} B`;
  if (n < 1024 ** 2) return `${Math.round(n / 1024)} KB`;
  if (n < 1024 ** 3) return `${one(n / 1024 ** 2)} MB`;
  return `${one(n / 1024 ** 3)} GB`;
}
