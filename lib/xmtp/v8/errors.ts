/**
 * lib/xmtp/v8/errors.ts — what the app does with an SDK 8 error (phase M3).
 *
 * SDK 8 errors carry details { code, category, retryable, message }. The plan
 * (docs/xmtp/SELF_HOSTED_MIGRATION.md, M3) says: decide by details.code and category, never by the
 * text, because texts change between releases. This maps them to the few actions the chat knows.
 */
import type { ErrorCategory } from '@xmtp/browser-sdk-v8';

export type V8ErrorAction =
  | 'retry' // transient: try again with backoff
  | 'reauth' // the credential was refused: drop it and fetch a new one
  | 'reconnect' // the stream or connection closed: rebuild it
  | 'user' // the input or the identity is wrong: tell the person
  | 'fatal'; // configuration or storage: stop and report

export interface V8ErrorDetails {
  code: string;
  category: ErrorCategory;
  retryable: boolean;
  message?: string;
}

const CATEGORIES: ReadonlySet<string> = new Set([
  'input', 'network', 'storage', 'identity', 'conversation', 'callback', 'lifecycle', 'configuration', 'notification', 'stream', 'unknown',
]);

/** The details of an SDK 8 error, or null for anything else (a plain Error, a string, a fetch failure). */
export function v8Details(err: unknown): V8ErrorDetails | null {
  const d = (err as { details?: unknown } | null)?.details as Partial<V8ErrorDetails> | undefined;
  if (!d || typeof d.code !== 'string' || typeof d.category !== 'string' || !CATEGORIES.has(d.category)) return null;
  return { code: d.code, category: d.category as ErrorCategory, retryable: d.retryable === true, message: typeof d.message === 'string' ? d.message : undefined };
}

/** Codes are matched by shape, not by full text: anything naming a credential or auth is a re-auth. */
const AUTH_CODE = /(^|[._-])(credential|unauthenticated|unauthorized|auth|token)([._-]|$)/i;

export function v8ErrorAction(err: unknown): V8ErrorAction {
  const d = v8Details(err);
  if (!d) return 'fatal';
  if (AUTH_CODE.test(d.code)) return 'reauth';
  switch (d.category) {
    case 'network':
      return 'retry';
    case 'stream':
    case 'lifecycle':
      return d.retryable ? 'reconnect' : 'fatal';
    case 'input':
    case 'identity':
    case 'conversation':
      return d.retryable ? 'retry' : 'user';
    case 'configuration':
    case 'storage':
      return 'fatal';
    default:
      return d.retryable ? 'retry' : 'fatal';
  }
}

/** A short, safe line for diagnostics: code and category, never the message (it can name addresses). */
export function v8ErrorTag(err: unknown): string {
  const d = v8Details(err);
  return d ? `${d.category}:${d.code}` : 'non-xmtp';
}
