import { NextRequest, NextResponse } from 'next/server';
import { refuseIfSuspended } from '@/lib/moderation/gates';
import { prisma, prismaRead } from '@/lib/prisma';
import { resolveVerifiedCaller } from '@/lib/security/resolveCaller';
import crypto from 'crypto';
import { deleteStatusMediaObject } from '@/lib/storage/chat-attachment-store';
import { logger } from '@/lib/logger';
import { blockedAmong } from '@/lib/chat/blockFirewall';
import { audienceAllows, normalizeAudience, parseStatusMedia, statusKindOf } from '@/lib/chat/status-media';
import { safeRedisGet, safeRedisSet, safeRedisMGet, safeRedisSetMany, safeRedisDel } from '@/lib/redis/client';
import { retryIn } from '@/lib/security/retryAfter';

/**
 * Status updates ("Updates" tab in Ledger Chat).
 *
 * A status is a short text, a photo or a short video that lasts 24 hours. It is shown to the
 * author and to the contacts of the author who also have the author as a contact, with no block between
 * them (26 Dec 2026: it is what the app tells the author), narrowed by `audience` when the author picked some. Media must be one of our encrypted attachments (lib/chat/status-media.ts);
 * the key is in the record, so the server can read Status: it is not end-to-end encrypted.
 * Supported both via PostgreSQL (when present) and resilient in-memory store
 * so statuses work flawlessly in zero-database / standalone environments.
 */

export const dynamic = 'force-dynamic';

const MAX_TEXT = 700;
const TTL_MS = 24 * 60 * 60 * 1000;
const MAX_ACTIVE = 30;
const REVERSE_AUTHORS_TTL_S = 30;
const AUTHOR_STORIES_TTL_S = 45;
const AUTHOR_STORIES_BATCH = 200;

interface MemoryStory {
  id: string;
  authorAddress: string;
  contentUrl: string;
  mediaType: string;
  audience: string[];
  createdAt: string;
  expiresAt: string;
}

// In-memory stories registry for zero-config standalone production
const inMemoryStories: MemoryStory[] = [];
const inFlightAuthorsLookup = new Map<string, Promise<string[]>>();

function authorStoriesKey(author: string) {
  return `stories:by_author:v1:${author}`;
}

function reverseAuthorsKey(me: string) {
  return `stories:authors:v2:${me}`;
}

/** Whose status this person may see: contacts in both directions. Whoever only saved this person does not appear here by doing so. */
async function mutualContacts(me: string): Promise<string[]> {
  const key = reverseAuthorsKey(me);
  const cached = await safeRedisGet(key);
  if (cached && cached !== 'TIMEOUT') {
    try {
      const arr = JSON.parse(cached);
      if (Array.isArray(arr)) return arr;
    } catch {}
  }

  let pending = inFlightAuthorsLookup.get(me);
  if (!pending) {
    pending = (async () => {
      try {
        const dbRead = prismaRead ?? prisma;
        const mine: { peer: string }[] = await dbRead.chatContact.findMany({ where: { owner: me }, select: { peer: true }, orderBy: { updatedAt: 'desc' }, take: 5000 });
        // Rows from before addresses were lower-cased are looked for as they were written too.
        const known = [...new Set(mine.flatMap((c) => [c.peer, c.peer.toLowerCase()]))];
        const both: { owner: string }[] = known.length ? await dbRead.chatContact.findMany({ where: { peer: me, owner: { in: known } }, select: { owner: true } }) : [];
        const list = [...new Set(both.map((c) => c.owner.toLowerCase()))];
        await safeRedisSet(key, JSON.stringify(list), 'EX', REVERSE_AUTHORS_TTL_S);
        return list;
      } catch {
        return []; // not known who they are: nobody else's status, and it is asked again next time
      } finally {
        inFlightAuthorsLookup.delete(me);
      }
    })();
    inFlightAuthorsLookup.set(me, pending);
  }
  return pending;
}

