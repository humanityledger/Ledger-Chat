/**
 * lib/chat/local-search.ts
 *
 * Designs 045 and 046 (ficha docs/plan/fichas/045-busqueda-local.md): one search in the chat list,
 * over what this device already has open. Pure: it gets the chats and the decrypted lines from the
 * caller and returns what matches. Nothing here reads the network, storage or the XMTP database,
 * so nothing typed in the field leaves the device (test/unit/chat/local-search-boards-045-046.test.ts).
 *
 * What it searches (and the screen says so): the name you see for each chat, the last message of
 * each chat, and the messages of the chats this device has loaded. Older messages that are only in
 * the local message store, and messages that only your other devices have, are not searched.
 */
import { parseAttachmentMessage } from './remote-attachment';
import { parseLargeFileMessage } from './large-file';

/** Messages and files are searched from this many characters (one letter would match almost everything). */
export const MIN_MESSAGE_QUERY = 2;
/** At most this many results of each kind are kept (the screen shows a few and «See all»). */
export const MAX_RESULTS = 200;
/** In the «All» view, how many of each kind are shown before «See all». */
export const PREVIEW_PER_KIND = { chats: 3, messages: 5, files: 3 } as const;

export type SearchKind = 'all' | 'chats' | 'messages' | 'files';
export const SEARCH_KINDS: ReadonlyArray<readonly [SearchKind, string]> = [
  ['all', 'All'], ['chats', 'Chats'], ['messages', 'Messages'], ['files', 'Files'],
] as const;

export interface SearchChat {
  /** The chat's id in the list (an address or a group id), lower case or not. */
  id: string;
  /** The name you see in the list for it. */
  name: string;
  archived?: boolean;
  group?: boolean;
  /** A chat locked with its own PIN: its name may match, its messages are never searched. */
  locked?: boolean;
}

export interface SearchItem {
  id: string;
  chatId: string;
  atMs: number;
  mine?: boolean;
  /** The text of a plain message. */
  text?: string;
  /** A file sent in the chat: only its name is searched, never its contents. */
  file?: { name: string; bytes?: number };
  /** True for an entry that stands for the chat's last line and has no message id to scroll to. */
  lastLine?: boolean;
}

export interface MessageHit { item: SearchItem; chat: SearchChat; snippet: SnippetPart[] }
export interface FileHit { item: SearchItem; chat: SearchChat; name: SnippetPart[] }
export interface ChatHit { chat: SearchChat; name: SnippetPart[] }
/** A piece of a line, marked when it is one of the words searched for. */
export interface SnippetPart { text: string; hit: boolean }

export interface SearchResult {
  terms: string[];
  /** False when the query is too short to search messages and files (only chat names are searched). */
  messagesSearched: boolean;
  chats: ChatHit[];
  messages: MessageHit[];
  files: FileHit[];
  total: number;
}

const COMBINING = /[\u0300-\u036f]/g;

/** Lower case and without accents: «Úbeda» → «ubeda», «camión» → «camion», «Niño» → «nino». */
export function foldForSearch(s: string): string {
  return String(s ?? '').normalize('NFD').replace(COMBINING, '').toLowerCase();
}

/** The words of a query, folded. Empty for a blank query. */
export function searchTerms(query: string): string[] {
  return foldForSearch(query).split(/\s+/).filter(Boolean);
}

/** «presupuesto obra» → «presupuesto»: the first word, for «Search only “…”» (046). Null for one word. */
export function firstWordOf(query: string): string | null {
  const words = String(query ?? '').trim().split(/\s+/).filter(Boolean);
  return words.length > 1 ? words[0] : null;
}

const WRAPPERS = ['__REPLY__', '__BURN_', '__THREAD__', '__FORWARD__'];

/** The text inside reply, disappearing, thread and forward wrappers (they all end in "__::"). */
export function unwrapForSearch(content: string): string {
  let s = content;
  for (let guard = 0; guard < 8; guard++) {
    const w = WRAPPERS.find((p) => s.startsWith(p));
    if (!w) break;
    const parts = s.split('__::');
    if (parts.length < 2) break;
    s = parts.slice(1).join('__::');
  }
  return s;
}

/**
 * What of a message can be searched: its words if it is a plain message, the file's name if it is a
 * file, and nothing for everything else (signals, calls, payments, agreements, sealed notes, polls,
 * stickers, locations, deleted messages). An attachment's key is never part of what is returned.
 */
