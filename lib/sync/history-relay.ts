/**
 * lib/sync/history-relay.ts — a person's own devices hand each other the chat history, end to end
 * encrypted, so a phone or computer that joined later sees the messages sent before it joined
 * (23 Dec 2026, the operator: "the phone shows one message, the computer the whole chat").
 *
 * Why it is needed: chats are MLS groups (RFC 9420) with forward secrecy per epoch. A device added
 * to a conversation after a message was sent never holds that epoch's keys and cannot decrypt it.
 * XMTP's own answer is "history sync" (the old device sends an encrypted archive to the new one),
 * but the Browser SDK in use (5.2.0) does not have it; it comes with SDK 8 (docs/xmtp/SDK_UPGRADE_PR1.md).
 * WhatsApp solves the same problem the same way: the phone sends the linked device a copy.
 *
 * Transport: the own device-sync group `hl.device-sync.v1` (lib/sync/xmtpSyncChannel.ts), an XMTP
 * MLS group whose only member is the person's own inbox. Nothing new on the server, no new key
 * exchange, no new cryptography: the server relays MLS ciphertext and never sees the history.
 *
 *   __HL_DEVHIST_REQ__::{"v":1,"rid":"…","inst":"<installation>","at":ms}
 *       sent by a device that has not received its history yet (once per installation, sent again
 *       after RESEND_AFTER_MS if no answer came, at most MAX_REQUESTS times).
 *   __HL_DEVHIST_CAP__::{"v":1,"rid":"…","i":0,"n":3,"recs":[…]}
 *       a capsule: the most recent messages this device keeps (lib/chat/indexeddb.ts records), in
 *       chunks under MAX_CHUNK_BYTES (the sync channel carries up to 128 KiB per message).
 *
 * Integrity (the same rules as lib/communities/mls-history-backfill.ts):
 *  - MLS and the sync channel prove the capsule comes from this person's own inbox (another device
 *    of theirs). Nobody else can write into that group: XmtpSyncChannel.accepts().
 *  - A relayed record never replaces one this device already has (native wins, ChatDatabase.saveMessagesIfAbsent).
 *  - Every field is checked and anything unknown is dropped; a malformed capsule is dropped whole.
 *  - Only conversations of the account that is signed in are sent (one browser can hold several
 *    accounts' caches), never disappearing messages, never what the person cleared, deleted or hid.
 *  - Relayed records carry `relayed: true`, so the reader can tell where they came from.
 *
 * This module is pure (no DOM, no storage): lib/sync/history-relay-runtime.ts wires it in.
 */

export const DEVHIST_REQ_PREFIX = '__HL_DEVHIST_REQ__::';
export const DEVHIST_CAP_PREFIX = '__HL_DEVHIST_CAP__::';

/** The sync channel accepts up to 128 KiB per message (lib/sync/lww.ts MAX_MESSAGE_BYTES); stay well below. */
export const MAX_CHUNK_BYTES = 100 * 1024;
/** At most this many chunks per answer (64 × 100 KiB ≈ 6.4 MiB). */
export const MAX_CHUNKS = 64;
/** The most recent messages sent per conversation. */
export const PER_CONVERSATION_MAX = 500;
/** The most recent messages sent in total. */
export const TOTAL_MAX = 5_000;
/** One message's text, in characters (attachments travel as their encrypted-attachment envelopes). */
export const MAX_CONTENT_CHARS = 16_000;
/** A request older than this is not answered any more. */
export const REQUEST_MAX_AGE_MS = 24 * 60 * 60 * 1000;
/** How long the question "send your history to your other device?" waits for the person. */
export const HISTORY_APPROVAL_TIMEOUT_MS = 10 * 60_000;
/** Times earlier than this are not real chat messages (before XMTP v3 existed). */
const MIN_SENT_MS = Date.UTC(2023, 0, 1);
/** Up to this far in the future (another device's clock may run ahead). */
const FUTURE_SKEW_MS = 24 * 60 * 60 * 1000;

const PEER = '(?:0x[0-9a-f]{40}|[0-9a-f]{32,64})';
const CONV_RE = new RegExp(`^dm-${PEER}$`);
const ID_RE = /^[A-Za-z0-9_.:-]{4,160}$/;
const RID_RE = /^[a-f0-9]{16,64}$/;
const INST_RE = /^(?:0x)?[a-f0-9]{16,128}$/;
const ADDR_RE = /^0x[0-9a-f]{40}$/;
const INBOX_RE = /^[0-9a-f]{16,128}$/;
/** Control signals stored next to messages (read receipts, call logs, typing): never relayed. */
const CONTROL_RE = /^__[A-Z0-9_]{2,48}__/;
const STATUSES = new Set(['sent', 'delivered', 'read']);

