import { NextRequest, NextResponse } from 'next/server';
import { requireOperator, NO_STORE } from '@/lib/moderation/operator';
import { cleanReason } from '@/lib/moderation/policy';
import { liftSuspension } from '@/lib/moderation/store';
import { readJson } from '@/lib/security/readJson';

/** DELETE /api/operator/suspensions/:id { reason } → lifts a suspension (kept in the log). Operators only. */
export const dynamic = 'force-dynamic';

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const gate = await requireOperator(req);
  if ('response' in gate) return gate.response;
  const { id } = await params;
  const { body, refused } = await readJson(req, { allowEmpty: true });
  if (refused) return refused;
  const reason = cleanReason(body.reason);
  if (reason.length < 3) return NextResponse.json({ error: 'Write why (at least 3 characters).' }, { status: 400, headers: NO_STORE });
  try {
    const row = await liftSuspension(gate.operator, id, reason);
    if (!row) return NextResponse.json({ error: 'Not found or already lifted' }, { status: 404, headers: NO_STORE });
    return NextResponse.json({ ok: true }, { headers: NO_STORE });
  } catch (e) {
    console.error('[operator] lift failed:', e);
    return NextResponse.json({ error: 'Not saved. Try again.' }, { status: 503, headers: NO_STORE });
  }
}
