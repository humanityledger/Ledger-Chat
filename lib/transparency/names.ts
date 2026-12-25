/**
 * lib/transparency/names.ts (server only): the log of names over Postgres, for the two routes that say which
 * account has a username. Off until NAMES_LOG_KEY exists (32 bytes in hex, scripts/transparency/new-key.mjs).
 */
import { prisma } from '@/lib/prisma';
import type { NameProof } from './proof';
import { NameTransparency, type Opening, type Reader, type Row, type Store } from './service';

/** One writer at a time, in every instance. The next free number after the locks of beta and alpha. */
const LOCK = 72707380;

/** What this file uses of the database, and nothing more (as lib/beta/cusdc-beta-prisma.ts). */
interface Entry { seq: number; nameIndex: string; version: number; holder: string; mapRoot: string; at: Date; walletAddress: string | null; opening: string | null }
type Db = {
  nameLogEntry: {
    findMany<K extends keyof Entry>(a: { where: { seq: { gte: number } } | { nameIndex: string; version: { gte: number } }; orderBy: { seq: 'asc' } | { version: 'asc' }; select: Record<K, true> }): Promise<Pick<Entry, K>[]>;
    create(a: { data: Entry }): Promise<unknown>;
  };
  chatUsername: { findUnique(a: { where: { username: string }; select: { walletAddress: true } }): Promise<{ walletAddress: string } | null> };
  $executeRaw(q: TemplateStringsArray, ...v: unknown[]): Promise<unknown>;
  $transaction<T>(work: (tx: Db) => Promise<T>, o: { timeout: number }): Promise<T>;
};
const db = prisma as unknown as Db;
const reader = (d: Db): Reader => ({
  rows: async (from) => (await d.nameLogEntry.findMany({ where: { seq: { gte: from } }, orderBy: { seq: 'asc' }, select: { seq: true, nameIndex: true, version: true, holder: true, mapRoot: true, at: true } }))
    .map((r): Row => ({ ...r, at: r.at.getTime() })),
  openings: (nameIndex, from): Promise<Opening[]> => d.nameLogEntry.findMany({ where: { nameIndex, version: { gte: from } }, orderBy: { version: 'asc' }, select: { version: true, holder: true, walletAddress: true, opening: true } })
    .then((all) => all.map(({ walletAddress, ...o }) => ({ ...o, address: walletAddress }))),
  holderOf: async (username) => (await d.chatUsername.findUnique({ where: { username }, select: { walletAddress: true } }))?.walletAddress ?? null,
});
const store: Store = {
  ...reader(db),
  locked: (work) => db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${LOCK})`;
    return work({ ...reader(tx), add: async ({ at, ...row }, open) => { await tx.nameLogEntry.create({ data: { ...row, at: new Date(at), walletAddress: open.address, opening: open.opening } }); } });
  }, { timeout: 15_000 }),
};

let service: NameTransparency | null = null;
/** The log, or null while it is off. A key that is not a key is an error, not an off switch. */
function names(): NameTransparency | null {
  const key = process.env.NAMES_LOG_KEY?.trim();
  if (!key) return null;
  if (!/^[0-9a-f]{64}$/.test(key)) throw new Error('NAMES_LOG_KEY must be 32 bytes in lowercase hex.');
  return (service ??= new NameTransparency(store, key));
}

const whole = (v: unknown): number | undefined => { const n = Number(v); return v !== null && v !== '' && Number.isSafeInteger(n) && n > 0 ? n : undefined; };

/**
 * The proof that goes with an answer, and the account it is about: the caller answers with that one.
 * null while the log is off. `asked`: how much of the log this device saw, and which version of the name.
 */
export async function nameProof(username: string, viewer: string, asked: { from?: unknown; since?: unknown }): Promise<{ address: string | null; proof: NameProof } | null> {
  const log = names();
  if (!log) return null;
  const proof = await log.prove(username, viewer.toLowerCase(), { from: whole(asked.from), since: whole(asked.since) });
  return { address: proof.current?.address ?? null, proof };
}

/** For two people who compare what they saw (gossip.ts). undefined while the log is off, null for sizes it never had. */
export async function namesConsistency(from: unknown, to: unknown): Promise<string[] | null | undefined> {
  const log = names();
  if (!log) return undefined;
  const [a, b] = [whole(from), whole(to)];
  return a && b ? log.consistency(a, b) : null;
}