export interface RelayRecord {
  id: string;
  conversationId: string;
  senderAddress: string;
  senderInboxId: string;
  content: string;
  sentAtNs: number;
  status: string;
  isMe: boolean;
  edited?: boolean;
  relayed?: true;
}

export interface HistoryRequest { rid: string; inst: string; at: number }
export interface HistoryCapsule { rid: string; i: number; n: number; recs: RelayRecord[] }

const utf8Bytes = (s: string): number => {
  try { return new TextEncoder().encode(s).length; } catch { return s.length * 3; }
};

/** Milliseconds from ms, ns, a numeric string or a Date; 0 when unusable. */
export function toMs(t: unknown): number {
  let n: number;
  if (typeof t === 'number') n = t;
  else if (typeof t === 'bigint') n = Number(t);
  else if (t instanceof Date) n = t.getTime();
  else if (typeof t === 'string' && /^\d{1,20}$/.test(t.trim())) n = Number(t.trim());
  else return 0;
  if (!Number.isFinite(n) || n <= 0) return 0;
  return n > 1e14 ? Math.floor(n / 1e6) : n;
}

export function isDevHistContent(content: unknown): content is string {
  return typeof content === 'string' && (content.startsWith(DEVHIST_REQ_PREFIX) || content.startsWith(DEVHIST_CAP_PREFIX));
}

/** A fresh request id (hex). */
export function newRequestId(random: (n: number) => Uint8Array): string {
  return Array.from(random(16), (b) => b.toString(16).padStart(2, '0')).join('');
}

export function encodeRequest(req: HistoryRequest): string {
  return DEVHIST_REQ_PREFIX + JSON.stringify({ v: 1, rid: req.rid, inst: req.inst, at: req.at });
}

export function decodeRequest(content: unknown): HistoryRequest | null {
  if (typeof content !== 'string' || !content.startsWith(DEVHIST_REQ_PREFIX) || content.length > 1_024) return null;
  try {
    const raw = JSON.parse(content.slice(DEVHIST_REQ_PREFIX.length));
    if (!raw || raw.v !== 1) return null;
    const rid = String(raw.rid ?? '');
    const inst = String(raw.inst ?? '').toLowerCase();
    const at = Number(raw.at);
    if (!RID_RE.test(rid) || !INST_RE.test(inst) || !Number.isFinite(at) || at <= 0) return null;
    return { rid, inst, at };
  } catch {
    return null;
  }
}

/**
 * One stored message as it may travel, or null. Only known fields, each checked; unknown fields are
 * dropped so nothing else this device keeps (drafts, keys, previews) can ride along.
 */
export function sanitizeRecord(input: unknown, now: number): RelayRecord | null {
  if (!input || typeof input !== 'object') return null;
  const r = input as Record<string, unknown>;
  const id = typeof r.id === 'string' ? r.id : '';
  if (!ID_RE.test(id) || id.startsWith('optimistic-') || id.startsWith('__')) return null;
  const conversationId = typeof r.conversationId === 'string' ? r.conversationId.toLowerCase() : '';
  if (!CONV_RE.test(conversationId)) return null;
  if (typeof r.content !== 'string' || !r.content || r.content.length > MAX_CONTENT_CHARS) return null;
  if (CONTROL_RE.test(r.content)) return null;
  // Disappearing messages stay where they were: a copy elsewhere would outlive its timer.
  if (r.burnAtNs !== undefined && r.burnAtNs !== null) return null;
  if (r.ephemeral === true || r.deleted === true || r.tombstone === true) return null;
  const sentAtNs = toMs(r.sentAtNs ?? r.sentAt);
  if (!(sentAtNs >= MIN_SENT_MS) || sentAtNs > now + FUTURE_SKEW_MS) return null;
  const senderAddress = typeof r.senderAddress === 'string' ? r.senderAddress.toLowerCase() : '';
  if (senderAddress && !ADDR_RE.test(senderAddress)) return null;
  const senderInboxId = typeof r.senderInboxId === 'string' ? r.senderInboxId.toLowerCase().replace(/^0x/, '') : '';
  if (senderInboxId && !INBOX_RE.test(senderInboxId)) return null;
  const status = typeof r.status === 'string' && STATUSES.has(r.status) ? r.status : 'delivered';
  const out: RelayRecord = { id, conversationId, senderAddress, senderInboxId, content: r.content, sentAtNs, status, isMe: r.isMe === true };
  if (r.edited === true) out.edited = true;
  return out;
}

export interface SelectOptions {
  now: number;
  /** The signed-in account (lower case). */
  account: string;
  /** This inbox (lower case, no 0x). */
  selfInboxId: string;
  /** Conversation keys ("dm-…") the signed-in account lists on this device. */
  listed: ReadonlySet<string>;
  /** False for a record the person cleared, deleted or hid on this device. */
  visible?: (rec: RelayRecord) => boolean;
  perConversation?: number;
  total?: number;
}

