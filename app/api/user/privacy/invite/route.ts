import { NextRequest, NextResponse } from 'next/server';
import { requireWallet } from '@/lib/security/requireWallet';
import { allows } from '@/lib/privacy/visibility';
import { audiencesFor, ownersWithContact } from '@/lib/privacy/visibility-server';

export const dynamic = 'force-dynamic';

const ADDRESS = /^0x[0-9a-f]{40}$/;

/**
 * GET /api/user/privacy/invite?address=0x…  ->  { allowed, audience }
 *
 * Whether the signed-in person may add `address` to a group: Settings → Privacy → Groups of that
 * person (Everybody, My contacts, Nobody; lib/privacy/visibility.ts). Only the answer for this
 * caller is returned, never the other person's contact list.
 */
export async function GET(req: NextRequest) {
  const auth = await requireWallet(req);
  if (auth.errorResponse) return auth.errorResponse;
  const target = (new URL(req.url).searchParams.get('address') || '').trim().toLowerCase();
  if (!ADDRESS.test(target)) return NextResponse.json({ error: 'A wallet address is required' }, { status: 400 });
  const me = auth.walletAddress.toLowerCase();
  try {
    const audience = (await audiencesFor([target])).get(target)!.groups;
    const isContact = audience === 'contacts' ? (await ownersWithContact([target], me)).has(target) : false;
    return NextResponse.json({ allowed: allows(audience, { isSelf: target === me, isContact }), audience }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch {
    return NextResponse.json({ error: 'Privacy settings are not available right now' }, { status: 503 });
  }
}
