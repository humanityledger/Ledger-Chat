/**
 * GET /api/xmtp/jwks/staging: the key set of the STAGING XMTP backend (xmtp-backend-staging,
 * [auth] jwks_url). The app's own public key plus, when XMTP_BACKEND_CI_PUBLIC_JWK is set, the
 * public key GitHub CI signs its test credentials with (M3, docs/xmtp/SELF_HOSTED_MIGRATION.md).
 * Public halves only. The production backend must use /api/xmtp/jwks, which never lists the CI key.
 */
import { NextResponse } from 'next/server';
import { backendTokenKeys, ciPublicJwk, publicJwks } from '@/lib/xmtp/backend-token';

export const dynamic = 'force-dynamic';

export async function GET() {
  const app = backendTokenKeys();
  const ci = ciPublicJwk();
  const keys = [...(app ? publicJwks(app).keys : []), ...(ci && ci.kid !== app?.privateJwk.kid ? [ci] : [])];
  if (keys.length === 0) return NextResponse.json({ keys: [] }, { status: 404 });
  // Short cache: a rotated CI key must reach the staging backend within minutes.
  return NextResponse.json({ keys }, { headers: { 'Cache-Control': 'public, max-age=60' } });
}
