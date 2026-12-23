import { NextRequest, NextResponse } from 'next/server';
import { requireOperator, NO_STORE } from '@/lib/moderation/operator';
import { readSwitches, setSwitch, surgeActive } from '@/lib/moderation/raidStore';
import { logAction } from '@/lib/moderation/store';
import { cleanReason } from '@/lib/moderation/policy';
import { readJson } from '@/lib/security/readJson';

/**
 * Switches against waves (16 Dec 2026, lib/moderation/raid.ts). Operators only.
 *   GET  → { reviewAll, surgeUntil, surgeActive }
 *   POST { reviewAll?: boolean, endSurge?: true, reason } → every new or changed public community waits
 *        for review while reviewAll is on; endSurge turns off the automatic breaker early. Logged.
 */
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const gate = await requireOperator(req);
  if ('response' in gate) return gate.response;
  const s = await readSwitches(true);
  return NextResponse.json({ ...s, surgeActive: surgeActive(s) }, { headers: NO_STORE });
}

export async function POST(req: NextRequest) {
  const gate = await requireOperator(req);
  if ('response' in gate) return gate.response;
  const { body, refused } = await readJson<any>(req, { allowEmpty: true });
  if (refused) return refused;
  const reason = cleanReason(body?.reason) || 'switch changed';
  try {
    if (typeof body?.reviewAll === 'boolean') {
      await setSwitch('review_all_public', body.reviewAll ? 'on' : 'off', gate.operator);
      await logAction(gate.operator, body.reviewAll ? 'review_all_on' : 'review_all_off', 'switch', 'review_all_public', reason);
    }
    if (body?.endSurge === true) {
      await setSwitch('surge_until', '', gate.operator);
      await logAction(gate.operator, 'surge_off', 'switch', 'surge_until', reason);
    }
    const s = await readSwitches(true);
    return NextResponse.json({ ok: true, ...s, surgeActive: surgeActive(s) }, { headers: NO_STORE });
  } catch (e) {
    console.error('[operator] switches failed:', e);
    return NextResponse.json({ error: 'Not saved. Is migration 20261216150000 applied?' }, { status: 503, headers: NO_STORE });
  }
}
