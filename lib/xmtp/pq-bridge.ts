/**
 * lib/xmtp/pq-bridge.ts: the single point where the chat meets the post-quantum layer
 * (lib/crypto/pq-envelope/session.ts). B1 of docs/plan/PROMPT_TODO_LO_QUE_FALTA_2026-12-17.md.
 *
 * Sending (lib/xmtp/client.ts sendMessage, DMs only, never signals or groups): pqOutgoing() returns
 * the content to send (an envelope when the conversation's layer is active) and any session
 * message that has to go first; pqAfterSend() remembers the plaintext under XMTP's message id.
 * When the layer is active and sealing fails, or it cannot be known whether it is, it throws: a message is
 * never sent in clear instead.
 *
 * Reading (getMessages, recentDmMessagesFull, streamMessages): pqTransform() runs on every message.
 * Messages of the layer never reach the UI as raw JSON: control messages are dropped, envelopes
 * become their text (`pq: true`) or a notice (`pqUnavailable`), and a plain message after the
 * other person used the layer carries `pqDowngrade: true`. No screen shows that mark yet: it has to,
 * before the switch is turned on (docs/ADR/011-una-sesion-un-aparato.md, "Antes de encenderla").
 *
 * NEXT_PUBLIC_PQ_DM=1 lets people turn the layer on. With it off, nothing is ever sealed or
 * announced; reading still hides control messages and shows envelopes as "not available".
 */
import type { ChatClient as Client } from '@/lib/xmtp/contract';
import { movedView, withoutMoved } from '@/lib/xmtp/settle';
import { isPqMessage, PqConversation, unavailableText, type PqStatus } from '@/lib/crypto/pq-envelope/session';

/** Read by its literal name so Next.js inlines it in the client bundle. */
export const PQ_DM_ENABLED = process.env.NEXT_PUBLIC_PQ_DM === '1';

const INSTALLATIONS_TTL_MS = 5 * 60_000;
/** The network may not answer, and a client that was closed never does: the chat does not wait for it. */
const ANSWER_MS = 5_000;

type AnyClient = Client | any;

/**
 * The notice shown in place of a message this device cannot open, in the page's language. Kept
 * here (not in lib/i18n/messages) because it replaces message content outside React.
 */
const NOTICES: Record<string, Record<'no-session' | 'wrong-sender' | 'other', string>> = {
  en: { 'no-session': unavailableText('no-session'), 'wrong-sender': unavailableText('wrong-sender'), other: unavailableText('other') },
  es: {
    'no-session': 'Mensaje post-cuántico no disponible en este dispositivo.',
    'wrong-sender': 'Un mensaje post-cuántico no superó la comprobación del remitente y se ha ocultado.',
    other: 'No se pudo abrir este mensaje post-cuántico.',
  },
  de: {
    'no-session': 'Post-Quanten-Nachricht auf diesem Gerät nicht verfügbar.',
    'wrong-sender': 'Eine Post-Quanten-Nachricht hat die Absenderprüfung nicht bestanden und wird ausgeblendet.',
    other: 'Diese Post-Quanten-Nachricht konnte nicht geöffnet werden.',
  },
  ru: {
    'no-session': 'Постквантовое сообщение недоступно на этом устройстве.',
    'wrong-sender': 'Постквантовое сообщение не прошло проверку отправителя и скрыто.',
    other: 'Не удалось открыть это постквантовое сообщение.',
  },
  zh: {
    'no-session': '此设备上无法查看这条后量子消息。',
    'wrong-sender': '一条后量子消息未通过发送者验证，已隐藏。',
    other: '无法打开这条后量子消息。',
  },
};

export function pqNotice(reason: string, lang?: string): string {
  let l = lang;
  if (!l) {
    try {
      l = typeof document !== 'undefined' ? document.documentElement.lang : 'en';
    } catch {
      l = 'en';
    }
  }
  const table = NOTICES[String(l || 'en').slice(0, 2).toLowerCase()] ?? NOTICES.en;
  return reason === 'no-session' || reason === 'wrong-sender' ? table[reason] : table.other;
}

