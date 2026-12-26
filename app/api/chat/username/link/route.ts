/**
 * POST /api/chat/username/link   { token, from? }
 *
 * Opens a profile link or QR code: returns the account behind the token. The token is the
 * random part after "#" in https://ledgerchat.org/u#<token>; resetting the link replaces it, so
 * an old link answers 404. Signed-in only, rate limited. With the log of names on, the account comes
 * with its proof, as in /lookup (lib/transparency).
 */
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getVerifiedCaller } from '@/lib/security/verifiedCaller';
import { checkRateLimit } from '@/lib/security/rateLimiter';
import { retryAfter } from '@/lib/security/retryAfter';
import { LINK_TOKEN_RE } from '@/lib/chat/usernames';
import { guardUsernameStore } from '@/lib/chat/usernameRouteGuard';
import { readJson } from '@/lib/security/readJson';
import { nameProof } from '@/lib/transparency/names';

export const dynamic = 'force-dynamic';

async function handlePOST(req: NextRequest) {
  const who = (await getVerifiedCaller(req))?.toLowerCase();
  if (!who) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });
  const rl = await checkRateLimit(who, { max: 30, windowSec: 60, prefix: 'rl:username-link-open' });
  if (!rl.allowed) return NextResponse.json({ error: 'Too many requests. Wait a minute.' }, { status: 429, headers: retryAfter(rl) });
  const { body, refused } = await readJson<{ token?: unknown; from?: unknown }>(req, { maxBytes: 4_096 });
  if (refused) return refused;
  const token = typeof body.token === 'string' ? body.token : '';
  if (!LINK_TOKEN_RE.test(token)) return NextResponse.json({ found: false }, { status: 404 });
  const row = await prisma.chatUsername.findUnique({ where: { linkToken: token } });
  if (!row) return NextResponse.json({ found: false }, { status: 404, headers: { 'Cache-Control': 'no-store' } });
  const logged = await nameProof(row.username, who, { from: body.from });
  const address = logged ? logged.address : row.walletAddress;
  // The name changed hands while this link was being opened.
  if (!address) return NextResponse.json({ found: false }, { status: 404, headers: { 'Cache-Control': 'no-store' } });
  return NextResponse.json({ found: true, address, username: row.username, ...(logged && { proof: logged.proof }) }, { headers: { 'Cache-Control': 'no-store' } });
}

export const POST = guardUsernameStore('api/chat/username/link POST', handlePOST);
