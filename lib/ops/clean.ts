/**
 * lib/ops/clean.ts (server only): deletes what has ended (lib/ops/retention.ts), a thousand rows at a time, with a pause,
 * so the table stays free for everybody else. It can be cut at any point and started again: each batch is complete by
 * itself. It counts what was still left, because a cleaning that finds nothing and one that does nothing look the same.
 */
import { prisma } from '@/lib/prisma';
import { RULES, type Rule } from './retention';

const BATCH = 1_000; const PAUSE_MS = 50;
const NAME = /^[A-Z][A-Za-z]{1,40}$/;
export interface CleanResult { done: number; left: number; detail: Record<string, { done: number; left: number }> }

/** Rows past their end, counted up to a limit so a huge table does not make the question slow. */
async function countLeft(r: Rule, before: Date): Promise<number> {
  const rows = await prisma.$queryRawUnsafe<{ n: number }[]>(`SELECT count(*)::int AS n FROM (SELECT 1 FROM "${r.model}" WHERE "${r.column}" < $1 LIMIT 100000) t`, before);
  return Number(rows[0]?.n ?? 0);
}

/** The encrypted photo of a status in the file store goes before the row that names it; if it cannot, the row stays for the next time. */
async function deleteStatusFiles(before: Date): Promise<number> {
  const { deleteStatusMediaObject, isR2Enabled } = await import('@/lib/storage/chat-attachment-store');
  const rows = await prisma.story.findMany({ where: { expiresAt: { lt: before } }, select: { id: true, contentUrl: true }, orderBy: { expiresAt: 'asc' }, take: BATCH });
  const gone: string[] = [];
  for (const row of rows) {
    const media = /\/api\/chat\/stories\/media\/([0-9a-f]{32})(?:#|$)/.exec(row.contentUrl)?.[1];
    if (media && isR2Enabled() && !(await deleteStatusMediaObject(media).then(() => true, () => false))) continue;
    gone.push(row.id);
  }
  if (!gone.length) return 0;
  return (await prisma.story.deleteMany({ where: { id: { in: gone }, expiresAt: { lt: before } } })).count;
}

async function deleteBatch(r: Rule, before: Date): Promise<number> {
  if (r.model === 'Story') return deleteStatusFiles(before);
  return Number(await prisma.$executeRawUnsafe(`DELETE FROM "${r.model}" WHERE ctid = ANY(ARRAY(SELECT ctid FROM "${r.model}" WHERE "${r.column}" < $1 LIMIT ${BATCH}))`, before));
}

/** `apply` false: only counts. The person who runs Ledger Chat turns the deleting on (OPS_JOBS=on). */
export async function cleanExpired(o: { apply: boolean; now?: number; deadline?: number; rules?: readonly Rule[]; stop?: () => boolean }): Promise<CleanResult> {
  const now = o.now ?? Date.now(); const deadline = o.deadline ?? Date.now() + 60_000;
  const out: CleanResult = { done: 0, left: 0, detail: {} };
  for (const r of o.rules ?? RULES) {
    if (!NAME.test(r.model)) throw new Error('Not a model name');
    const before = new Date(now - r.after); let done = 0;
    while (o.apply && Date.now() < deadline && !o.stop?.()) {
      const n = await deleteBatch(r, before);
      done += n;
      if (n < BATCH) break;
      await new Promise((ok) => setTimeout(ok, PAUSE_MS));
    }
    const left = await countLeft(r, before);
    out.done += done; out.left += left; out.detail[r.model] = { done, left };
  }
  return out;
}
