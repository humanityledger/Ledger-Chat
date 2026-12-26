/**
 * lib/xmtp/settle.ts — a message is sent when the network has it, not when the SDK says "done" (C1-011 and C1-012, 26 Dec 2026).
 *
 * Two ways in which a message never left the device, both seen with the real SDK 5.2.0 (scripts/xmtp/every-message.mjs):
 *
 * 1. Left behind, and called sent. With two devices, or when two people write to each other for the first time at once, XMTP
 *    keeps two conversations under one chat, and every call goes to the one with the newest message, whichever was asked for.
 *    What was written without network in the other one stayed there: publishMessages() published the wrong one and said "done".
 * 2. Given up. When the connection goes just as a message leaves, the engine tries some eight times in two seconds and never
 *    again: every later publish says "Sync failed to wait for intent", also with the network well, and also for the messages
 *    after it, although those do go out.
 *
 * So the SDK is asked about the message itself. One that is not out although the network answers, before and after trying once
 * more, is written again in the conversation in use:
 *
 *   note "<id>"  →  the copy  →  note "<id>><id of the copy>"
 *
 * The first note goes alone and has to get out before there is a copy: when messages can be read but not sent, nothing piles up.
 * The first message may still come out one day. Then everybody sees one of the two, and what names it (an edit, "delete for
 * everyone") counts for the copy. A note is believed only when both are there, from whoever wrote it, and say the same, so it
 * cannot make a message of somebody else, or one that has no copy, go away.
 */
import { diag, short } from './diag';
import { isSealedPqEnvelope } from './message-kind';

/** Hidden also by the versions before this one: everything that starts with __HL_HIST_ is (lib/xmtp/message-kind.ts). */
export const MOVED_PREFIX = '__HL_HIST_MOVED__::';
/** The chat on the screen gives the bubble of `from` the id of its copy, `to`, both written by `by`. Only said of what was checked. */
export const MOVED_EVENT = 'hl:message-moved';
const tell = (from: string, to: string, by: string) => { if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(MOVED_EVENT, { detail: { from, to, by } })); };

/** Groups with something that waits for the network (groups.ts), for the outbox to know (waitsToPublish in client.ts). */
export const groupsWaiting = new Set<string>();

export class NotPublishedError extends Error {
  /** `id`: where the message is now, if it had to be moved. */
  constructor(readonly id: string) { super('not published yet'); this.name = 'NotPublishedError'; }
}

interface Conversations {
  getMessageById?: (id: string) => Promise<{ deliveryStatus?: unknown; conversationId?: unknown; content?: unknown; sentAtNs?: unknown } | undefined>;
  getDmByInboxId?: (inbox: string) => Promise<any>;
  sync?: () => Promise<unknown>;
}
interface Listed { id?: unknown; content?: unknown; senderInboxId?: unknown; sentAtNs?: unknown; deliveryStatus?: unknown }

/** 'unknown': this client cannot say (an invented one in a test, a message that is not here). */
async function stateOf(convs: Conversations | undefined, id: string) {
  const m = await convs?.getMessageById?.(id);
  const s = m?.deliveryStatus;
  const state = s === 'published' || s === 1 ? 'published' : s === 'failed' || s === 2 ? 'failed' : s === 'unpublished' || s === 0 ? 'unpublished' : 'unknown';
  return { state, m } as const;
}

const WAIT_MS = 10_000;
/** Whether the network answers now (that of the conversations of this client). */
export const answers = (convs: Conversations | undefined): Promise<boolean> =>
  Promise.race([Promise.resolve(convs?.sync?.()).then(() => !!convs?.sync, () => false), new Promise<boolean>((no) => setTimeout(() => no(false), WAIT_MS))]);

/** Is it on the network? For after a publish that failed: it can fail for another message. */
export const isOut = async (client: { conversations?: unknown } | undefined, id: string): Promise<boolean> =>
  (await stateOf(client?.conversations as Conversations | undefined, id).catch(() => null))?.state === 'published';

/**
 * After a publish, whatever it said (`failed`: its error): resolves with the id under which the message went out, once it is
 * out. Throws NotPublishedError while it is not, with the id to ask for next time.
 */
