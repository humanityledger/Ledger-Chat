/**
 * lib/xmtp/inbox-lookup.ts: one helper that asks the network who can be written to. 26 Dec 2026.
 *
 * The SDK's own Client.canMessage starts a worker with the whole engine (some 22 MB) for each question and
 * closes it only after a good answer. Without a network, or with a weak one, there is no good answer: each
 * message, receipt or call signal left one more behind, and after some calls in a row the page held 1.6 GB
 * and the browser closed it (scripts/ui/calls-two-person.mjs, whose network never answers).
 *
 * Here there is one, shared by every question, closed when nobody has asked for a while. One that does not
 * answer in time is closed too, and the next question gets another.
 */
export interface LookupIdentifier { identifier: string; identifierKind: 'Ethereum' }
/** The part of the SDK's Utils used here. */
export interface LookupWorker {
  getInboxIdForIdentifier(identifier: LookupIdentifier, env: string): Promise<string | undefined>;
  close(): void;
}

export const LOOKUP_IDLE_MS = 60_000;
/** Longer than the network ever takes to say no; a worker that failed to load never says anything. */
export const LOOKUP_ANSWER_MS = 20_000;
/** The SDK asked one by one; a list of fifty people took as many round trips. */
const AT_ONCE = 10;

export function createInboxLookup(make: () => LookupWorker, o: { idleMs?: number; answerMs?: number } = {}) {
  const idleMs = o.idleMs ?? LOOKUP_IDLE_MS; const answerMs = o.answerMs ?? LOOKUP_ANSWER_MS;
  type Helper = { worker: LookupWorker; asking: number; over: boolean; idle: ReturnType<typeof setTimeout> | null };
  let current: Helper | null = null;

  const close = (h: Helper) => {
    if (h.over) return;
    h.over = true;
    if (h.idle) clearTimeout(h.idle);
    if (current === h) current = null;
    try { h.worker.close(); } catch { /* already gone */ }
  };
  const take = (): Helper => {
    const h = (current ??= { worker: make(), asking: 0, over: false, idle: null });
    if (h.idle) { clearTimeout(h.idle); h.idle = null; }
    h.asking += 1;
    return h;
  };
  const leave = (h: Helper) => {
    h.asking -= 1;
    if (h.over || h.asking > 0) return;
    h.idle = setTimeout(() => close(h), idleMs);
    (h.idle as { unref?: () => void }).unref?.();
  };

  /** Which of these have an inbox: the answer of Client.canMessage, with the keys in lower case. Rejects when the network does not say. */
  return async function canMessage(identifiers: readonly LookupIdentifier[], env: string): Promise<Map<string, boolean>> {
    const out = new Map<string, boolean>();
    for (let at = 0; at < identifiers.length; at += AT_ONCE) {
      const some = identifiers.slice(at, at + AT_ONCE);
      const h = take();
      let timer: ReturnType<typeof setTimeout> | undefined;
      const late = new Promise<never>((_, no) => { timer = setTimeout(() => { close(h); no(new Error('inbox lookup timeout')); }, answerMs); });
      try {
        const ids = await Promise.race([Promise.all(some.map((i) => h.worker.getInboxIdForIdentifier(i, env))), late]);
        some.forEach((i, k) => out.set(i.identifier.toLowerCase(), ids[k] !== undefined));
      } finally {
        clearTimeout(timer);
        leave(h);
      }
    }
    return out;
  };
}
