import { NextRequest, NextResponse } from 'next/server';
import { storeUnavailable } from '@/lib/api/store-unavailable';
import { logger } from '@/lib/logger';
import { prisma, prismaRead } from '@/lib/prisma';
import { requireWallet } from '@/lib/security/requireWallet';
import { checkRateLimit } from '@/lib/security/rateLimiter';
import { retryAfter } from '@/lib/security/retryAfter';
import { safeRedisDel, safeRedisGet, safeRedisSet } from '@/lib/redis';
import { readJson } from '@/lib/security/readJson';

export const dynamic = 'force-dynamic';

const CONTACTS_CACHE_TTL_S = 60;
/** The app sends its list when it changes, at most every five seconds: twelve a minute, and nobody else waits for more than those. */
const SAVES_PER_HOUR = 240, SAVES_PER_MINUTE = 12;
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

    for (const limit of [{ max: SAVES_PER_MINUTE, windowSec: 60, prefix: 'rl:contacts-save-min' }, { max: SAVES_PER_HOUR, windowSec: 3600, prefix: 'rl:contacts-save' }]) {
      const rl = await checkRateLimit(callerAddress.toLowerCase(), limit);
      if (!rl.allowed) return NextResponse.json({ error: 'Too many changes. Try again later.', code: 'RATE_LIMITED' }, { status: 429, headers: retryAfter(rl) });
    }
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
    )).slice(0, MAX_CONTACTS);
    if (clean.length === 0) return NextResponse.json({ success: true });

    const owner = callerAddress;

    try {
      // One INSERT … ON CONFLICT DO NOTHING instead of one upsert per row: the client posts its whole list, and nearly every row
      // already exists. One save at a time per account, so that several at once do not each see the same room left.
      const fresh = await prisma.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`contacts:${owner.toLowerCase()}`}, 0))`;
        const saved = await tx.chatContact.findMany({ where: { owner: owner.toLowerCase(), peer: { in: clean } }, select: { peer: true } });
        const have = new Set(saved.map((c) => c.peer));
        const unsaved = clean.filter((p) => !have.has(p));
        if (!unsaved.length) return [];
        const room = Math.max(0, MAX_CONTACTS - (await tx.chatContact.count({ where: { owner: owner.toLowerCase() } })));
        if (unsaved.length > room) logger.warn('contacts: the list of an account is full', { left: unsaved.length - room });
        if (room > 0) await tx.chatContact.createMany({ data: unsaved.slice(0, room).map((peer) => ({ owner: owner.toLowerCase(), peer })), skipDuplicates: true });
        return unsaved.slice(0, room);
      }, { maxWait: 10_000, timeout: 15_000 }); // a busy moment is waited for: the app does not send the list again until it changes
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
