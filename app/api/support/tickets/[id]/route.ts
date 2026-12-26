import { NextRequest, NextResponse } from 'next/server';
import { getVerifiedCaller } from '@/lib/security/verifiedCaller';
import { checkRateLimit } from '@/lib/security/rateLimiter';
import { retryAfter } from '@/lib/security/retryAfter';
import { loadWordlist } from '@/lib/safety/secret-guard';
import { validateReply, userCanSetStatus, isClosedForUser, MESSAGES_PER_HOUR, type TicketStatus } from '@/lib/support/policy';
import { getTicket, markSeen, addMessage, setStatus, notifyOperator } from '@/lib/support/store';
import { readJson } from '@/lib/security/readJson';

/**
 * One ticket of the signed-in person (16 Dec 2026).
 *   GET   → { ticket } with its messages; marks Ledger Chat's answers as seen.
 *   POST  { body } → add a message (reopens a resolved ticket).
 *   PATCH { status: "CLOSED" | "OPEN" } → close it, or reopen a resolved one.
 * Another person's ticket answers 404, as if it did not exist.
 */
export const dynamic = 'force-dynamic';
const NO_STORE = { 'Cache-Control': 'no-store' };
const ID_RE = /^[0-9a-f-]{36}$/i;

type Ctx = { params: Promise<{ id: string }> };

async function own(req: NextRequest, ctx: Ctx) {
  const caller = await getVerifiedCaller(req);
  if (!caller) return { response: NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers: NO_STORE }) };
  const { id } = await ctx.params;
  if (!ID_RE.test(id)) return { response: NextResponse.json({ error: 'Not found' }, { status: 404, headers: NO_STORE }) };
  try {
    const ticket = await getTicket(id, caller);
    if (!ticket) return { response: NextResponse.json({ error: 'Not found' }, { status: 404, headers: NO_STORE }) };
    return { caller, ticket };
  } catch (e) {
    console.error('[support] read failed:', e);
    return { response: NextResponse.json({ error: 'Support is unavailable right now. Try again in a minute.', code: 'STORE_UNAVAILABLE' }, { status: 503, headers: NO_STORE }) };
  }
}

export async function GET(req: NextRequest, ctx: Ctx) {
  const r = await own(req, ctx);
  if ('response' in r) return r.response;
  await markSeen(r.ticket.id, r.caller).catch(() => {});
  const { wallet: _w, reportKey: _k, ...ticket } = r.ticket;
  return NextResponse.json({ ticket }, { headers: NO_STORE });
}

export async function POST(req: NextRequest, ctx: Ctx) {
  const r = await own(req, ctx);
  if ('response' in r) return r.response;
  const rl = await checkRateLimit(r.caller, { max: MESSAGES_PER_HOUR, windowSec: 3600, prefix: 'rl:support-msg' });
  if (!rl.allowed) return NextResponse.json({ error: 'Too many messages. Try again in a while.', code: 'RATE_LIMITED' }, { status: 429, headers: { ...NO_STORE, ...retryAfter(rl) } });
  if (isClosedForUser(r.ticket.status as TicketStatus)) {
    return NextResponse.json({ error: 'This ticket is closed. Open a new one.', code: 'CLOSED' }, { status: 409, headers: NO_STORE });
  }
  const read = await readJson(req, { allowEmpty: true, allowNul: true });
  if (read.refused) return read.refused;
  const checked = validateReply(read.body, await loadWordlist());
  if (!checked.ok) return NextResponse.json({ error: checked.error, code: checked.code }, { status: 400, headers: NO_STORE });
  try {
    const status = await addMessage(r.ticket.id, r.ticket.status as TicketStatus, 'user', r.caller, checked.body);
    await notifyOperator('SUPPORT_REPLY', r.ticket);
    return NextResponse.json({ ok: true, status }, { headers: NO_STORE });
  } catch (e) {
    console.error('[support] reply failed:', e);
    return NextResponse.json({ error: 'The message was not sent. Try again in a minute.', code: 'STORE_UNAVAILABLE' }, { status: 503, headers: NO_STORE });
  }
}

export async function PATCH(req: NextRequest, ctx: Ctx) {
  const r = await own(req, ctx);
  if ('response' in r) return r.response;
  const { body, refused } = await readJson<any>(req, { allowEmpty: true, allowNul: true });
  if (refused) return refused;
  if (!userCanSetStatus(r.ticket.status as TicketStatus, body?.status)) {
    return NextResponse.json({ error: 'That change is not possible on this ticket.', code: 'STATUS' }, { status: 409, headers: NO_STORE });
  }
  const ticket = await setStatus(r.ticket.id, body.status);
  return NextResponse.json({ ticket }, { headers: NO_STORE });
}
