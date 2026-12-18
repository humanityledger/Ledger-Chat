/**
 * lib/chat/queue-ack.ts — what DELETE /api/chat/queue may remove (D15 of the 18 Dec 2026 prompt).
 *
 * The route used to read "no ids" as "delete everything for this recipient": a client bug that sent an
 * empty list (nothing saved yet) erased messages it had never read. Now emptying the whole queue must
 * be asked for in so many words (`{ all: true }`), and a list of ids is bounded and checked.
 */

export const MAX_ACK_IDS = 500;
const ID = /^[A-Za-z0-9_:.-]{1,128}$/;

export type AckRequest = { kind: 'ids'; ids: string[] } | { kind: 'all' } | { kind: 'invalid'; reason: string };

export function readAckRequest(body: unknown): AckRequest {
  const b = (body && typeof body === 'object' ? body : {}) as { ids?: unknown; all?: unknown };
  if (b.all === true && b.ids === undefined) return { kind: 'all' };
  if (!Array.isArray(b.ids)) return { kind: 'invalid', reason: 'ids must be a list of message ids, or all: true' };
  if (b.ids.length === 0) return { kind: 'invalid', reason: 'ids is empty: nothing to acknowledge' };
  if (b.ids.length > MAX_ACK_IDS) return { kind: 'invalid', reason: `at most ${MAX_ACK_IDS} ids per call` };
  const ids = b.ids.filter((x): x is string => typeof x === 'string' && ID.test(x));
  if (ids.length !== b.ids.length) return { kind: 'invalid', reason: 'every id must be a short string' };
  return { kind: 'ids', ids: [...new Set(ids)] };
}
