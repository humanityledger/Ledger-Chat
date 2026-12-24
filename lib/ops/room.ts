/**
 * lib/ops/room.ts (server only): how much is left before Postgres or Redis are full.
 *
 * A full disk makes no noise: with the database filled in local (24 Dec 2026) reads and small writes went on and /api/health said
 * 200, until Postgres needed room for its own journal and stopped. So the watch looks before that. The size of the disk cannot be
 * asked from here: OPS_DB_ALERT_GB is the figure the operator wants to hear about, and without it only the other two are watched.
 */
import type { Problem } from './watch';

export interface Room { dbBytes: number; connections: number; maxConnections: number; redisBytes: number | null; redisMax: number | null }
const FULL = 0.8;
const gb = (bytes: number) => (bytes / 1024 ** 3).toFixed(1).replace('.', ',');
const percent = (part: number, all: number) => `${Math.round((part / all) * 100)} %`;

export function roomProblems(r: Room, alertGb = Number(process.env.OPS_DB_ALERT_GB)): Problem[] {
  const out: Problem[] = [];
  if (alertGb > 0 && r.dbBytes >= alertGb * 1024 ** 3) out.push({ key: 'database_size', detail: `${gb(r.dbBytes)} GB; el aviso está en ${alertGb}` });
  if (r.maxConnections > 0 && r.connections >= r.maxConnections * FULL) out.push({ key: 'database_connections', detail: `${r.connections} de ${r.maxConnections}` });
  if (r.redisBytes !== null && r.redisMax && r.redisBytes >= r.redisMax * FULL) out.push({ key: 'cache_memory', detail: percent(r.redisBytes, r.redisMax) });
  return out;
}

/** `used_memory` and `maxmemory` of INFO; a Redis without a limit, or one that does not say, has nothing to compare. */
export function redisMemory(info: string): Pick<Room, 'redisBytes' | 'redisMax'> {
  const n = (name: string) => { const m = new RegExp(`^${name}:(\\d+)`, 'm').exec(info); return m ? Number(m[1]) : null; };
  return { redisBytes: n('used_memory'), redisMax: n('maxmemory') || null };
}

/** null when the database does not answer: the watch says that by itself. */
export async function readRoom(): Promise<Room | null> {
  const [{ prisma }, { redisClient }] = await Promise.all([import('@/lib/prisma'), import('@/lib/redis/client')]);
  const rows = await prisma.$queryRaw<{ bytes: bigint; used: number; max: number }[]>`
    SELECT pg_database_size(current_database()) AS bytes, (SELECT count(*)::int FROM pg_stat_activity WHERE backend_type = 'client backend') AS used,
           current_setting('max_connections')::int AS max`.catch(() => null);
  if (!rows?.[0]) return null;
  const info = await Promise.resolve((redisClient as unknown as { info?: (section: string) => Promise<string> }).info?.('memory') ?? '').catch(() => '');
  return { dbBytes: Number(rows[0].bytes), connections: rows[0].used, maxConnections: rows[0].max, ...redisMemory(String(info)) };
}
