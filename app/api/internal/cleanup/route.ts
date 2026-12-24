/**
 * C-009: internal cleanup route
 * POST /api/internal/cleanup, with the INTERNAL_CRON_SECRET header.
 *
 * 24 Dec 2026: nothing in the repository called it, and one of the three tables it cleaned did not exist, which it
 * answered as "0 deleted". The same work is now a job that runs by itself (lib/ops/schedule.ts). The route stays for
 * running it by hand: `?dry=1` only counts.
 */
import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { cleanExpired } from '@/lib/ops/clean';
import { logger } from '@/lib/logger';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function POST(req: NextRequest) {
  const expected = process.env.INTERNAL_CRON_SECRET ?? '';
  if (expected.length < 16) return NextResponse.json({ error: 'Misconfigured' }, { status: 503 });
  // Constant-time comparison of the SHA-256 of both, so neither the length nor a prefix is told by the time.
  const sha = (v: string) => crypto.createHash('sha256').update(v).digest();
  if (!crypto.timingSafeEqual(sha(req.headers.get('x-cron-secret') ?? ''), sha(expected))) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const dry = new URL(req.url).searchParams.get('dry') === '1';
  try {
    const r = await cleanExpired({ apply: !dry, deadline: Date.now() + 40_000 });
    return NextResponse.json({ status: 'ok', ts: new Date().toISOString(), dry, deleted: r.done, left: r.left, detail: r.detail });
  } catch (error) {
    logger.error('cleanup failed', { error });
    return NextResponse.json({ error: 'The cleaning did not end' }, { status: 500 });
  }
}