export function settle(client: { inboxId?: string; conversations?: unknown } | undefined, dm: any, id: string, publish: (dm: any) => Promise<unknown>, failed?: unknown, inTurn: InTurn = (f) => f()): Promise<string> {
  // The retry of the page and the outbox can ask for the same one at once: it is moved once.
  id = whereNow(id);
  let one = asked.get(id);
  if (!one) {
    one = settleNow(client, dm, id, publish, failed, inTurn).finally(() => asked.delete(id));
    asked.set(id, one);
  }
  return one;
}
const asked = new Map<string, Promise<string>>();
const movedTo = new Map<string, string>();
/** The note that went before the copy of each message, and when: one at a time. */
const notes = new Map<string, { id: string; at: number }>();
/** A note that does not get out may be one that the engine gave up on: another one, after 2 min, 4, 8… and at most every hour. */
const anotherNoteAfter = (written: number) => Math.min(60, 2 * 2 ** Math.max(0, written - 1)) * 60_000;
/** The calls that the SDK runs one at a time in a conversation (runSerial in client.ts, runGroupSerial in groups.ts). */
export type InTurn = <T>(run: () => Promise<T>) => Promise<T>;
const nsToMs = (v: unknown): number => { try { return Number(BigInt(String(v ?? 0)) / 1_000_000n); } catch { return 0; } };

async function settleNow(client: { inboxId?: string; conversations?: unknown } | undefined, dm: any, id: string, publish: (dm: any) => Promise<unknown>, failed: unknown, inTurn: InTurn): Promise<string> {
  const convs = client?.conversations as Conversations | undefined;
  const { state, m } = await stateOf(convs, id);
  if (state === 'published') return id;
  if (state === 'unknown') { if (failed) throw failed; return id; }
  const peer = typeof dm?.peerInboxId === 'function' ? await dm.peerInboxId() : null;
  const now = (peer && (await convs?.getDmByInboxId?.(peer))) || dm;
  if (typeof m?.content !== 'string' || !(await answers(convs))) throw new NotPublishedError(id);
  // In the conversation in use it may only be late: once more, with the network well before and after.
  if (state === 'unpublished' && String(m.conversationId ?? '') === String(now?.id ?? '')) {
    await Promise.resolve(publish(now)).catch(() => undefined);
    if ((await stateOf(convs, id)).state === 'published') return id;
    if (!(await answers(convs))) throw new NotPublishedError(id);
  }
  // Sealed by the post-quantum layer: the same envelope again would be a key used twice, and the other person could not open
  // it. It waits to be published where it is (docs/ADR/011-una-sesion-un-aparato.md, before turning the layer on).
  if (isSealedPqEnvelope(m.content)) throw new NotPublishedError(id);
  const self = lower(client?.inboxId);
  const after = (await inTurn(() => Promise.resolve(now.messages?.({ sentAfterNs: BigInt(String(m.sentAtNs ?? 1)) - 1n }))).catch(() => null)) as Listed[] | null;
  // Without what follows it, it cannot be known whether it was deleted or already written again: it waits.
  if (!Array.isArray(after)) throw new NotPublishedError(id);
  const mine = after.filter((x) => lower(x.senderInboxId) === self && typeof x.content === 'string') as (Listed & { content: string })[];
  // Deleted for everyone before it could leave: it does not come back.
  if (mine.some((x) => x.content === `__REVOKE__${id}`)) return id;
  // Already written again, the last time that the app was open.
  const before = mine.map((x) => noteOf(x)).find((n) => n?.from === id && n.to)?.to;
  if (before) {
    movedTo.set(id, before);
    tell(id, before, self);
    return settle(client, now, before, publish, undefined, inTurn);
  }
  // The first note: the one that is already written, if it may still go out. Then the network has as few as can be. Another
  // one only when this one may be one that the engine gave up on: something written after it went out, so sending works and
  // this did not; or, while nothing goes out, a few, further and further apart.
  const ns = (x: Listed) => { try { return BigInt(String(x.sentAtNs ?? 0)); } catch { return 0n; } };
  const written = mine.filter((x) => x.content === MOVED_PREFIX + id).map((x) => ({ id: String(x.id), at: nsToMs(x.sentAtNs), ns: ns(x) }));
  const kept = notes.get(id);
  if (kept && !written.some((x) => x.id === kept.id)) written.push({ ...kept, ns: BigInt(kept.at) * 1_000_000n });
  let note: { id: string; at: number } | undefined = written.sort((a, b) => a.at - b.at).at(-1);
  if (note && (await stateOf(convs, note.id)).state !== 'published') {
    const last = written.at(-1)!;
    const sends = mine.some((x) => ns(x) > last.ns && (x.deliveryStatus === 'published' || x.deliveryStatus === 1));
    if (sends || (written.length < 3 && Date.now() - note.at > anotherNoteAfter(written.length))) note = undefined;
  }
  if (!note) {
    note = { id: await inTurn(() => now.sendOptimistic(MOVED_PREFIX + id)), at: Date.now() };
    notes.set(id, note);
  }
  if ((await stateOf(convs, note.id)).state !== 'published') {
    await Promise.resolve(publish(now)).catch(() => undefined);
    if ((await stateOf(convs, note.id)).state !== 'published') throw new NotPublishedError(id);
  }
  // It may have gone with the note.
  if ((await stateOf(convs, id)).state === 'published') return id;
  diag('message_moved', { conv: short(now?.id), state });
  // Closed between the copy and the note that names it, there are two copies: rare (C1-015), and better than taking for the
  // copy another message with the same words.
  const to: string = await inTurn(() => now.sendOptimistic(m.content));
  await inTurn(() => now.sendOptimistic(`${MOVED_PREFIX}${id}>${to}`));
  movedTo.set(id, to);
  notes.delete(id);
  tell(id, to, self);
  await Promise.resolve(publish(now)).catch(() => undefined);
  if ((await stateOf(convs, to)).state === 'published') return to;
  throw new NotPublishedError(to);
}