export async function GET(req: NextRequest) {
  const caller = await resolveVerifiedCaller(req);
  if (!caller) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const now = new Date();
  const nowMs = now.getTime();
  const me = caller.toLowerCase();
  let dbStories: any[] = [];
  // Authors the caller may see: the caller, and contacts in both directions without a block.
  let authors = new Set<string>([me]);

  try {
    const dbRead = prismaRead ?? prisma;
    const contacts = await mutualContacts(me);
    const blocked = await blockedAmong(me, contacts).catch(() => null); // not known who is blocked: only the caller's own
    authors = new Set([me, ...(blocked ? contacts.filter((a) => !blocked.has(a)) : [])]);
    const authorList = Array.from(authors);

    if (authorList.length <= 500) {
      const missingAuthors: string[] = [];
      for (let i = 0; i < authorList.length; i += AUTHOR_STORIES_BATCH) {
        const chunk = authorList.slice(i, i + AUTHOR_STORIES_BATCH);
        const vals = await safeRedisMGet(chunk.map(authorStoriesKey));
        chunk.forEach((author, idx) => {
          const raw = vals[idx];
          if (raw && raw !== 'TIMEOUT') {
            try {
              const parsed = JSON.parse(raw);
              if (Array.isArray(parsed)) {
                for (const item of parsed) {
                  if (new Date(item.expiresAt).getTime() > nowMs) dbStories.push(item);
                }
                return;
              }
            } catch {}
          }
          missingAuthors.push(author);
        });
      }

      if (missingAuthors.length > 0) {
        const fresh = await dbRead.story.findMany({
          where: { expiresAt: { gt: now }, authorAddress: { in: missingAuthors } },
          orderBy: { createdAt: 'desc' },
          take: 200,
        }).catch(() => null);

        if (Array.isArray(fresh)) {
          const byAuthor = new Map<string, any[]>();
          for (const a of missingAuthors) byAuthor.set(a, []);
          for (const s of fresh) {
            const a = String(s.authorAddress).toLowerCase();
            byAuthor.get(a)?.push(s);
            dbStories.push(s);
          }
          const writes = Array.from(byAuthor.entries()).map(([a, rows]) => ({
            key: authorStoriesKey(a),
            value: JSON.stringify(rows),
            ttlSec: AUTHOR_STORIES_TTL_S,
          }));
          await safeRedisSetMany(writes);
        }
      }
    } else {
      dbStories = await dbRead.story.findMany({
        where: { expiresAt: { gt: now }, authorAddress: { in: authorList } },
        orderBy: { createdAt: 'desc' },
        take: 200,
      }).catch(() => []);
    }
  } catch {}

  // Active in-memory stories (within 24h), from the same authors only.
  const validMemStories = inMemoryStories.filter(s => new Date(s.expiresAt) > now && authors.has(s.authorAddress));

  // Merge and deduplicate
  const seen = new Set<string>();
  const combined: any[] = [];

  for (const s of [...dbStories, ...validMemStories]) {
    if (seen.has(s.id)) continue;
    seen.add(s.id);
    const author = String(s.authorAddress).toLowerCase();
    const audience: string[] = Array.isArray(s.audience) ? s.audience : [];
    if (!audienceAllows(author, audience, me)) continue;
    // The author sees how many people were picked; nobody else learns who else was picked.
    const { audience: _hidden, ...rest } = s;
    combined.push(author === me ? { ...rest, audienceSize: audience.length } : rest);
  }

  combined.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  // The author sees how many people saw each of their Status (lib/chat/story-views.ts).
  const ownIds = combined.filter(s => String(s.authorAddress).toLowerCase() === me).map(s => s.id);
  if (ownIds.length) {
    try {
      const counts = await (prismaRead ?? prisma).storyView.groupBy({ by: ['storyId'], where: { storyId: { in: ownIds } }, _count: { _all: true } });
      const byId = new Map(counts.map((c: any) => [c.storyId, c._count._all as number]));
      for (const s of combined) if (ownIds.includes(s.id)) s.viewCount = byId.get(s.id) ?? 0;
    } catch { /* no database: counts stay unknown */ }
  }

  return NextResponse.json({ stories: combined });
}

