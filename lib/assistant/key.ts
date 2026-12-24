/**
 * lib/assistant/key.ts: which keys are accepted. Two are refused on purpose:
 *  - a sign-in token of a Claude subscription ("sk-ant-oat…"): Anthropic does not let other apps use it;
 *  - an administration key ("sk-ant-admin…"): it can manage a whole organisation, and a chat must not hold it.
 */
export type KeyProblem = 'empty' | 'subscription' | 'admin' | 'shape';
export type KeyRead = { ok: true; key: string } | { ok: false; why: KeyProblem };

export function readKey(raw: string): KeyRead {
  const key = raw.replace(/[\s\u200b-\u200d\ufeff"'`]/g, '');
  if (!key) return { ok: false, why: 'empty' };
  if (/^sk-ant-(oat|ort|sid)/i.test(key)) return { ok: false, why: 'subscription' };
  if (/^sk-ant-admin/i.test(key)) return { ok: false, why: 'admin' };
  // Printable ASCII only: anything else would make the request header invalid.
  if (!/^sk-ant-[A-Za-z0-9_-]{20,300}$/.test(key)) return { ok: false, why: 'shape' };
  return { ok: true, key };
}

/** All the page ever shows of a saved key. */
export const keyTail = (key: string): string => `sk-ant-…${key.slice(-4)}`;