/** One layer for each pair of people, whatever number of conversations XMTP has underneath: with a second device
 *  there are two, messages come with the id of either, and the one to write in changes (26 Dec 2026, real SDK). */
const convs = new Map<string, PqConversation>();
const peerOf = new Map<string, string | null>();
const installations = new Map<string, { at: number; ids: string[] }>();
/** The client in use for each account. It changes when the chat starts again, and the layer goes on with the new one. */
const clientOf = new Map<string, AnyClient>();

const answered = <T>(ask: () => Promise<T> | T | undefined): Promise<T | undefined> =>
  new Promise((done) => {
    const t = setTimeout(() => done(undefined), ANSWER_MS);
    const end = (v?: T) => { clearTimeout(t); done(v); };
    Promise.resolve().then(ask).then(end, () => end());
  });

const norm = (id: unknown) => String(id ?? '').toLowerCase().replace(/^0x/, '');

async function installationsOf(self: string, inbox: string): Promise<string[]> {
  const key = norm(inbox);
  const hit = installations.get(key);
  if (hit && Date.now() - hit.at < INSTALLATIONS_TTL_MS) return hit.ids;
  const states = await answered<any[]>(() => clientOf.get(self)?.preferences?.inboxStateFromInboxIds?.([inbox], true));
  const ids: string[] = (states?.[0]?.installations ?? [])
    .map((i: any) => norm(i?.id ?? i?.installationId))
    .filter((i: string) => i.length >= 8);
  // An empty answer is not cached: it means "unknown", and every check fails closed on it.
  if (ids.length > 0) installations.set(key, { at: Date.now(), ids });
  return ids;
}

/** Forget cached installation lists (call when XMTP reports a new or revoked installation). */
export function pqForgetInstallations(): void {
  installations.clear();
}

async function peerInboxOf(client: AnyClient, conversationId: string, dm?: any): Promise<string | null> {
  // By account too: when two accounts of one browser write to each other, "the other person" is not the same for both.
  const id = `${norm(client?.inboxId)}|${norm(conversationId)}`;
  if (peerOf.has(id)) return peerOf.get(id)!;
  let convo = dm;
  if (!convo) convo = await answered<any>(() => client?.conversations?.getConversationById?.(conversationId));
  let peer: string | null = null;
  if (convo && typeof convo.peerInboxId === 'function') {
    peer = String((await answered(() => convo.peerInboxId())) ?? '') || null;
  }
  // Only a definite answer is cached; a DM whose peer could not be read is asked again.
  if (peer || (convo && typeof convo.peerInboxId !== 'function')) peerOf.set(id, peer);
  return peer;
}

/** The layer for one DM, or null for a group or when the client is not ready. */
async function conversationFor(client: AnyClient, conversationId: string, dm?: any): Promise<PqConversation | null> {
  const self = String(client?.inboxId ?? '');
  const selfInstallation = norm(client?.installationId);
  if (!self || selfInstallation.length < 8 || !conversationId) return null;
  clientOf.set(norm(self), client);
  const peer = await peerInboxOf(client, conversationId, dm);
  if (!peer) return null;
  const pair = pairOf(self, peer);
  // Started again as another device in the same page: the one before does not go on writing.
  const key = `${norm(self)}|${selfInstallation}|${pair}`;
  const existing = convs.get(key);
  if (existing) return existing;
  const [{ createPqStore }, { getXWing }] = await Promise.all([import('@/lib/chat/pq-store'), import('@/lib/crypto/pq-envelope/runtime')]);
  // Two calls at once must not make two: each would seal with the same chain.
  const made = convs.get(key);
  if (made) return made;
  const conv = new PqConversation(pair, {
    xwing: getXWing(),
    store: createPqStore(norm(self)),
    selfInboxId: self,
    selfInstallationId: selfInstallation,
    members: async () => [self, peer],
    installationsOf: (inbox) => installationsOf(norm(self), inbox),
  });
  convs.set(key, conv);
  return conv;
}

/** The same name on both sides, and bound into every key and message of the layer. */
const pairOf = (a: string, b: string) => `dm:${[norm(a), norm(b)].sort().join(':')}`;

