/**
 * GET /api/personhood/status: has the signed-in wallet passed ZKPassport?
 *   { required, verified, since }
 * Renews the signed pass cookie the middleware checks, or clears it (lib/personhood/pass.ts).
 */
import { NextRequest, NextResponse } from 'next/server';
import { resolveVerifiedCaller } from '@/lib/security/resolveCaller';
import { personhoodRequired, type PersonhoodStatus } from '@/lib/personhood/config';
import { applyPersonhoodPass } from '@/lib/personhood/pass';
import { bindingForWallet } from '@/lib/personhood/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const NO_STORE = { 'Cache-Control': 'no-store' };

export async function GET(req: NextRequest) {
  const wallet = await resolveVerifiedCaller(req);
  if (!wallet) return NextResponse.json({ error: 'Authentication required.' }, { status: 401, headers: NO_STORE });
  const row = await bindingForWallet(wallet);
  const body: PersonhoodStatus = {
    required: personhoodRequired(), verified: !!row, since: row ? new Date(row.createdAt).toISOString() : null, wallet,
    // The gold-tick name (given name + surname initial); missing on accounts verified before it was kept.
    name: row?.displayName ?? null, needsName: !!row && !row.displayName,
  };
  const res = NextResponse.json(body, { headers: NO_STORE });
  await applyPersonhoodPass(res, wallet, !!row);
  return res;
}
