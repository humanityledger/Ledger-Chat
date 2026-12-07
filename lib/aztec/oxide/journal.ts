/**
 * lib/aztec/oxide/journal.ts — a written record of each Oxide payment, so a reload never sends twice
 * (prompt F2.2).
 *
 * States, in order: simulated → signed → proved → sending → sent → mined, or failed. The transaction
 * hash is written *before* the transaction is submitted ("sending"). From then on the entry is only
 * ever looked up by that hash; it is never simulated, signed or submitted again. A retry of the same
 * notes could not be mined twice (same nullifiers), but a fresh simulation could pick other notes,
 * which is exactly what this prevents.
 *
 * A node that does not know the hash proves nothing for a while: it may not have heard of it yet, or
 * another node may hold it. So a committed payment is called failed only once Aztec can no longer mine
 * it (TX_LIFETIME_MS after it was sent); until then it is pending, and the wallet must not offer to pay
 * again.
 *
 * The journal stays on the device (the wallet's own storage), like the rest of the wallet's history.
 * One that cannot be read stops new payments instead of reading as empty: an empty journal would say
 * that nothing was ever sent.
 */
export type JournalState = 'simulated' | 'signed' | 'proved' | 'sending' | 'sent' | 'mined' | 'failed';

/** `MAX_TX_LIFETIME` of Aztec 6.0.0 (86,400 s after the anchor block), plus an hour for clocks. */
export const TX_LIFETIME_MS = (86_400 + 3_600) * 1000;

export interface JournalEntry {
  id: string;
  state: JournalState;
  /** Amount parts, base units as decimal strings (lib/aztec/oxide/split.ts). */
  parts: string[];
  /** Who it pays and in which asset, for the list the person sees. On this device only. */
  to?: string;
  symbol?: string;
  /** A withdrawal: `to` is an Ethereum address (withdraw.ts). */
  exit?: true;
  txHash?: string;
  /** When "sending" was written: the expiry counts from here, whatever is updated later. */
  committedAt?: number;
  /** Aztec has proved its block on Ethereum. Until then a block can still be undone, so a mined payment is looked up again. */
  final?: true;
  error?: string;
  updatedAt: number;
}

/** A payment that reached the network, or may have: it always has its hash. */
export type CommittedEntry = JournalEntry & { state: 'sending' | 'sent' | 'mined'; txHash: string };

export class JournalError extends Error {
  constructor(message = 'The record of Oxide payments on this device cannot be read.') {
    super(message);
    this.name = 'JournalError';
  }
}

export interface JournalStore {
  get(id: string): Promise<JournalEntry | null>;
  put(entry: JournalEntry): Promise<void>;
  /** Every payment, newest first. */
  list(): Promise<JournalEntry[]>;
}

const newestFirst = (xs: JournalEntry[]) => [...xs].sort((a, b) => b.updatedAt - a.updatedAt);

export function memoryJournal(): JournalStore & { entries: Map<string, JournalEntry> } {
  const entries = new Map<string, JournalEntry>();
  return {
    entries,
    get: async (id) => (entries.has(id) ? { ...entries.get(id)! } : null),
    put: async (e) => void entries.set(e.id, { ...e }),
    list: async () => newestFirst([...entries.values()]),
  };
}

const STATES: JournalState[] = ['simulated', 'signed', 'proved', 'sending', 'sent', 'mined', 'failed'];
const COMMITTED: JournalState[] = ['sending', 'sent', 'mined'];
const isHash = (v: unknown): v is string => typeof v === 'string' && /^0x[0-9a-fA-F]{64}$/.test(v);

function wellFormed(e: unknown, id: string): e is JournalEntry {
  if (!e || typeof e !== 'object') return false;
  const x = e as JournalEntry;
  if (x.id !== id || !STATES.includes(x.state) || !Array.isArray(x.parts) || !Number.isFinite(x.updatedAt)) return false;
  return !COMMITTED.includes(x.state) || isHash(x.txHash);
}

/** localStorage-backed journal, one key per wallet account. Throws JournalError when it is corrupt. */
export function storageJournal(storage: Pick<Storage, 'getItem' | 'setItem'>, account: string): JournalStore {
  const key = `${JOURNAL_PREFIX}${account.toLowerCase()}`;
  const read = (): Map<string, unknown> => {
    let v: unknown;
    try {
      const raw = storage.getItem(key);
      if (raw === null) return new Map();
      v = JSON.parse(raw);
    } catch {
      throw new JournalError();
    }
    if (!v || typeof v !== 'object' || Array.isArray(v)) throw new JournalError();
    return new Map(Object.entries(v));
  };
  return {
    get: async (id) => {
      const all = read();
      if (!all.has(id)) return null;
      const e = all.get(id);
      if (!wellFormed(e, id)) throw new JournalError();
      return e;
    },
    put: async (e) => {
      const all = read();
      all.set(e.id, e);
      storage.setItem(key, JSON.stringify(Object.fromEntries(all)));
    },
    list: async () => newestFirst([...read().entries()].map(([id, e]) => {
      if (!wellFormed(e, id)) throw new JournalError();
      return e;
    })),
  };
}

export const JOURNAL_PREFIX = 'hl.oxide.journal.';

/**
 * What sign-out leaves of a journal: only payments still on their way, and of those only the public hash and the times.
 * Without it, signing in again would forget them and allow the same payment twice. Who was paid, how much, and everything
 * already settled is deleted. Null: delete the whole record.
 */
export function pendingAfterSignOut(raw: string | null, now = Date.now()): string | null {
  let all: [string, unknown][];
  try {
    all = Object.entries(JSON.parse(raw ?? '{}') ?? {});
  } catch {
    return null;
  }
  const kept = all.flatMap(([id, e]) =>
    wellFormed(e, id) && isCommitted(e) && e.state !== 'mined' && now - (e.committedAt ?? e.updatedAt) <= TX_LIFETIME_MS
      ? [[id, { id, state: e.state, parts: [], txHash: e.txHash, committedAt: e.committedAt ?? e.updatedAt, updatedAt: e.updatedAt }] as const]
      : [],
  );
  return kept.length ? JSON.stringify(Object.fromEntries(kept)) : null;
}

/** An entry that must not run again: only its hash may be looked up. */
export function isCommitted(e: JournalEntry | null): e is CommittedEntry {
  return !!e && COMMITTED.includes(e.state) && isHash(e.txHash);
}