export function searchableOf(content: unknown): { kind: 'text'; text: string } | { kind: 'file'; name: string; bytes?: number } | null {
  if (typeof content !== 'string' || !content.trim()) return null;
  const inner = unwrapForSearch(content);
  const s = inner.trimStart();
  if (s.startsWith('{')) {
    const a = parseAttachmentMessage(s);
    if (a) return a.kind === 'audio' ? null : { kind: 'file', name: a.filename, bytes: a.contentLength };
    const big = parseLargeFileMessage(s);
    if (big) return big.kind === 'audio' ? null : { kind: 'file', name: big.filename, bytes: big.contentLength };
    // Any other structured message (payments, agreements, records…) is not text.
    return null;
  }
  // Signals and app messages start with "__" (calls, reactions, payments, polls, deleted…);
  // locations, GIFs and older attachments with a bracket tag.
  if (s.startsWith('__') || /^\[(LOCATION|ATTACHMENT|GIF)/.test(s)) return null;
  return { kind: 'text', text: inner };
}

function matchesAll(folded: string, terms: string[]): boolean {
  for (const t of terms) if (!folded.includes(t)) return false;
  return true;
}

/**
 * Splits `text` into marked and unmarked parts, around the first hit, at most about `max`
 * characters, with "…" where it was cut. The folding is done character by character so the marks
 * land on the original letters («Úbeda» is marked when searching «ubeda»).
 */
export function snippetOf(text: string, terms: string[], max = 96): SnippetPart[] {
  const chars = Array.from(String(text ?? '').replace(/\s+/g, ' ').trim());
  // folded[i] is the folded form of chars[i]; join keeps a map from folded positions to chars.
  const owner: number[] = [];
  let folded = '';
  chars.forEach((c, i) => {
    const f = foldForSearch(c);
    for (let k = 0; k < f.length; k++) owner.push(i);
    folded += f;
  });
  const marked = new Array<boolean>(chars.length).fill(false);
  let first = -1;
  for (const t of terms) {
    if (!t) continue;
    let from = 0;
    for (;;) {
      const at = folded.indexOf(t, from);
      if (at < 0) break;
      const a = owner[at];
      const b = owner[at + t.length - 1];
      for (let i = a; i <= b; i++) marked[i] = true;
      if (first < 0 || a < first) first = a;
      from = at + t.length;
    }
  }
  let start = 0;
  let end = chars.length;
  if (chars.length > max) {
    start = first > 24 ? first - 24 : 0;
    end = Math.min(chars.length, start + max);
    if (end - start < max) start = Math.max(0, end - max);
  }
  const parts: SnippetPart[] = [];
  const push = (text: string, hit: boolean) => {
    if (!text) return;
    const last = parts[parts.length - 1];
    if (last && last.hit === hit) last.text += text; else parts.push({ text, hit });
  };
  if (start > 0) push('…', false);
  for (let i = start; i < end; i++) push(chars[i], marked[i]);
  if (end < chars.length) push('…', false);
  return parts;
}

/**
 * The search. Chats match on their name (every word must appear). From two characters, messages
 * and file names are searched too, newest first, only in chats that are in `chats` and not locked.
 */
export function localSearch(chats: readonly SearchChat[], items: readonly SearchItem[], query: string): SearchResult {
  const terms = searchTerms(query);
  const empty: SearchResult = { terms, messagesSearched: false, chats: [], messages: [], files: [], total: 0 };
  if (terms.length === 0) return empty;
  const byId = new Map<string, SearchChat>();
  for (const c of chats) if (c && c.id) byId.set(c.id.toLowerCase(), c);

  const chatHits: ChatHit[] = [];
  for (const c of byId.values()) {
    if (chatHits.length >= MAX_RESULTS) break;
    if (matchesAll(foldForSearch(c.name), terms)) chatHits.push({ chat: c, name: snippetOf(c.name, terms, 200) });
  }

  const messagesSearched = terms.join(' ').length >= MIN_MESSAGE_QUERY;
  const messageHits: MessageHit[] = [];
  const fileHits: FileHit[] = [];
  if (messagesSearched) {
    const seen = new Set<string>();
    const sorted = [...items].sort((a, b) => (b.atMs || 0) - (a.atMs || 0));
    for (const it of sorted) {
      if (!it || !it.chatId) continue;
      const chat = byId.get(it.chatId.toLowerCase());
      if (!chat || chat.locked) continue;
      const key = `${it.chatId.toLowerCase()}|${it.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      if (it.file && it.file.name) {
        if (fileHits.length < MAX_RESULTS && matchesAll(foldForSearch(it.file.name), terms)) {
          fileHits.push({ item: it, chat, name: snippetOf(it.file.name, terms, 200) });
        }
      } else if (typeof it.text === 'string' && it.text) {
        if (messageHits.length < MAX_RESULTS && matchesAll(foldForSearch(it.text), terms)) {
          messageHits.push({ item: it, chat, snippet: snippetOf(it.text, terms) });
        }
      }
      if (messageHits.length >= MAX_RESULTS && fileHits.length >= MAX_RESULTS) break;
    }
  }
  return {
    terms,
    messagesSearched,
    chats: chatHits,
    messages: messageHits,
    files: fileHits,
    total: chatHits.length + messageHits.length + fileHits.length,
  };
}
