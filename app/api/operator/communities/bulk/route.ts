import { NextRequest, NextResponse } from 'next/server';
import { requireOperator, NO_STORE } from '@/lib/moderation/operator';
import { COMMUNITY_ACTIONS, cleanReason, isCommunityId, type CommunityAction } from '@/lib/moderation/policy';
import { moderateCommunity } from '@/lib/moderation/store';
import { readJson } from '@/lib/security/readJson';

/**
 * POST /api/operator/communities/bulk { ids: string[] (≤ 200), action, reason } (16 Dec 2026): one action on
 * many communities, for a wave (approve the review queue, remove a raid). Each community goes through
 * the same rules and log as one by one; those the action does not apply to are reported, not changed.
 */
export const dynamic = 'force-dynamic';
const MAX = 200;

export async function POST(req: NextRequest) {
  const gate = await requireOperator(req);
  if ('response' in gate) return gate.response;
  const { body, refused } = await readJson<any>(req, { allowEmpty: true });
  if (refused) return refused;
  const ids: string[] = Array.isArray(body?.ids) ? [...new Set<string>(body.ids.filter(isCommunityId))] : [];
  if (!ids.length || ids.length > MAX) return NextResponse.json({ error: `Send between 1 and ${MAX} community ids.` }, { status: 400, headers: NO_STORE });
  const action = body?.action as CommunityAction;
  if (!(COMMUNITY_ACTIONS as readonly string[]).includes(action)) {
    return NextResponse.json({ error: `action must be one of ${COMMUNITY_ACTIONS.join(', ')}` }, { status: 400, headers: NO_STORE });
  }
  const reason = cleanReason(body?.reason);
  if (reason.length < 3) return NextResponse.json({ error: 'Write the reason the members will see (at least 3 characters).' }, { status: 400, headers: NO_STORE });
  let done = 0;
  const skipped: { id: string; error: string }[] = [];
  for (const id of ids) {
    try {
      const r = await moderateCommunity(gate.operator, id, action, reason);
      if (r.ok) done++;
      else skipped.push({ id, error: r.error });
    } catch (e) {
      skipped.push({ id, error: (e as Error)?.message || 'error' });
    }
  }
  return NextResponse.json({ ok: true, done, skipped }, { headers: NO_STORE });
}