/** True when a record was written by the signed-in account (by inbox or by address). */
export function isOwnRecord(rec: RelayRecord, account: string, selfInboxId: string): boolean {
  if (selfInboxId && rec.senderInboxId && rec.senderInboxId === selfInboxId) return true;
  return rec.isMe && !!account && rec.senderAddress === account;
}

/**
 * What a device sends in answer to a request: its stored messages, checked, limited to the signed-in
 * account's conversations (listed by it on this device, or where it wrote), the most recent ones per
 * conversation and in total, oldest first.
 */
export function selectRecords(all: readonly unknown[], o: SelectOptions): RelayRecord[] {
  const account = o.account.toLowerCase();
  const self = o.selfInboxId.toLowerCase().replace(/^0x/, '');
  const perConv = o.perConversation ?? PER_CONVERSATION_MAX;
  const total = o.total ?? TOTAL_MAX;
  const byConv = new Map<string, RelayRecord[]>();
  const ownConvs = new Set<string>();
  const seen = new Set<string>();
  for (const raw of all) {
    const rec = sanitizeRecord(raw, o.now);
    if (!rec || seen.has(rec.id)) continue;
    seen.add(rec.id);
    if (isOwnRecord(rec, account, self)) ownConvs.add(rec.conversationId);
    const list = byConv.get(rec.conversationId);
    if (list) list.push(rec); else byConv.set(rec.conversationId, [rec]);
  }
  const picked: RelayRecord[] = [];
  for (const [conv, list] of byConv) {
    if (!o.listed.has(conv) && !ownConvs.has(conv)) continue; // another account's cache on this browser
    const visible = o.visible ? list.filter((r) => o.visible!(r)) : list;
    visible.sort((a, b) => b.sentAtNs - a.sentAtNs);
    picked.push(...visible.slice(0, perConv));
  }
  picked.sort((a, b) => b.sentAtNs - a.sentAtNs);
  return picked.slice(0, total).sort((a, b) => a.sentAtNs - b.sentAtNs || a.id.localeCompare(b.id));
}

/** The capsules for one answer, each under MAX_CHUNK_BYTES, at most MAX_CHUNKS (the newest kept). */
export function encodeCapsules(rid: string, recs: readonly RelayRecord[], maxBytes = MAX_CHUNK_BYTES, maxChunks = MAX_CHUNKS): string[] {
  if (!RID_RE.test(rid)) return [];
  const envelope = (i: number, n: number, batch: readonly RelayRecord[]) => DEVHIST_CAP_PREFIX + JSON.stringify({ v: 1, rid, i, n, recs: batch });
  // Room for the envelope with the largest i and n this answer can have.
  const budget = maxBytes - utf8Bytes(envelope(maxChunks, maxChunks, []));
  const batches: RelayRecord[][] = [];
  let cur: RelayRecord[] = [];
  let size = 0;
  for (const rec of recs) {
    const bytes = utf8Bytes(JSON.stringify(rec)) + 1;
    if (bytes > budget) continue; // a single record too large for any chunk
    if (cur.length && size + bytes > budget) { batches.push(cur); cur = []; size = 0; }
    cur.push(rec);
    size += bytes;
  }
  if (cur.length) batches.push(cur);
  // Too many chunks: keep the newest messages (records are oldest first).
  const kept = batches.length > maxChunks ? batches.slice(batches.length - maxChunks) : batches;
  return kept.map((batch, i) => envelope(i, kept.length, batch));
}

/** A capsule with every record checked, or null when anything about it is wrong. */
export function decodeCapsule(content: unknown, now: number): HistoryCapsule | null {
  if (typeof content !== 'string' || !content.startsWith(DEVHIST_CAP_PREFIX)) return null;
  if (utf8Bytes(content) > 128 * 1024) return null;
  try {
    const raw = JSON.parse(content.slice(DEVHIST_CAP_PREFIX.length));
    if (!raw || raw.v !== 1 || !Array.isArray(raw.recs)) return null;
    const rid = String(raw.rid ?? '');
    const i = Number(raw.i);
    const n = Number(raw.n);
    if (!RID_RE.test(rid) || !Number.isInteger(i) || !Number.isInteger(n) || n < 1 || n > MAX_CHUNKS || i < 0 || i >= n) return null;
    const recs: RelayRecord[] = [];
    for (const r of raw.recs) {
      const rec = sanitizeRecord(r, now);
      if (!rec) return null; // a malformed capsule is dropped whole
      recs.push({ ...rec, relayed: true });
    }
    return { rid, i, n, recs };
  } catch {
    return null;
  }
}
