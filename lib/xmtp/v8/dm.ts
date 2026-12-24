/**
 * lib/xmtp/v8/dm.ts — direct messages over SDK 8 (phase M3): open a DM, send text, stream what arrives.
 *
 * Written against the SDK 8 types (Conversations.getDmByIdentity / createDm, Dm.sendText with an
 * idempotency key, Dm.streamMessages with onConnectionStateChange). The minimal interfaces below are the
 * slice of those types this file uses, so the tests run with a fake and the SDK stays out of the bundle.
 *
 * Rules carried over from the 5.2.0 client (lib/xmtp/client.ts, dm-health.ts):
 *  - one DM per peer: look it up before creating it, and never create one while only reading;
 *  - one send per user action: the idempotency key makes a retried send the same message, not a second;
 *  - a stream that fails is reported with its state, never swallowed.
 */
import type { Client, ConnectionState, PublicIdentity } from '@xmtp/browser-sdk-v8';

export interface V8Message {
  readonly id: string;
  readonly senderInboxId: string;
  readonly content: { readonly kind: string; readonly value?: unknown };
}
export interface V8MessageStream extends AsyncIterable<V8Message> {
  return(): Promise<IteratorResult<V8Message>>;
}
export interface V8Dm {
  readonly id: string;
  sendText(text: string, options?: { idempotencyKey?: string; shouldPush?: boolean }): Promise<string>;
  streamMessages(options?: {
    signal?: AbortSignal;
    onConnectionStateChange?: (previous: ConnectionState | undefined, current: ConnectionState) => void;
    onClose?: (reason: { kind: 'closed' } | { kind: 'failed'; error: unknown }) => void;
  }): V8MessageStream;
}
export interface V8Conversations {
  getDmByIdentity(identity: PublicIdentity): Promise<V8Dm | undefined>;
  createDm(peer: PublicIdentity): Promise<V8Dm>;
}
export interface V8ClientLike {
  readonly conversations: V8Conversations;
  readonly inboxId: string;
}
/**
 * The compiler checks the slice above against the real SDK. Until 24 Dec 2026 `conversations` was
 * written here as a method; it is a property, so opening a chat would have thrown, and the tests passed
 * because their fake had the same mistake.
 */
export const asV8Client = (client: Client): V8ClientLike => client;

export class DmInputError extends Error {}

/** A peer's Ethereum identity, in lower case like our own (lib/xmtp/v8/signer.ts). */
export function peerIdentity(address: string): PublicIdentity {
  const a = String(address || '').trim().toLowerCase();
  if (!/^0x[0-9a-f]{40}$/.test(a)) throw new DmInputError('A direct message needs an Ethereum address.');
  return { identifier: a, kind: 'ethereum' };
}

/** The DM with a peer: the existing one if there is one, otherwise a new one. `create: false` only reads. */
export async function openDm(client: V8ClientLike, peerAddress: string, opts: { create?: boolean } = {}): Promise<V8Dm | null> {
  const id = peerIdentity(peerAddress);
  const convos = client.conversations;
  const found = await convos.getDmByIdentity(id);
  if (found) return found;
  if (opts.create === false) return null;
  return convos.createDm(id);
}

/** Maximum text length sent in one message; longer text is refused rather than cut. */
export const MAX_TEXT = 8000;

export async function sendText(dm: V8Dm, text: string, idempotencyKey: string): Promise<string> {
  const body = String(text ?? '');
  if (!body.trim()) throw new DmInputError('An empty message is not sent.');
  if (body.length > MAX_TEXT) throw new DmInputError(`A message has at most ${MAX_TEXT} characters.`);
  if (!/^[A-Za-z0-9_-]{8,128}$/.test(idempotencyKey)) throw new DmInputError('Each send needs its own idempotency key.');
  return dm.sendText(body, { idempotencyKey, shouldPush: true });
}

export interface StreamHandlers {
  onText(message: { id: string; from: string; text: string }): void;
  onState?(state: ConnectionState): void;
  onFailed?(error: unknown): void;
}

/**
 * Streams the DM's messages until `signal` aborts. Text and markdown arrive as text; other kinds
 * (reactions, receipts, attachments) are left to the code that handles them, not shown as text.
 * Our own messages are skipped: the sender already shows them.
 */
export async function streamDmText(dm: V8Dm, me: string, handlers: StreamHandlers, signal: AbortSignal): Promise<void> {
  const stream = dm.streamMessages({
    signal,
    onConnectionStateChange: (_prev, cur) => handlers.onState?.(cur),
    onClose: (reason) => {
      if (reason.kind === 'failed') handlers.onFailed?.(reason.error);
    },
  });
  try {
    for await (const m of stream) {
      if (signal.aborted) break;
      if (m.senderInboxId === me) continue;
      const k = m.content?.kind;
      if ((k === 'text' || k === 'markdown') && typeof m.content.value === 'string') {
        handlers.onText({ id: m.id, from: m.senderInboxId, text: m.content.value });
      }
    }
  } catch (err) {
    if (!signal.aborted) handlers.onFailed?.(err);
  } finally {
    await stream.return().catch(() => undefined);
  }
}
