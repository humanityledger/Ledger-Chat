import { NextRequest, NextResponse } from 'next/server';
import { requireOperator, NO_STORE } from '@/lib/moderation/operator';
import { COMMUNITY_ACTIONS, cleanReason, isCommunityId, type CommunityAction } from '@/lib/moderation/policy';
import { moderateCommunity } from '@/lib/moderation/store';
import { readJson } from '@/lib/security/readJson';

/**
 * POST /api/operator/communities/:id { action: hide|unhide|freeze|unfreeze|remove|restore, reason }
 * Operators only (16 Dec 2026). Nothing is deleted: a removed community keeps its data as evidence, and
 * its members see that Ledger Chat removed it and why. Every action is logged with its reason.
 */
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const gate = await requireOperator(req);
  if ('response' in gate) return gate.response;
  const { id } = await params;
  if (!isCommunityId(id)) return NextResponse.json({ error: 'Not found' }, { status: 404, headers: NO_STORE });
  const { body, refused } = await readJson<any>(req, { allowEmpty: true });
  if (refused) return refused;
  const action = body?.action as CommunityAction;
  if (!(COMMUNITY_ACTIONS as readonly string[]).includes(action)) {
    return NextResponse.json({ error: `action must be one of ${COMMUNITY_ACTIONS.join(', ')}` }, { status: 400, headers: NO_STORE });
  }
  const reason = cleanReason(body?.reason);
  if (reason.length < 3) return NextResponse.json({ error: 'Write the reason the members will see (at least 3 characters).' }, { status: 400, headers: NO_STORE });
  try {
    const r = await moderateCommunity(gate.operator, id, action, reason);
    if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.status, headers: NO_STORE });
    return NextResponse.json({ ok: true, community: r.community }, { headers: NO_STORE });
  } catch (e) {
    console.error('[operator] moderate community failed:', e);
    return NextResponse.json({ error: 'Not saved. Is migration 20261216120000 applied?' }, { status: 503, headers: NO_STORE });
  }
}