/**
 * Publishes a chat or a group and makes sure that every message that waited in it is out: "done" is said of the conversation,
 * not of them. Throws while one is not, and `ids` says where each one is now. The same for chats and groups.
 */
export async function publishWaiting(w: { client?: { inboxId?: string; conversations?: unknown }; dm: any; ids: Set<string> }, publish: (dm: any) => Promise<unknown>, inTurn?: InTurn): Promise<void> {
  // It can fail because of one message and still have sent the others, so each one is asked for.
  const failed: unknown = await publish(w.dm).then(() => null, (e) => e);
  // Nothing to ask for (a receipt, a call): with the network well, what failed was a message that the engine has given up
  // on, and it would say the same for ever.
  let late: unknown = failed && !w.ids.size && !(await answers(w.client?.conversations as Conversations | undefined)) ? failed : null;
  for (const id of [...w.ids]) {
    try {
      await settle(w.client, w.dm, id, publish, failed, inTurn);
      w.ids.delete(id);
    } catch (e) {
      late = e;
      if (e instanceof NotPublishedError && e.id !== id) { w.ids.delete(id); w.ids.add(e.id); }
    }
  }
  if (late) throw late;
}

// ── what takes the place of what ─────────────────────────────────────────────

const lower = (s: unknown) => String(s ?? '').toLowerCase();
const isNote = (m: Listed | null | undefined): boolean => typeof m?.content === 'string' && m.content.startsWith(MOVED_PREFIX);
function noteOf(m: Listed): { from: string; to?: string; by: string } | null {
  if (!isNote(m)) return null;
  const n = /^([0-9a-f]{16,128})(?:>([0-9a-f]{16,128}))?$/i.exec(String(m.content).slice(MOVED_PREFIX.length).trim());
  return n && n[1] !== n[2] ? { from: n[1], to: n[2], by: lower(m.senderInboxId) } : null;
}

/** The last ones only: this is about messages of the last minutes. */
class Last<V> extends Map<string, V> {
  constructor(private readonly max: number) { super(); }
  override set(k: string, v: V): this { super.delete(k); super.set(k, v); if (this.size > this.max) super.delete(this.keys().next().value as string); return this; }
}
/** `who wrote both|the first one` → its copy, and what the copy says once it has been seen. */
const copies = new Last<{ to: string; says?: string }>(500);
/** What has just come, for a note that comes right after its copy, and notes whose copy has not come yet. */
const seen = new Last<string>(64);
const awaited = new Last<string>(64);
/** By the id alone, for what others say of it (a reaction, a reply, "read"): an id is of one message only. */
const copyOf = new Last<string>(500);
const told = new Last<true>(500);
const keyOf = (by: unknown, id: unknown) => `${lower(by)}|${String(id ?? '')}`;
/** Longer chains than this are not followed: they would hide a writer's messages with no trace. */
const MOST = 8;

/** A note counts once its copy is in hand: from whoever wrote the note, with what the copy says. The first that counts stays. */
function believe(by: string, from: string, to: string, says: unknown): boolean {
  const k = keyOf(by, from);
  if (copies.has(k) || typeof says !== 'string') return false;
  copies.set(k, { to, says });
  if (!copyOf.has(from)) copyOf.set(from, to);
  return true;
}
/** The first one is already on the screen: it goes, and its copy stays. */
function onScreen(by: string, from: string, to: string): void {
  const k = keyOf(by, from), c = copies.get(k);
  if (!c || told.has(k) || seen.get(k) !== c.says || !isGone({ id: from, senderInboxId: by, content: c.says })) return;
  told.set(k, true);
  tell(from, to, by);
}

