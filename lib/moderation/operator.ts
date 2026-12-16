/**
 * Who may use /api/operator/* (16 Dec 2026).
 *
 * A signed-in wallet listed in ADMIN_ADDRESSES (comma separated; ADMIN_WALLET_ADDRESS when unset), the
 * same list lib/auth.ts verifyAdminSession reads, or a script with X-Admin-Secret (lib/admin-guard.ts).
 * The list never reaches the client: the app asks GET /api/operator/me.
 */
import { NextResponse } from 'next/server';
import { resolveVerifiedCaller } from '@/lib/security/resolveCaller';
import { requireAdmin } from '@/lib/admin-guard';
import { parseOperatorList } from './policy';

export function operatorList(): Set<string> {
  return parseOperatorList(process.env.ADMIN_ADDRESSES, process.env.ADMIN_WALLET_ADDRESS);
}

export async function operatorFor(req: Request): Promise<string | null> {
  if (req.headers.get('x-admin-secret')) {
    return requireAdmin(req) === null ? 'admin-secret' : null;
  }
  const caller = await resolveVerifiedCaller(req);
  return caller && operatorList().has(caller) ? caller : null;
}

/** The operator's name for the log, or a 403 response. */
export async function requireOperator(req: Request): Promise<{ operator: string } | { response: NextResponse }> {
  const operator = await operatorFor(req);
  if (!operator) return { response: NextResponse.json({ error: 'Operators only' }, { status: 403, headers: { 'Cache-Control': 'no-store' } }) };
  return { operator };
}

export const NO_STORE = { 'Cache-Control': 'no-store' } as const;
