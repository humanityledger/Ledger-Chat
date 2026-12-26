/**
 * GET /api/personhood/credential/path (signed in, with a credential)
 *   200 { leafIndex, siblings: ["0x…" × 32], root, salt, expiry, jurisdiction, published }
 *   404 { error: 'NO_CREDENTIAL' }
 *   409 { error: 'NOT_IN_TREE_YET' }   the leaf is in no tree the operator has built yet
 *
 * Phase A of the Aztec human credential (docs/AZTEC_HUMAN_CREDENTIAL.md): the member's Merkle path in the
 * IdentityCredential tree, with the root it leads to. The member checks the path against its own leaf on
 * the device (lib/aztec/credential-client.ts) and, once the operator has published that root with
 * update_root, passes it to verify_and_claim. Only the caller's own path is served, from a stored
 * snapshot (security review L-4, R-1): no request rebuilds the tree, and `published` says whether the
 * root is already on Aztec.
 */
import { NextRequest, NextResponse } from 'next/server';
import { resolveVerifiedCaller } from '@/lib/security/resolveCaller';
import { checkRateLimit } from '@/lib/security/rateLimiter';
import { retryAfter } from '@/lib/security/retryAfter';
import { credentialPath } from '@/lib/personhood/credential';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const NO_STORE = { 'Cache-Control': 'no-store' };

export async function GET(req: NextRequest) {
  const me = await resolveVerifiedCaller(req);
  if (!me) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  const rl = await checkRateLimit(me, { max: 20, windowSec: 600, prefix: 'rl:ph-cred-path' });
  if (!rl.allowed) return NextResponse.json({ error: 'Too many requests.' }, { status: 429, headers: retryAfter(rl) });
  const r = await credentialPath(me).catch(() => null);
  if (!r) return NextResponse.json({ error: 'UNAVAILABLE' }, { status: 503, headers: NO_STORE });
  if (!r.ok) return NextResponse.json({ error: r.code }, { status: r.code === 'NO_CREDENTIAL' ? 404 : 409, headers: NO_STORE });
  return NextResponse.json(r.path, { headers: NO_STORE });
}
