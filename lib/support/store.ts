/**
 * Support tickets storage (16 Dec 2026, docs/plan/PROMPT_MODERACION_Y_SOPORTE.md).
 * A person only ever reaches their own tickets: every read and write filters by wallet.
 */
import { prisma } from '@/lib/prisma';
import { makeTicketRef, priorityFor, statusAfterReply, type NewTicket, type TicketStatus, type TicketCategory, type TicketPriority } from './policy';

const db = prisma as any;

const LIST_SELECT = {
  id: true, ref: true, category: true, subject: true, status: true, priority: true, communityId: true,
  reportedAddress: true, lastUserAt: true, lastOperatorAt: true, userSeenAt: true, createdAt: true, updatedAt: true, closedAt: true,
} as const;

export async function createTicket(wallet: string, t: NewTicket, opts: { priority?: TicketPriority; reportKey?: string | null; author?: 'user' | 'system' } = {}) {
  const w = wallet.toLowerCase();
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      return await db.supportTicket.create({
        data: {
          ref: makeTicketRef(),
          wallet: w,
          category: t.category,
          subject: t.subject,
          priority: opts.priority ?? priorityFor(t.category),
          communityId: t.communityId,
          reportedAddress: t.reportedAddress,
          reportKey: opts.reportKey ?? null,
          // 'system': a note the app wrote for the person (e.g. a child-safety report), not their own words.
          messages: { create: { author: opts.author ?? 'user', authorWallet: opts.author === 'system' ? 'system' : w, body: t.body } },
        },
        select: LIST_SELECT,
      });
    } catch (e: any) {
      if (e?.code !== 'P2002') throw e; // a reference collision: try another one
    }
  }
  throw new Error('Could not allocate a ticket reference');
}

export async function countTicketsSince(wallet: string, since: Date): Promise<number> {
  return db.supportTicket.count({ where: { wallet: wallet.toLowerCase(), createdAt: { gte: since } } });
}

export async function listTicketsFor(wallet: string) {
  return db.supportTicket.findMany({ where: { wallet: wallet.toLowerCase() }, orderBy: { updatedAt: 'desc' }, take: 100, select: LIST_SELECT });
}

/** The ticket with its messages, only if it belongs to this wallet (or to anyone, for the operator). */
export async function getTicket(id: string, wallet: string | null) {
  const where: any = { id };
  if (wallet) where.wallet = wallet.toLowerCase();
  return db.supportTicket.findFirst({
    where,
    select: { ...LIST_SELECT, wallet: true, reportKey: true, messages: { orderBy: { createdAt: 'asc' }, take: 500, select: { id: true, author: true, body: true, createdAt: true } } },
  });
}

export async function markSeen(id: string, wallet: string) {
  await db.supportTicket.updateMany({ where: { id, wallet: wallet.toLowerCase() }, data: { userSeenAt: new Date() } });
}

export async function addMessage(id: string, current: TicketStatus, author: 'user' | 'operator', authorWallet: string, body: string) {
  const now = new Date();
  const status = statusAfterReply(current, author);
  await db.$transaction([
    db.supportMessage.create({ data: { ticketId: id, author, authorWallet: authorWallet.toLowerCase(), body } }),
    db.supportTicket.update({
      where: { id },
      data: author === 'operator'
        ? { status, lastOperatorAt: now }
        : { status, lastUserAt: now, userSeenAt: now, closedAt: null },
    }),
  ]);
  return status;
}

export async function setStatus(id: string, status: TicketStatus, priority?: TicketPriority) {
  const data: any = { status, closedAt: status === 'CLOSED' || status === 'RESOLVED' ? new Date() : null };
  if (priority) data.priority = priority;
  return db.supportTicket.update({ where: { id }, data, select: LIST_SELECT });
}

export async function listTicketsForOperator(filter: { status?: TicketStatus | 'active'; category?: TicketCategory }) {
  const where: any = {};
  if (filter.status === 'active') where.status = { in: ['OPEN', 'IN_PROGRESS', 'WAITING_USER'] };
  else if (filter.status) where.status = filter.status;
  if (filter.category) where.category = filter.category;
  const rows = await db.supportTicket.findMany({ where, orderBy: { updatedAt: 'desc' }, take: 200, select: { ...LIST_SELECT, wallet: true } });
  const rank: Record<string, number> = { urgent: 0, high: 1, normal: 2 };
  return rows.sort((a: any, b: any) => (rank[a.priority] ?? 3) - (rank[b.priority] ?? 3));
}

/** Tells the person on duty that a ticket needs them: reference, category and priority, never the text. */
export async function notifyOperator(event: string, t: { ref: string; category: string; priority: string }): Promise<void> {
  const url = process.env.SUPPORT_WEBHOOK_URL || process.env.MODERATION_WEBHOOK_URL;
  if (!url) return;
  try {
    await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ event, ref: t.ref, category: t.category, priority: t.priority, timestamp: new Date().toISOString() }),
      signal: AbortSignal.timeout(5_000),
    });
  } catch (e) {
    console.warn('[support] webhook notify failed:', (e as Error)?.message);
  }
}