function known(client: AnyClient, conversationId: string): PqConversation | undefined {
  const self = norm(client?.inboxId);
  const peer = peerOf.get(`${self}|${norm(conversationId)}`);
  return peer ? convs.get(`${self}|${norm(client?.installationId)}|${pairOf(self, peer)}`) : undefined;
}

const sentAtOf = (m: any): number | undefined => {
  const ns = m?.sentAtNs;
  return typeof ns === 'bigint' ? Number(ns / 1_000_000n) : undefined;
};

// ── sending ──────────────────────────────────────────────────────────────────

export interface Outgoing {
  /** Messages of the layer to send first, in order (a renewed prekey, a new session). Tell pqPosted() about each. */
  pre: string[];
  content: string;
  /** The plaintext, when `content` is an envelope (for pqAfterSend). */
  plain?: string;
}

export async function pqOutgoing(client: AnyClient, dm: any, content: string): Promise<Outgoing> {
  if (!PQ_DM_ENABLED || isPqMessage(content) || !dm?.id) return { pre: [], content };
  const conv = await conversationFor(client, String(dm.id), dm);
  // A private chat, and it is not known with whom: neither is whether it goes sealed. The next try asks again.
  if (!conv) throw new Error('pq-bridge: the other person of this chat is not known yet.');
  if (!(await conv.enabled())) return { pre: [], content };
  const pre: string[] = [];
  // Renewal rides on sending: a prekey with less than a day left is replaced first.
  const renewed = await conv.prekey();
  if (renewed) pre.push(renewed);
  const session = await conv.maybeStartSession();
  if (session) pre.push(session);
  if (!(await conv.active())) {
    if (!(await conv.mustSeal())) return { pre, content };
    // It was on, and what it needs is missing (this browser became another device, or its state was damaged): it is
    // in the history. If not, the message waits; the person can also turn the layer off in this chat.
    if (await goBack(client, String(dm.id), conv)) { const again = await conv.maybeStartSession(); if (again) pre.push(again); }
    if (!(await conv.active())) throw new Error('pq-bridge: this chat goes sealed, and it cannot be sealed yet.');
  }
  const envelope = await conv.seal(content);
  return { pre, content: envelope, plain: content };
}

/** A prekey or session was published, not only written down here to go later: the layer does not give it again. */
export async function pqPosted(client: AnyClient, conversationId: string, content: string): Promise<void> {
  await known(client, conversationId)?.posted(content).catch(() => undefined);
}

export async function pqAfterSend(client: AnyClient, conversationId: string, messageId: string | undefined, plain: string | undefined, envelope?: string): Promise<void> {
  if (!plain || !messageId) return;
  await known(client, conversationId)?.rememberSent(messageId, plain, envelope).catch(() => undefined);
}

/** When the history of each chat was last gone through. */
const wentBack = new Map<string, number>();
/** Not more often than this for one chat, whatever arrives: anybody can send envelopes that nothing opens. */
const GO_BACK_MS = 60_000;

/**
 * Only the end of a chat is loaded, and what opens it may be further back: with the app closed for some days, for one.
 * The prekeys and sessions that this device has, all of them at once.
 */
async function goBack(client: AnyClient, conversationId: string, conv: PqConversation): Promise<boolean> {
  const key = `${norm(client?.inboxId)}|${norm(client?.installationId)}|${conversationId}`;
  if (Date.now() - (wentBack.get(key) ?? -Infinity) < GO_BACK_MS) return false;
  wentBack.set(key, Date.now());
  const dm = await answered<any>(() => client?.conversations?.getConversationById?.(conversationId));
  const all = (await answered<any[]>(() => dm?.messages?.())) ?? [];
  const control = all.filter((m) => isPqMessage(m?.content) && !String(m.content).startsWith('{"type":"hl.pq"'));
  for (const m of control) await conv.open({ id: String(m.id ?? ''), content: m.content, senderInboxId: String(m.senderInboxId ?? ''), sentAt: sentAtOf(m) });
  return control.length > 0;
}

// ── reading ──────────────────────────────────────────────────────────────────

