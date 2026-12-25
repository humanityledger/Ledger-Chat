import { NextRequest, NextResponse } from 'next/server';
import { signInLoad } from '@/lib/security/signInLimit';
import { HUMAN_GATE_TTL_SEC, difficultyFor, isMode, issueChallenge, reviewCode } from '@/lib/g8/humanGate';

export const dynamic = 'force-dynamic';

/** GET ?mode=orbit|accessible-rhythm → a sealed, single-use human presence challenge. */
export async function GET(req: NextRequest) {
  // Asking costs the server almost nothing, so many only make it harder for the address; answering is what has a real limit.
  const { wait, before } = await signInLoad(req, { prefix: 'rl:g8-hg-chal', windowSec: 60, perClient: 30, perAddress: 6000 });
  if (wait) return NextResponse.json({ error: 'Too many attempts. Wait a minute and try again.' }, { status: 429, headers: { 'Retry-After': String(wait) } });
  const m = req.nextUrl.searchParams.get('mode') || 'orbit';
  if (!isMode(m)) return NextResponse.json({ error: 'Invalid mode' }, { status: 400 });
  try {
    // The busier the address, the more work per attempt.
    const { token, payload } = issueChallenge(m, difficultyFor(before));
    return NextResponse.json(
      { challengeToken: token, seedHex: payload.seedHex, mode: payload.mode, difficulty: payload.difficulty, ttlSec: HUMAN_GATE_TTL_SEC, ...(reviewCode() ? { code: true } : {}) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch {
    return NextResponse.json({ error: 'The check is unavailable right now.' }, { status: 503 }); // JWT_SECRET missing: fail closed
  }
}
