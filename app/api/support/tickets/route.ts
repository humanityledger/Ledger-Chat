import { NextRequest, NextResponse } from 'next/server';
import { getVerifiedCaller } from '@/lib/security/verifiedCaller';
import { checkRateLimit } from '@/lib/security/rateLimiter';
import { retryAfter, retryIn } from '@/lib/security/retryAfter';
import { loadWordlist } from '@/lib/safety/secret-guard';
import { validateNewTicket, hasUnseenReply, TICKETS_PER_DAY } from '@/lib/support/policy';
import { createTicket, countTicketsSince, listTicketsFor, notifyOperator } from '@/lib/support/store';
import { readJson } from '@/lib/security/readJson';

/**
 * Support tickets of the signed-in person (16 Dec 2026, docs/plan/PROMPT_MODERACION_Y_SOPORTE.md).
 *   GET  → { tickets: [...] } their own tickets, newest activity first, with `unseen` when Ledger Chat answered.
 *   POST { category, subject, body, communityId?, reportedAddress?, diagnostics? } → 201 { ticket }
 *   `diagnostics` (design 282, a problem report only): the technical data the person chose to add. The server
 *   keeps only the known fields (lib/support/diagnostics.ts) and writes the note itself, so it never stores text
 *   the app wrote; the person sees that note in their ticket.
 * The caller comes from the session only. Tickets are read by the operator: not end-to-end encrypted,
 * and a recovery phrase or a private key is refused (lib/safety/secret-guard.ts).
 */
export const dynamic = 'force-dynamic';
const NO_STORE = { 'Cache-Control': 'no-store' };

export async function GET(req: NextRequest) {
  const caller = await getVerifiedCaller(req);
  if (!caller) return NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers: NO_STORE });
  try {
    const rows = await listTicketsFor(caller);
    return NextResponse.json({ tickets: rows.map((t: any) => ({ ...t, unseen: hasUnseenReply(t) })) }, { headers: NO_STORE });
  } catch (e) {
    console.error('[support] list failed:', e);
    return NextResponse.json({ error: 'Support is unavailable right now. Try again in a minute.', code: 'STORE_UNAVAILABLE' }, { status: 503, headers: NO_STORE });
  }
}

export async function POST(req: NextRequest) {
  const caller = await getVerifiedCaller(req);
  if (!caller) return NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers: NO_STORE });

  const rl = await checkRateLimit(caller, { max: TICKETS_PER_DAY, windowSec: 86_400, prefix: 'rl:support-ticket' });
  if (!rl.allowed) {
    return NextResponse.json({ error: 'You opened several tickets today. Add to an open one, or try again tomorrow.', code: 'RATE_LIMITED' }, { status: 429, headers: { ...NO_STORE, ...retryAfter(rl) } });
  }

  const { body, refused } = await readJson<any>(req, { allowEmpty: true, allowNul: true });
  if (refused) return refused;
  const checked = validateNewTicket(body, await loadWordlist());
  if (!checked.ok) return NextResponse.json({ error: checked.error, code: checked.code }, { status: 400, headers: NO_STORE });

  try {
    // The rate limiter fails open without Redis; the database count is the backstop.
    const today = await countTicketsSince(caller, new Date(Date.now() - 86_400_000));
    if (today >= TICKETS_PER_DAY) {
      return NextResponse.json({ error: 'You opened several tickets today. Add to an open one, or try again tomorrow.', code: 'RATE_LIMITED' }, { status: 429, headers: { ...NO_STORE, ...retryIn(3600) } });
    }
    const ticket = await createTicket(caller, checked.value);
    await notifyOperator('SUPPORT_TICKET', ticket);
    return NextResponse.json({ ticket }, { status: 201, headers: NO_STORE });
  } catch (e) {
    console.error('[support] create failed:', e);
    return NextResponse.json({ error: 'The ticket was not sent. Try again in a minute.', code: 'STORE_UNAVAILABLE' }, { status: 503, headers: NO_STORE });
  }
}
