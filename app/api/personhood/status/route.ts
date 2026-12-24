/**
 * GET /api/personhood/status: has the signed-in wallet passed ZKPassport?
 *   { required, verified, since }
 * Renews the signed pass cookie the middleware checks, or clears it (lib/personhood/pass.ts).
 * 503 when the database cannot be read: an outage is never "not verified".
 */
import { NextRequest, NextResponse } from 'next/server';
import { resolveVerifiedCaller } from '@/lib/security/resolveCaller';
import { personhoodRequired, type PersonhoodStatus } from '@/lib/personhood/config';
import { applyPersonhoodPass } from '@/lib/personhood/pass';
import { chipCheckOf, faceChecked, readBinding } from '@/lib/personhood/store';
import { chipMode } from '@/lib/document/config';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const NO_STORE = { 'Cache-Control': 'no-store' };

export async function GET(req: NextRequest) {
  const wallet = await resolveVerifiedCaller(req);
  if (!wallet) return NextResponse.json({ error: 'Authentication required.' }, { status: 401, headers: NO_STORE });
  let row: Awaited<ReturnType<typeof readBinding>>;
  try {
    row = await readBinding(wallet);
  } catch {
    // The database did not answer: nothing is known, so the pass the browser holds is neither renewed nor taken away.
    return NextResponse.json({ error: 'The verification status is not available right now. Try again in a minute.', code: 'STORE_UNAVAILABLE' }, { status: 503, headers: { ...NO_STORE, 'Retry-After': '15' } });
  }
  const chip = row && chipMode() !== 'off' ? await chipCheckOf(wallet) : null;
  const body: PersonhoodStatus = {
    required: personhoodRequired(), verified: !!row, since: row ? new Date(row.createdAt).toISOString() : null, wallet,
    method: row ? (faceChecked(row) ? 'zkpassport' : 'chip') : null,
    chipAt: chip ? new Date(chip.checkedAt).toISOString() : null,
    // The gold-tick name (given name + surname initial); missing on accounts verified before it was kept.
    name: row?.displayName ?? null, needsName: faceChecked(row) && !row?.displayName,
  };
  const res = NextResponse.json(body, { headers: NO_STORE });
  await applyPersonhoodPass(res, wallet, !!row, faceChecked(row));
  return res;
}
