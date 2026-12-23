import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireOperator, NO_STORE } from '@/lib/moderation/operator';
import { cleanReason, isAddress, suspensionIsLive, suspensionUntil } from '@/lib/moderation/policy';
import { suspendWallet, findSuspensionForWallet } from '@/lib/moderation/store';
import { cascadeOwnedCommunities } from '@/lib/moderation/raidStore';
import { readJson } from '@/lib/security/readJson';

/**
 * Suspensions (16 Dec 2026). Operators only.
 *   GET  → { suspensions } newest first, live ones flagged.
 *   POST { wallet, reason, days? } → suspends the person behind the wallet: the wallet and, if verified,
 *        every document key and the person key, so another wallet of the same person is suspended too.
 *        The person sees the reason and can appeal in Support.
 *        communities: "freeze" (default) | "remove" | "keep" — what happens to the communities they own
 *        (a raid's communities go with their owner, 16 Dec 2026).
 */
export const dynamic = 'force-dynamic';
const db = prisma as any;

export async function GET(req: NextRequest) {
  const gate = await requireOperator(req);
  if ('response' in gate) return gate.response;
  try {
    const rows = await db.personSuspension.findMany({ orderBy: { createdAt: 'desc' }, take: 200, select: { id: true, wallet: true, reason: true, until: true, createdBy: true, createdAt: true, liftedAt: true, liftedBy: true, personKey: true, docKeys: true } });
    return NextResponse.json({
      // The keys stay on the server: the panel only needs to know whether the person was verified.
      suspensions: rows.map(({ personKey, docKeys, ...s }: any) => ({ ...s, verifiedPerson: !!personKey || (docKeys?.length ?? 0) > 0, live: suspensionIsLive(s) })),
    }, { headers: NO_STORE });
  } catch (e) {
    console.error('[operator] suspensions failed:', e);
    return NextResponse.json({ error: 'Suspensions are unavailable. Is migration 20261216120000 applied?' }, { status: 503, headers: NO_STORE });
  }
}

export async function POST(req: NextRequest) {
  const gate = await requireOperator(req);
  if ('response' in gate) return gate.response;
  const { body, refused } = await readJson<any>(req, { allowEmpty: true });
  if (refused) return refused;
  if (!isAddress(body?.wallet)) return NextResponse.json({ error: 'A valid wallet address is required.' }, { status: 400, headers: NO_STORE });
  const wallet = String(body.wallet).toLowerCase();
  if (gate.operator === wallet) return NextResponse.json({ error: 'You cannot suspend yourself.' }, { status: 400, headers: NO_STORE });
  const reason = cleanReason(body?.reason);
  if (reason.length < 3) return NextResponse.json({ error: 'Write the reason the person will see (at least 3 characters).' }, { status: 400, headers: NO_STORE });
  try {
    const existing = await findSuspensionForWallet(wallet);
    if (existing) return NextResponse.json({ error: 'This person is already suspended.', suspensionId: existing.id }, { status: 409, headers: NO_STORE });
    const row = await suspendWallet(gate.operator, wallet, reason, suspensionUntil(body?.days));
    const mode = body?.communities === 'remove' ? 'remove' : body?.communities === 'keep' ? 'keep' : 'freeze';
    const communities = await cascadeOwnedCommunities(gate.operator, wallet, mode, reason);
    return NextResponse.json({ ok: true, communities, suspension: { id: row.id, wallet: row.wallet, until: row.until, verifiedPerson: (row.docKeys?.length ?? 0) > 0 } }, { status: 201, headers: NO_STORE });
  } catch (e) {
    console.error('[operator] suspend failed:', e);
    return NextResponse.json({ error: 'Not saved. Is migration 20261216120000 applied?' }, { status: 503, headers: NO_STORE });
  }
}