export async function POST(req: NextRequest) {
  const caller = await resolveVerifiedCaller(req);
  if (!caller) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  // A suspended person posts no stories: they are the one server-held thing other people see from them.
  const suspended = await refuseIfSuspended(caller);
  if (suspended) return suspended;

  let body: any;
  try { body = await req.json(); } catch { return NextResponse.json({ error: 'Invalid body' }, { status: 400 }); }

  const mediaType = body?.mediaType === 'image' || body?.mediaType === 'video' ? body.mediaType : 'text';
  const content = typeof body?.contentUrl === 'string' ? body.contentUrl.trim() : '';
  const audience = normalizeAudience(body?.audience);

  if (mediaType === 'text') {
    if (!content || content.length > MAX_TEXT) {
      return NextResponse.json({ error: `A status is 1 to ${MAX_TEXT} characters` }, { status: 400 });
    }
  } else {
    // Only our own encrypted attachments: a Status never points viewers at a third-party host.
    const media = parseStatusMedia(content);
    if (!media || statusKindOf(media) !== mediaType) {
      return NextResponse.json({ error: 'Media must be an encrypted Ledger Chat attachment' }, { status: 400 });
    }
  }

  const me = caller.toLowerCase();
  const active = inMemoryStories.filter(s => s.authorAddress === me && new Date(s.expiresAt).getTime() > Date.now()).length;
  const activeDb = await prisma.story.count({ where: { authorAddress: me, expiresAt: { gt: new Date() } } }).catch(() => 0);
  if (Math.max(active, activeDb) >= MAX_ACTIVE) {
    return NextResponse.json({ error: 'Too many active statuses' }, { status: 429, headers: retryIn(3600) });
  }

  const now = Date.now();
  const id = crypto.randomUUID ? crypto.randomUUID() : `story_${now}_${Math.random().toString(36).slice(2, 9)}`;

  const newStory: MemoryStory = {
    id,
    authorAddress: caller.toLowerCase(),
    contentUrl: content,
    mediaType,
    audience,
    createdAt: new Date(now).toISOString(),
    expiresAt: new Date(now + TTL_MS).toISOString(),
  };

  // Invalidate per-author story cache immediately
  await safeRedisDel(authorStoriesKey(me));

  // Also attempt database save if configured
  try {
    const dbStory = await prisma.story.create({
      data: {
        id: newStory.id,
        authorAddress: caller.toLowerCase(),
        contentUrl: content,
        mediaType,
        audience,
        expiresAt: new Date(now + TTL_MS),
      },
    });
    const { audience: a, ...rest } = dbStory as typeof dbStory & { audience: string[] };
    return NextResponse.json({ story: { ...rest, audienceSize: a.length } }, { status: 200 });
  } catch {
    // The database did not take it: this instance keeps it in memory so it still shows (zero-config
    // standalone mode). Only then. A story saved in the database used to be kept in memory too, so
    // with two instances (every deploy overlaps for 30 s; more replicas later) a story deleted on
    // one stayed visible on the other for up to 24 h (X-20, docs/plan/MEJORAS/ESTADO_EN_PROCESO.md).
    inMemoryStories.unshift(newStory);
    if (inMemoryStories.length > 1000) inMemoryStories.pop();
    const { audience: a, ...rest } = newStory;
    return NextResponse.json({ story: { ...rest, audienceSize: a.length } }, { status: 200 });
  }
}

export async function DELETE(req: NextRequest) {
  const caller = await resolveVerifiedCaller(req);
  if (!caller) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const id = new URL(req.url).searchParams.get('id');
  if (!id) return NextResponse.json({ error: 'Missing id' }, { status: 400 });

  const me = caller.toLowerCase();
  // Remove from memory store
  const idx = inMemoryStories.findIndex(s => s.id === id && s.authorAddress === me);
  if (idx !== -1) inMemoryStories.splice(idx, 1);

  try {
    // A photo or video kept in Postgres goes with its status.
    const story = await prisma.story.findFirst({ where: { id, authorAddress: me }, select: { contentUrl: true } }).catch(() => null);
    const mediaId = story ? /\/api\/chat\/stories\/media\/([0-9a-f]{32})(?:#|$)/.exec(story.contentUrl)?.[1] : undefined;
    if (mediaId) await prisma.statusMedia.deleteMany({ where: { id: mediaId, authorAddress: me } }).catch(() => {});
    // The same photo in the file store, unless somebody else's status names it: an id is not a proof of whose it is.
    // If it fails, the status goes anyway and the failure is written down.
    if (mediaId && !(await prisma.story.findFirst({ where: { authorAddress: { not: me }, expiresAt: { gt: new Date() }, contentUrl: { contains: mediaId } }, select: { id: true } }))) {
      await deleteStatusMediaObject(mediaId).catch((e) => logger.warn('status media not deleted', { error: e }));
    }
    const { count } = await prisma.story.deleteMany({ where: { id, authorAddress: me } });
    await safeRedisDel(authorStoriesKey(me));
    return NextResponse.json({ deleted: count || (idx !== -1 ? 1 : 0) });
  } catch {
    await safeRedisDel(authorStoriesKey(me));
    return NextResponse.json({ deleted: idx !== -1 ? 1 : 0 }, { status: 200 });
  }
}
