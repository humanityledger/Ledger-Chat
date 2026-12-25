/**
 * lib/xmtp/pq-bridge.ts: the single point where the chat meets the post-quantum layer
 * (lib/crypto/pq-envelope/session.ts). B1 of docs/plan/PROMPT_TODO_LO_QUE_FALTA_2026-12-17.md.
 *
 * Sending (lib/xmtp/client.ts sendMessage, DMs only, never signals or groups): pqOutgoing() returns
 * the content to send (an envelope when the conversation's layer is active) and any session
 * message that has to go first; pqAfterSend() remembers the plaintext under XMTP's message id.
 * When the layer is active and sealing fails, it throws: a message is never sent in clear instead.
 *
 * Reading (getMessages, recentDmMessagesFull, streamMessages): pqTransform() runs on every message.
 * Messages of the layer never reach the UI as raw JSON: control messages are dropped, envelopes
 * become their text (`pq: true`) or a notice (`pqUnavailable`), and a plain message after the
 * other person used the layer carries `pqDowngrade: true`.
 *
 * NEXT_PUBLIC_PQ_DM=1 lets people turn the layer on. With it off, nothing is ever sealed or
 * announced; reading still hides control messages and shows envelopes as "not available".
 */
import type { ChatClient as Client } from '@/lib/xmtp/contract';
import { isPqMessage, PqConversation, unavailableText, type PqStatus } from '@/lib/crypto/pq-envelope/session';

/** Read by its literal name so Next.js inlines it in the client bundle. */
export const PQ_DM_ENABLED = process.env.NEXT_PUBLIC_PQ_DM === '1';

const INSTALLATIONS_TTL_MS = 5 * 60_000;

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

const convs = new Map<string, PqConversation>();
const peerOf = new Map<string, string | null>();
const installations = new Map<string, { at: number; ids: string[] }>();

const norm = (id: unknown) => String(id ?? '').toLowerCase().replace(/^0x/, '');

async function installationsOf(client: AnyClient, inbox: string): Promise<string[]> {
  const key = norm(inbox);
  const hit = installations.get(key);
  if (hit && Date.now() - hit.at < INSTALLATIONS_TTL_MS) return hit.ids;
  let states: any[] | undefined;
  try {
    states = await client?.preferences?.inboxStateFromInboxIds?.([inbox], true);
  } catch {
    states = undefined;
  }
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
  const id = norm(conversationId);
  if (peerOf.has(id)) return peerOf.get(id)!;
  let convo = dm;
  if (!convo) {
    try {
      convo = await client?.conversations?.getConversationById?.(conversationId);
    } catch {
      convo = null;
    }
  }
  let peer: string | null = null;
  if (convo && typeof convo.peerInboxId === 'function') {
    try {
      peer = String((await convo.peerInboxId()) ?? '') || null;
    } catch {
      peer = null;
    }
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
  const key = `${norm(self)}|${conversationId}`;
  const existing = convs.get(key);
  if (existing) return existing;
  const peer = await peerInboxOf(client, conversationId, dm);
  if (!peer) return null;
  const [{ createPqStore }, { getXWing }] = await Promise.all([import('@/lib/chat/pq-store'), import('@/lib/crypto/pq-envelope/runtime')]);
  const conv = new PqConversation(conversationId, {
    xwing: getXWing(),
    store: createPqStore(norm(self)),
    selfInboxId: self,
    selfInstallationId: selfInstallation,
    members: async () => [self, peer],
    installationsOf: (inbox) => installationsOf(client, inbox),
  });
  convs.set(key, conv);
  return conv;
}

function known(client: AnyClient, conversationId: string): PqConversation | undefined {
  return convs.get(`${norm(client?.inboxId)}|${conversationId}`);
}

// ── sending ──────────────────────────────────────────────────────────────────

export interface Outgoing {
  /** Messages of the layer to send first, in order (a new session). */
  pre: string[];
  content: string;
  /** The plaintext, when `content` is an envelope (for pqAfterSend). */
  plain?: string;
}

export async function pqOutgoing(client: AnyClient, dm: any, content: string): Promise<Outgoing> {
  if (!PQ_DM_ENABLED || isPqMessage(content) || !dm?.id) return { pre: [], content };
  const conv = await conversationFor(client, String(dm.id), dm);
  if (!conv || !(await conv.enabled())) return { pre: [], content };
  const pre: string[] = [];
  // Renewal rides on sending: a prekey with less than a day left is replaced first.
  const renewed = await conv.prekey();
  if (renewed) pre.push(renewed);
  const session = await conv.maybeStartSession();
  if (session) pre.push(session);
  if (!(await conv.active())) return { pre, content };
  const envelope = await conv.seal(content);
  return { pre, content: envelope, plain: content };
}

export async function pqAfterSend(client: AnyClient, conversationId: string, messageId: string | undefined, plain: string | undefined): Promise<void> {
  if (!plain || !messageId) return;
  await known(client, conversationId)?.rememberSent(messageId, plain).catch(() => undefined);
}

// ── reading ──────────────────────────────────────────────────────────────────

/** Returns the message to show, or null to hide it. Never throws. */
export async function pqTransform<T extends Record<string, any>>(client: AnyClient, m: T): Promise<T | null> {
  try {
    const content = m?.content;
    const conversationId = String(m?.conversationId ?? '');
    if (!isPqMessage(content)) {
      const conv = conversationId ? known(client, conversationId) : undefined;
      if (!conv || typeof content !== 'string') return m;
      const r = await conv.open({ id: String(m.id ?? ''), content, senderInboxId: String(m.senderInboxId ?? '') });
      return r.kind === 'plain' && r.warn ? Object.assign(Object.create(Object.getPrototypeOf(m)), m, { pqDowngrade: true }) : m;
    }
    const conv = conversationId ? await conversationFor(client, conversationId) : null;
    if (!conv) {
      if (!String(content).trimStart().startsWith('{"type":"hl.pq"')) return null;
      return Object.assign(Object.create(Object.getPrototypeOf(m)), m, { content: pqNotice('no-session'), pqUnavailable: 'no-session' });
    }
    const r = await conv.open({ id: String(m.id ?? ''), content, senderInboxId: String(m.senderInboxId ?? '') });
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
  if (!list.some((m) => isPqMessage(m?.content)) && !list.some((m) => known(client, String(m?.conversationId ?? '')))) return list;
  const out: T[] = [];
  for (const m of list) {
    const t = await pqTransform(client, m);
    if (t) out.push(t);
  }
  return out;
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
  peerOf.clear();
  installations.clear();
}
