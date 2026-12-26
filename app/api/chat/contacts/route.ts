import { NextRequest, NextResponse } from 'next/server';
import { storeUnavailable } from '@/lib/api/store-unavailable';
import { logger } from '@/lib/logger';
import { prisma, prismaRead } from '@/lib/prisma';
import { requireWallet } from '@/lib/security/requireWallet';
import { checkRateLimit } from '@/lib/security/rateLimiter';
import { safeRedisDel, safeRedisGet, safeRedisSet } from '@/lib/redis';
import { readJson } from '@/lib/security/readJson';

export const dynamic = 'force-dynamic';

const CONTACTS_CACHE_TTL_S = 60;
/** The app sends its list when it changes, at most every five seconds. */
const SAVES_PER_HOUR = 240;
/** Rows one account can have. The list the app reads stops at 1,000. */
const MAX_CONTACTS = 5_000;

export async function GET(req: NextRequest) {
  try {
    const auth = await requireWallet(req);
    if (auth.errorResponse) return auth.errorResponse;
    const callerAddress = auth.walletAddress.toLowerCase();

    const { searchParams } = new URL(req.url);
    const queryAddress = searchParams.get('address')?.toLowerCase();
    if (queryAddress && queryAddress !== callerAddress) {
      return NextResponse.json({ error: 'Forbidden: Cannot access contacts for another address' }, { status: 403 });
    }

    const rawLimit = Number(searchParams.get('limit') || '500');
    const take = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(1000, Math.floor(rawLimit)) : 500;
    const cacheKey = `contacts:peers:${callerAddress}:${take}`;
    const cached = await safeRedisGet(cacheKey);
    if (cached && cached !== 'TIMEOUT') {
      try {
        const peers = JSON.parse(cached);
        if (Array.isArray(peers)) return NextResponse.json({ peers });
      } catch {}
    }

    try {
      const dbRead = prismaRead ?? prisma;
      const contacts = await dbRead.chatContact.findMany({
        where: { owner: callerAddress },
        orderBy: { updatedAt: 'desc' },
        select: { peer: true },
        take,
      });
      // A27 (18 Dec 2026): rows saved before addresses were lower-cased can name one person twice.
      const peers = Array.from(new Set(contacts.map((c: { peer: string }) => c.peer.toLowerCase())));
      await safeRedisSet(cacheKey, JSON.stringify(peers), 'EX', CONTACTS_CACHE_TTL_S);
      return NextResponse.json({ peers });
    } catch (dbError: any) {
      return storeUnavailable('chat/contacts GET', dbError);
    }
  } catch (error) {
    return storeUnavailable('chat/contacts GET', error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireWallet(req);
    if (auth.errorResponse) return auth.errorResponse;
    const callerAddress = auth.walletAddress;

    const { searchParams } = new URL(req.url);
    const queryAddress = searchParams.get('address')?.toLowerCase();
    if (queryAddress && queryAddress !== callerAddress) {
      return NextResponse.json({ error: 'Forbidden: Cannot modify contacts for another address' }, { status: 403 });
    }

    const rl = await checkRateLimit(callerAddress.toLowerCase(), { max: SAVES_PER_HOUR, windowSec: 3600, prefix: 'rl:contacts-save' });
    if (!rl.allowed) return NextResponse.json({ error: 'Too many changes. Try again later.', code: 'RATE_LIMITED' }, { status: 429, headers: { 'Retry-After': String(Math.max(1, rl.resetAt - Math.floor(Date.now() / 1000))) } });
    const { body, refused } = await readJson<any>(req, { maxBytes: 256 * 1024 });
    if (refused) return refused;
    const { address, peers } = body;

    if (!peers || !Array.isArray(peers)) {
      return NextResponse.json({ error: 'Missing or invalid parameters' }, { status: 400 });
    }

    if (address && address.toLowerCase() !== callerAddress) {
      return NextResponse.json({ error: 'Forbidden: Cannot modify contacts for another address' }, { status: 403 });
    }

    // One request used to upsert any number of rows, with any string as an
    // address. Bound it and keep only real addresses.
    const clean: string[] = Array.from(new Set<string>(
      peers.filter((p: unknown): p is string => typeof p === 'string' && /^0x[0-9a-fA-F]{40}$/.test(p))
        .map((p: string) => p.toLowerCase())
        .filter((p: string) => p !== callerAddress),
    )).slice(0, 200);
    if (clean.length === 0) return NextResponse.json({ success: true });

    const owner = callerAddress;

    try {
      // One INSERT … ON CONFLICT DO NOTHING instead of up to 200 upserts in a transaction: the
      // client posts its whole list, and nearly every row already exists.
      const saved = await prisma.chatContact.findMany({ where: { owner: owner.toLowerCase(), peer: { in: clean } }, select: { peer: true } });
      const have = new Set(saved.map((c: { peer: string }) => c.peer));
      const fresh = clean.filter((p) => !have.has(p));
      const room = fresh.length ? MAX_CONTACTS - (await prisma.chatContact.count({ where: { owner: owner.toLowerCase() } })) : 0;
      if (fresh.length > 0 && room > 0) {
        await prisma.chatContact.createMany({
          data: fresh.slice(0, room).map((peer: string) => ({ owner: owner.toLowerCase(), peer })),
          skipDuplicates: true,
        });
      }
      // A28: the list is read newest first and cut at 500, and a new device opens its chats from it.
      // Rows that already existed kept their old date, so an active old chat could fall off the list.
      try {
        await prisma.chatContact.updateMany({
          where: { owner: owner.toLowerCase(), peer: { in: clean } },
          data: { updatedAt: new Date() },
        });
      } catch (error) { logger.warn('contacts saved, their order was not', { error }); }
      await safeRedisSet(`contacts:peers:${owner.toLowerCase()}:500`, '', 'EX', 1);
      await safeRedisSet(`updates:contacts:v1:${owner.toLowerCase()}`, '', 'EX', 1);
      await safeRedisSet(`updates:feed:v1:${owner.toLowerCase()}`, '', 'EX', 1);
      await safeRedisDel(...[owner.toLowerCase(), ...fresh.slice(0, 50)].map((who) => `stories:authors:v2:${who}`));
    } catch (dbError: any) {
      // Not saved: the app keeps the list on the device and sends it again (it only stops when this answers 200).
      return storeUnavailable('chat/contacts POST', dbError);
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    return storeUnavailable('chat/contacts POST', error);
  }
}
