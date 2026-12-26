/**
 * DELETE /api/user/account — delete your account on the server (design 020; App Store 5.1.1(v),
 * Google Play account deletion). What is deleted, kept, revoked or handed over: lib/account/deletion.ts.
 *
 * - Who: only the signed-in account (requireWallet). Nobody can delete another account.
 * - Confirmation: the body must say { "confirm": "DELETE" }, typed by the person in the app.
 * - Abuse: 3 attempts an hour per account, and 120 per address (getClientIP).
 * - All or nothing: one database transaction. Then sessions, cookies and this account's Redis keys go.
 */
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireWallet } from '@/lib/security/requireWallet';
import { checkRateLimit, getClientIP } from '@/lib/security/rateLimiter';
import { retryAfter } from '@/lib/security/retryAfter';
import { DELETE_CONFIRMATION, deleteAccountData, redisPatternsFor, resolveAccountIds } from '@/lib/account/deletion';
import { clearSessionCookies, revokeAllSessions } from '@/lib/session';
import { revokeWalletSessions } from '@/lib/security/sessionRevocation';
import { redisClient } from '@/lib/redis/client';
import { scanDelete } from '@/lib/redis/scan';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const LIMIT = { max: 3, windowSec: 3600, prefix: 'rl:account-delete' };
/** Everybody behind one address: a mobile carrier's customers may all leave on the same day. */
const ADDRESS_LIMIT = { ...LIMIT, max: 120 };

function noStore(body: unknown, status: number, more: Record<string, string> = {}) {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store', ...more } });
}

export async function DELETE(req: Request) {
  const auth = await requireWallet(req);
  if (auth.errorResponse) return auth.errorResponse;

  for (const [key, limit] of [[`w:${auth.walletAddress}`, LIMIT], [`ip:${getClientIP(req)}`, ADDRESS_LIMIT]] as const) {
    const rl = await checkRateLimit(key, limit);
    if (!rl.allowed) return noStore({ error: 'Too many attempts. Try again later.', code: 'RATE_LIMITED' }, 429, retryAfter(rl));
  }

  let body: { confirm?: unknown } = {};
  try {
    body = await req.json();
  } catch {
    // an empty or malformed body is a missing confirmation
  }
  if (body?.confirm !== DELETE_CONFIRMATION) {
    return noStore({ error: 'Type DELETE to confirm.', code: 'CONFIRMATION_REQUIRED' }, 400);
  }

  let result;
  try {
    result = await prisma.$transaction(
      async (tx) => {
        const ids = await resolveAccountIds(tx, auth.walletAddress, auth.isEmailUser ? auth.userId : undefined);
        return deleteAccountData(tx, ids);
      },
      { timeout: 60_000, maxWait: 10_000 },
    );
  } catch (err) {
    // Nothing was deleted: the transaction rolled back. The address is not logged.
    console.error('[account-delete] transaction failed:', err instanceof Error ? err.name : 'unknown');
    return noStore({ error: 'Your account could not be deleted. Nothing was changed. Try again.', code: 'UNAVAILABLE' }, 503);
  }

  // After the commit: best effort, the account no longer exists either way.
  // Every device, linked computers included: revokeAllSessions only forgets refresh tokens.
  await revokeWalletSessions(auth.walletAddress).catch(() => {});
  if (auth.userId !== auth.walletAddress) await revokeWalletSessions(auth.userId).catch(() => {});
  await revokeAllSessions(auth.userId).catch(() => {});
  if (redisClient && !(redisClient as any).__isMock) {
    for (const pattern of redisPatternsFor(auth.walletAddress)) {
      await scanDelete(redisClient as any, pattern).catch(() => 0);
    }
  }
  await clearSessionCookies().catch(() => {});

  return noStore({ ok: true, steps: result.steps.filter((s) => s.rows > 0).map((s) => ({ model: s.model, kind: s.kind, rows: s.rows })) }, 200);
}
