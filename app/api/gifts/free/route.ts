import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { isMutuallyBlocked, normalizePeer } from '@/lib/chat/blockFirewall';
import { FREE, giftsConfig } from '@/lib/gifts/config';
import { FreeGiftError, freeNumbers, freeOf, giveFree, historyOfFree, lookFree, passFree, showFree, type FreeDb } from '@/lib/gifts/free';
import { checkRateLimit } from '@/lib/security/rateLimiter';
import { retryAfter, retryIn } from '@/lib/security/retryAfter';
import { requireWallet } from '@/lib/security/requireWallet';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/**
 * The first edition of the gifts (lib/gifts/free.ts). Who you are comes from the session and never from the request.
 * GIFTS_FREE_OFF=1 stops giving and passing on at once; what people already have can still be seen.
 */
const db = prisma as unknown as FreeDb;
const say = (body: unknown, status = 200, headers: Record<string, string> = {}) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store', ...headers } });
const on = (): boolean => giftsConfig()?.chainId === FREE;
const failed = (e: unknown) => { if (e instanceof FreeGiftError) return e.code === 'BUSY' || e.code === 'DAILY' ? say({ error: e.code }, 429, retryIn(e.code === 'DAILY' ? 3600 : 60)) : say({ error: e.code }, 409); console.error('[gifts/free]', (e as Error)?.name); return say({ error: 'NETWORK' }, 503); };

export async function GET(req: NextRequest) {
  const auth = await requireWallet(req); if (auth.errorResponse) return auth.errorResponse;
  if (!on()) return say({ error: 'OFF' }, 503);
  const me = auth.walletAddress.toLowerCase(), q = req.nextUrl.searchParams;
  const rl = await checkRateLimit(me, { max: 240, windowSec: 60, prefix: 'rl:gifts-look' });
  if (!rl.allowed) return say({ error: 'BUSY' }, 429, retryAfter(rl));
  try {
    if (q.has('ids')) return say({ gifts: await lookFree(db, me, (q.get('ids') ?? '').split(',').slice(0, 200)) });
    if (q.has('of')) { const of = normalizePeer(q.get('of')); return of ? say(await freeOf(db, me, of, Math.min(10_000, Number(q.get('from')) || 0), Number(q.get('count')) || 60)) : say({ error: 'CHANGED' }, 400); }
    if (q.has('history')) return say({ hands: await historyOfFree(db, me, q.get('history') ?? '') });
    return say(await freeNumbers(db, me));
  } catch (e) { return failed(e); }
}

export async function POST(req: NextRequest) {
  const auth = await requireWallet(req); if (auth.errorResponse) return auth.errorResponse;
  if (!on() || process.env.GIFTS_FREE_OFF === '1') return say({ error: 'OFF' }, 503);
  const me = auth.walletAddress.toLowerCase();
  for (const [max, windowSec] of [[12, 60], [80, 86_400]] as const) {
    const rl = await checkRateLimit(`${me}:${windowSec}`, { max, windowSec, prefix: 'rl:gifts-free' });
    if (!rl.allowed) return say({ error: 'BUSY' }, 429, retryAfter(rl));
  }
  if (Number(req.headers.get('content-length') ?? 0) > 1_000) return say({ error: 'CHANGED' }, 413);
  const b = (await req.json().catch(() => null)) as { kind?: unknown; gift?: unknown; to?: unknown; shown?: unknown } | null, to = normalizePeer(b?.to);
  if (!b || typeof b.gift !== 'string') return say({ error: 'CHANGED' }, 400);
  try {
    if (b.kind === 'give' && to) { await giveFree(db, { me, to, gift: b.gift, blocked: isMutuallyBlocked }); return say({ ok: true }); }
    if (b.kind === 'pass' && to) { await passFree(db, { me, to, gift: b.gift, blocked: isMutuallyBlocked }); return say({ ok: true }); }
    if (b.kind === 'show' && typeof b.shown === 'boolean') { await showFree(db, { me, gift: b.gift, shown: b.shown }); return say({ ok: true }); }
    return say({ error: 'CHANGED' }, 400);
  } catch (e) { return failed(e); }
}
