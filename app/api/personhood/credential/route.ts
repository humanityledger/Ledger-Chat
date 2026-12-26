/**
 * /api/personhood/credential (signed in, verified with ZKPassport)
 *   GET  → { terms } | { terms: null }
 *   POST { commitment: "0x…" } → { terms }
 * Phase A of the Aztec human credential: see lib/personhood/credential.ts and
 * docs/AZTEC_HUMAN_CREDENTIAL.md. The commitment is H([member, secret]); the secret stays on the device.
 */
import { NextRequest, NextResponse } from 'next/server';
import { resolveVerifiedCaller } from '@/lib/security/resolveCaller';
import { checkRateLimit } from '@/lib/security/rateLimiter';
import { retryAfter } from '@/lib/security/retryAfter';
import { credentialFor, issueCredential } from '@/lib/personhood/credential';
import { readJson } from '@/lib/security/readJson';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const NO_STORE = { 'Cache-Control': 'no-store' };
const STATUS = { NOT_VERIFIED: 403, NOT_SCREENED: 403, BAD_COMMITMENT: 400, COMMITMENT_TAKEN: 409, COMMITMENT_LOCKED: 409, REVOKED: 403, UNAVAILABLE: 503 } as const;

export async function GET(req: NextRequest) {
  const me = await resolveVerifiedCaller(req);
  if (!me) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  return NextResponse.json({ terms: await credentialFor(me) }, { headers: NO_STORE });
}

export async function POST(req: NextRequest) {
  const me = await resolveVerifiedCaller(req);
  if (!me) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  const rl = await checkRateLimit(me, { max: 10, windowSec: 600, prefix: 'rl:ph-cred' });
  if (!rl.allowed) return NextResponse.json({ error: 'Too many requests.' }, { status: 429, headers: retryAfter(rl) });
  const { body, refused } = await readJson<any>(req, { allowEmpty: true });
  if (refused) return refused;
  const r = await issueCredential(me, (body as { commitment?: unknown })?.commitment);
  if (!r.ok) return NextResponse.json({ error: r.code }, { status: STATUS[r.code], headers: NO_STORE });
  return NextResponse.json({ terms: r.terms }, { headers: NO_STORE });
}