/** A signal starts with what it does and the id of the message that it is about, maybe inside a disappearing wrapper. */
const ABOUT = /^((?:__BURN_\d+__::)*)(__(?:EDIT|REVOKE|REACT|PIN|UNPIN|REPLY|THREAD|READ|DELIVERED)__)([0-9a-f]{16,128})/i;
/** Where a chain of copies of one writer ends, or null when it is longer than MOST. */
function lastCopy(by: unknown, id: string): string | null {
  for (let i = 0; i < MOST; i++) { const c = copies.get(keyOf(by, id)); if (!c) return id; id = c.to; }
  return copies.has(keyOf(by, id)) ? null : id;
}
/** The same, whoever wrote it. */
function lastCopyOfId(id: string): string | null {
  for (let i = 0; i < MOST; i++) { const to = copyOf.get(id); if (!to) return id; id = to; }
  return copyOf.has(id) ? null : id;
}
/**
 * What is said of a message that was written again is said of its copy: an edit or a deletion by its writer, and a reaction,
 * a reply or "read" by anybody. Each still counts only as it counted before (an edit only from its writer, message-authority.ts).
 */
function aboutTheCopy<T extends Listed>(m: T): T {
  const a = typeof m?.content === 'string' ? ABOUT.exec(m.content) : null;
  if (!a) return m;
  const id = lastCopyOfId(a[3]);
  if (!id || id === a[3]) return m;
  return Object.assign(Object.create(Object.getPrototypeOf(m)), m, { content: a[1] + a[2] + id + (m.content as string).slice(a[0].length) }) as T;
}

/** The first of two that are the same, and the other one stays. */
function isGone(m: Listed): boolean {
  const c = typeof m?.content === 'string' ? copies.get(keyOf(m.senderInboxId, m.id)) : undefined;
  if (!c || c.says !== m.content) return false;
  // Notes that send one to another, and chains too long to follow: nothing goes away.
  const end = lastCopy(m.senderInboxId, c.to);
  return !!end && end !== String(m.id);
}

/** One message as it has to be shown, or null when it is a note, or the first of two that are the same. As they come, one by one. */
export function movedView<T extends Listed>(m: T): T | null {
  if (typeof m?.content !== 'string') return m;
  if (isNote(m)) {
    const n = noteOf(m);
    if (n?.to) {
      const says = seen.get(keyOf(n.by, n.to));
      if (says !== undefined) { if (believe(n.by, n.from, n.to, says)) onScreen(n.by, n.from, n.to); } else awaited.set(keyOf(n.by, n.to), n.from);
    }
    return null;
  }
  const k = keyOf(m.senderInboxId, m.id), from = awaited.get(k);
  if (from !== undefined) { awaited.delete(k); if (believe(lower(m.senderInboxId), from, String(m.id), m.content)) onScreen(lower(m.senderInboxId), from, String(m.id)); }
  if (isGone(m)) return null;
  seen.set(k, m.content);
  return aboutTheCopy(m);
}

/** A list as it has to be shown: without the notes, and with one of each two that are the same. The same list when there is nothing to do. */
export function withoutMoved<T extends Listed>(list: T[]): T[] {
  if (!Array.isArray(list)) return list;
  const pairs = list.map((m) => noteOf(m)).filter((n): n is { from: string; to: string; by: string } => !!n?.to);
  if (!pairs.length && !copies.size && !list.some(isNote)) return list;
  const here = new Map(list.map((m) => [keyOf(m?.senderInboxId, m?.id), m] as const));
  for (const n of pairs) { const copy = here.get(keyOf(n.by, n.to)); if (copy) believe(n.by, n.from, n.to, copy.content); }
  const gone = (m: T): boolean => {
    if (!isGone(m)) return false;
    const k = keyOf(m.senderInboxId, m.id);
    if (!told.has(k)) { told.set(k, true); tell(String(m.id), copies.get(k)!.to, lower(m.senderInboxId)); }
    return true;
  };
  const out = list.filter((m) => !isNote(m) && !gone(m)).map(aboutTheCopy);
  return out.length === list.length && out.every((m, i) => m === list[i]) ? list : out;
}

/** Where a message of this device is now. */
export function whereNow(id: string): string {
  while (movedTo.has(id)) id = movedTo.get(id)!;
  return id;
}
