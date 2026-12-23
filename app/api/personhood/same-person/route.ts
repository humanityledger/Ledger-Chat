/**
 * POST /api/personhood/same-person { ticket, device }: the signed-in account passed its own document again a moment ago
 * (the ticket of /api/personhood/claim), so this device of theirs gets a statement they can show to their contacts
 * (lib/same-person/document.ts). Stores nothing. 503 while the signing key is not configured.
 */
import { NextRequest, NextResponse } from 'next/server';
import { requireWallet } from '@/lib/security/requireWallet';
import { checkRateLimit } from '@/lib/security/rateLimiter';
import { backendTokenKeys } from '@/lib/xmtp/backend-token';
import { signStatement, ticketIsOf } from '@/lib/same-person/document';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const NO_STORE = { 'Cache-Control': 'no-store' };
const fail = (status: number, error: string) => NextResponse.json({ error }, { status, headers: NO_STORE });

export async function POST(req: NextRequest) {
  const auth = await requireWallet(req);
  if (auth.errorResponse) return auth.errorResponse;
  const keys = backendTokenKeys();
  if (!keys) return fail(503, 'NOT_CONFIGURED');
  const wallet = auth.walletAddress.toLowerCase();
  const rl = await checkRateLimit(wallet, { max: 10, windowSec: 600, prefix: 'rl:same-person' });
  if (!rl.allowed) return fail(429, 'RATE_LIMITED');
  const raw = await req.text().catch(() => '');
  if (raw.length > 2000) return fail(400, 'BAD_REQUEST');
  let body: { ticket?: unknown; device?: unknown };
  try { body = JSON.parse(raw) ?? {}; } catch { return fail(400, 'BAD_REQUEST'); }
  if (typeof body.device !== 'string' || !/^[0-9a-f]{64}$/.test(body.device)) return fail(400, 'BAD_REQUEST');
  if (!(await ticketIsOf(body.ticket, wallet))) return fail(403, 'NO_DOCUMENT');
  return NextResponse.json({ statement: await signStatement(wallet, body.device, keys) }, { headers: NO_STORE });
}
