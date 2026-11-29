/**
 * GET /api/auth/device-key/pending: the device that holds the account's passkey asks whether a new
 * device of the same person is waiting (lib/auth/deviceKeyRelay.ts). Linked computers never answer.
 *   200 { request: { id, pub, label, at, via } | null }
 */
import { NextRequest, NextResponse } from 'next/server';
import { callerSession } from '@/lib/auth/linkedSession';
import { pendingFor } from '@/lib/auth/deviceKeyRelay';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const NO_STORE = { 'Cache-Control': 'no-store' };

export async function GET(req: NextRequest) {
  const caller = await callerSession(req);
  if (!caller) return NextResponse.json({ request: null }, { status: 401, headers: NO_STORE });
  if (caller.deviceId) return NextResponse.json({ request: null }, { headers: NO_STORE });
  const r = await pendingFor(caller.wallet);
  return NextResponse.json({ request: r ? { id: r.id, pub: r.pub, label: r.label, at: r.at, via: r.via ?? 'zkpassport' } : null }, { headers: NO_STORE });
}