/** Returns the message to show, or null to hide it. Never throws. */
export async function pqTransform<T extends Record<string, any>>(client: AnyClient, m: T): Promise<T | null> {
  // One written again, or the note that says so (settle.ts). Here because every reading passes here.
  const shown = movedView(m);
  if (!shown) return null;
  m = shown;
  try {
    const content = m?.content;
    const conversationId = String(m?.conversationId ?? '');
    if (!isPqMessage(content)) {
      if (typeof content !== 'string' || !conversationId) return m;
      // With the switch on, the layer is asked about every private message: after a reload it is not known yet, and
      // a message without it from somebody who uses it has to be marked all the same.
      const conv = PQ_DM_ENABLED ? await conversationFor(client, conversationId) : null;
      if (!conv) return m;
      const r = await conv.open({ id: String(m.id ?? ''), content, senderInboxId: String(m.senderInboxId ?? ''), sentAt: sentAtOf(m) });
      return r.kind === 'plain' && r.warn ? Object.assign(Object.create(Object.getPrototypeOf(m)), m, { pqDowngrade: true }) : m;
    }
    // Off: nothing of the layer is read, kept or worked out. Whoever sends such messages gets nothing done.
    const conv = PQ_DM_ENABLED && conversationId ? await conversationFor(client, conversationId) : null;
    if (!conv) {
      if (!String(content).trimStart().startsWith('{"type":"hl.pq"')) return null;
      return Object.assign(Object.create(Object.getPrototypeOf(m)), m, { content: pqNotice('no-session'), pqUnavailable: 'no-session' });
    }
    const say = { id: String(m.id ?? ''), content, senderInboxId: String(m.senderInboxId ?? ''), sentAt: sentAtOf(m) };
    let r = await conv.open(say);
    const noKey = r.kind === 'unavailable' && (r.reason === 'no-session' || r.reason === 'wrong-sender');
    if (noKey && (await goBack(client, conversationId, conv))) r = await conv.open(say);
    if (r.kind === 'control') return null;
    if (r.kind === 'text') return Object.assign(Object.create(Object.getPrototypeOf(m)), m, { content: r.text, pq: true });
    if (r.kind === 'unavailable') return Object.assign(Object.create(Object.getPrototypeOf(m)), m, { content: pqNotice(r.reason), pqUnavailable: r.reason });
    return m;
  } catch {
    // Never show the raw JSON of the layer, even on an unexpected error.
    return isPqMessage(m?.content) ? null : m;
  }
}

export async function pqTransformList<T extends Record<string, any>>(client: AnyClient, list: T[] | null | undefined): Promise<T[]> {
  if (!Array.isArray(list) || list.length === 0) return list ?? [];
  list = withoutMoved(list);
  if (!PQ_DM_ENABLED && !list.some((m) => isPqMessage(m?.content)) && !list.some((m) => known(client, String(m?.conversationId ?? '')))) return list;
  // Read from the oldest on, whatever the order of the list: what opens a message was sent before it.
  const at = (m: any): bigint => { try { return BigInt(m?.sentAtNs ?? 0); } catch { return 0n; } };
  const byAge = list.map((m, i) => ({ m, i, at: at(m) })).sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : a.i - b.i));
  const shown = new Map<number, T>();
  for (const { m, i } of byAge) {
    const t = await pqTransform(client, m);
    if (t) shown.set(i, t);
  }
  return list.flatMap((_, i) => (shown.has(i) ? [shown.get(i)!] : []));
}

// ── turning it on and off ────────────────────────────────────────────────────

export interface PqControl {
  status(): Promise<PqStatus>;
  /** Turns the layer on: returns the prekey message to send in this DM, or null if still fresh. */
  enable(): Promise<string | null>;
  disable(): Promise<void>;
}

export async function pqControlFor(client: AnyClient, dm: any): Promise<PqControl | null> {
  if (!PQ_DM_ENABLED || !dm?.id) return null;
  const conv = await conversationFor(client, String(dm.id), dm);
  if (!conv) return null;
  return {
    status: () => conv.status(),
    enable: () => conv.prekey(),
    disable: () => conv.disable(),
  };
}

/** For tests only. */
export function __resetPqBridge(): void {
  convs.clear();
  clientOf.clear();
  wentBack.clear();
  peerOf.clear();
  installations.clear();
}
