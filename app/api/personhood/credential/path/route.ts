/**
 * GET /api/personhood/credential/path (signed in, with a credential)
 *   200 { leafIndex, siblings: ["0x…" × 32], root, salt, expiry, jurisdiction }
 *   404 { error: 'NO_CREDENTIAL' }
 *
 * Phase A of the Aztec human credential (docs/AZTEC_HUMAN_CREDENTIAL.md): the member's Merkle path in the
 * IdentityCredential tree, with the root it leads to. The member checks the path against its own leaf on
 * the device (lib/aztec/credential-client.ts) and, once the operator has published that root with
 * update_root, passes it to verify_and_claim. Only the caller's own path is served.
 */
import { NextRequest, NextResponse } from 'next/server';
import { resolveVerifiedCaller } from '@/lib/security/resolveCaller';
import { checkRateLimit } from '@/lib/security/rateLimiter';
import { credentialPath } from '@/lib/personhood/credential';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const NO_STORE = { 'Cache-Control': 'no-store' };

export async function GET(req: NextRequest) {
  const me = await resolveVerifiedCaller(req);
  if (!me) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  const rl = await checkRateLimit(me, { max: 20, windowSec: 600, prefix: 'rl:ph-cred-path' });
  if (!rl.allowed) return NextResponse.json({ error: 'Too many requests.' }, { status: 429 });
  const path = await credentialPath(me);
  if (!path) return NextResponse.json({ error: 'NO_CREDENTIAL' }, { status: 404, headers: NO_STORE });
  return NextResponse.json(path, { headers: NO_STORE });
}
