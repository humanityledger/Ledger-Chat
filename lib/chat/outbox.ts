/**
 * lib/chat/outbox.ts — sending what was written while offline (D20, D21, L25 of the 18 Dec 2026 prompt).
 *
 * The chat keeps a copy of each message typed offline (`ledger_outbox_<account>`) and sends it when the
 * network returns. The flush used to delete the whole list first and then send: a send that failed
 * was lost while the notice said "All waiting messages were sent". It also sent call signals hours
 * late (an offer rang the other person for a call long over), sent to contacts blocked since, and sent
 * a legacy entry without a recipient to whatever chat was open.
 *
 * Now each entry leaves the list only once it was sent; a failed one stays for the next try; call
 * signals and entries without a recipient are dropped unsent; entries for a blocked contact wait.
 * Pure apart from the callbacks, so it is unit-tested.
 */

export type OutboxItem = string | { peer?: string; content?: string };

export interface OutboxStore {
  read(): OutboxItem[];
  write(items: OutboxItem[]): void;
}

export interface FlushResult {
  sent: number;
  failed: number;
  /** Dropped unsent: call signals, entries without a recipient, unreadable entries. */
  dropped: number;
  /** Kept unsent: the recipient is blocked now. */
  held: number;
}

const ADDRESS = /^0x[0-9a-fA-F]{40}$/;

function sameItem(a: OutboxItem, b: OutboxItem): boolean {
  if (typeof a === 'string' || typeof b === 'string') return a === b;
  return a.peer === b.peer && a.content === b.content;
}

/** Removes the first entry equal to `item` from the list as it is now (entries added meanwhile stay). */
function removeOne(store: OutboxStore, item: OutboxItem): void {
  const now = store.read();
  const i = now.findIndex((x) => sameItem(x, item));
  if (i === -1) return;
  now.splice(i, 1);
  store.write(now);
}

export function readOutbox(raw: string | null): OutboxItem[] {
  if (!raw) return [];
  try {
    const v = JSON.parse(raw);
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string' || (x && typeof x === 'object')) : [];
  } catch {
    return [];
  }
}

export async function flushOutbox(
  store: OutboxStore,
  deps: {
    send: (peer: string, content: string) => Promise<unknown>;
    isBlocked: (peerLower: string) => boolean;
    /** Never sent late: call signals (lib/calls/signals.ts isCallSignalText). */
    isStale: (content: string) => boolean;
    pause?: () => Promise<void>;
  },
): Promise<FlushResult> {
  const out: FlushResult = { sent: 0, failed: 0, dropped: 0, held: 0 };
  for (const item of store.read()) {
    const peer = typeof item === 'string' ? '' : String(item.peer || '');
    const content = typeof item === 'string' ? item : String(item.content || '');
    if (!content || !ADDRESS.test(peer) || deps.isStale(content)) {
      removeOne(store, item);
      out.dropped++;
      continue;
    }
    if (deps.isBlocked(peer.toLowerCase())) {
      out.held++;
      continue;
    }
    try {
      await deps.send(peer, content);
      removeOne(store, item);
      out.sent++;
    } catch {
      out.failed++;
    }
    if (deps.pause) await deps.pause();
  }
  return out;
}
