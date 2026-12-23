/**
 * The bell in the chat list (23 Dec 2026): it counts only what its panel shows and can clear.
 * A "1" that never went away came from three things: two polls writing the same number, unread
 * notifications the panel never showed nor marked read, and global rows nobody could clear.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { acceptedBy, bellCount, inboxCacheKey, inboxPayload, peerOfAction, type InboxRow } from '@/lib/notifications/inbox';

const ME = 'user-me';
const row = (o: Partial<InboxRow>): InboxRow => ({ id: Math.random().toString(36).slice(2), title: 't', message: 'm', type: 'system', actionUrl: null, read: false, createdAt: new Date('2026-12-23T09:00:00Z'), isGlobal: false, userId: ME, ...o });

describe('what the bell counts', () => {
  it('only the person own unread notifications, never global rows nor contact requests (counted from their table)', () => {
    const p = inboxPayload([
      row({ type: 'CONTACT_ACCEPTED', message: 'Ana accepted your contact request.' }),
      row({ type: 'CONTACT_ACCEPTED', read: true }),
      row({ type: 'CONTACT_REQUEST' }),
      row({ type: 'ledger', isGlobal: true, userId: null }),
      row({ userId: 'someone-else' }),
    ], ME);
    expect(p.unreadCount).toBe(1);
    expect(p.notifications.map(n => n.type)).toEqual(['CONTACT_ACCEPTED', 'CONTACT_ACCEPTED']);
    expect(p.notifications[0].createdAt).toBe('2026-12-23T09:00:00.000Z');
  });
  it('waiting requests and unread notifications add up; bad numbers count as nothing', () => {
    expect(bellCount(2, 1)).toBe(3);
    expect(bellCount(0, 0)).toBe(0);
    expect(bellCount(-1, Number.NaN)).toBe(0);
    expect(bellCount('3', undefined)).toBe(0);
  });
  it('a new cache key, so an old answer with global rows is never served', () => {
    expect(inboxCacheKey('0xABC')).toBe('notif:inbox:v2:0xabc');
  });
  it('a notification opens the chat it names, and only a well-formed one', () => {
    expect(peerOfAction('/chat?peer=0x00000000000000000000000000000000000000aB')).toBe('0x00000000000000000000000000000000000000ab');
    expect(peerOfAction('/chat')).toBeNull();
    expect(peerOfAction('https://evil.example/chat?peer=0x00000000000000000000000000000000000000ab')).toBeNull();
    expect(peerOfAction('/chat?peer=0x1')).toBeNull();
    expect(acceptedBy('Ana accepted your contact request. You can now message each other.')).toBe('Ana');
    expect(acceptedBy('Upgrade Successful')).toBeNull();
  });
});

const db = { rows: [] as InboxRow[], updated: [] as unknown[] };
const cache = new Map<string, string>();
vi.mock('@/lib/security/verifiedCaller', () => ({ getVerifiedCaller: async () => '0xme' }));
vi.mock('@/lib/redis/client', () => ({
  safeRedisGet: async (k: string) => cache.get(k) ?? null,
  safeRedisSet: async (k: string, v: string) => { cache.set(k, v); },
  safeRedisDel: async (...k: string[]) => { k.forEach(x => cache.delete(x)); },
}));
vi.mock('@/lib/prisma', () => {
  const where = (r: InboxRow, w: Record<string, unknown>) =>
    r.userId === w.userId && r.isGlobal === (w.isGlobal as boolean) && r.type !== (w.type as { not: string }).not;
  const prisma = {
    user: { findFirst: async () => ({ id: ME }) },
    notification: {
      findMany: async (a: { where: Record<string, unknown> }) => db.rows.filter(r => where(r, a.where)),
      updateMany: async (a: { where: { userId: string; read: boolean } }) => { db.updated.push(a.where); db.rows.filter(r => r.userId === a.where.userId).forEach(r => { r.read = true; }); return { count: 1 }; },
    },
  };
  return { prisma };
});

describe('the inbox route', () => {
  beforeEach(() => { cache.clear(); db.updated = []; db.rows = [row({ type: 'CONTACT_ACCEPTED' }), row({ type: 'CONTACT_REQUEST' }), row({ type: 'ledger', isGlobal: true, userId: null })]; });
  it('answers only what the bell counts, and after "read all" nothing is left, also through the cache', async () => {
    const { GET, POST } = await import('@/app/api/notifications/inbox/route');
    const ask = async () => (await GET(new Request('https://ledgerchat.org/api/notifications/inbox') as never)).json();
    expect((await ask()).unreadCount).toBe(1);
    expect(cache.has(inboxCacheKey('0xme'))).toBe(true);
    const r = await POST(new Request('https://ledgerchat.org/api/notifications/inbox', { method: 'POST', body: JSON.stringify({ all: true }) }) as never);
    expect(r.status).toBe(200);
    expect(cache.has(inboxCacheKey('0xme'))).toBe(false);
    expect((await ask()).unreadCount).toBe(0);
  });
  it('a broken body is not a server error', async () => {
    const { POST } = await import('@/app/api/notifications/inbox/route');
    const r = await POST(new Request('https://ledgerchat.org/api/notifications/inbox', { method: 'POST', body: 'not json' }) as never);
    expect(r.status).toBe(400);
  });
});

describe('the wiring', () => {
  const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');
  const chat = read('components/terminal/LedgerChatV2.tsx');
  const panel = read('components/chat/ContactRequestsPanel.tsx');
  it('one number from two sources, never one poll overwriting the other', () => {
    expect(chat).not.toContain('setPendingRequestCount');
    expect(chat).toContain('bellCount(pendingIncomingCount, inboxUnreadCount)');
    expect(chat).toContain('setInboxUnreadCount(data.unreadCount)');
    expect(chat).toContain('setPendingIncomingCount(data.requests.length)');
  });
  it('requests are counted with no chat open: their poll has its own effect', () => {
    const i = chat.indexOf('const fetchFriendRequests');
    const effectHead = chat.lastIndexOf('useEffect(', i);
    expect(chat.slice(effectHead, i)).toContain("if (!address) { setPendingIncomingCount(0); return; }");
    expect(chat.slice(effectHead, i)).not.toContain('activePeer');
  });
  it('closing counts again instead of hiding a request that is still waiting', () => {
    expect(chat).not.toContain('optimistically clear badge');
    expect(chat).toContain('onInboxRead={() => setInboxUnreadCount(0)}');
  });
  it('the panel shows the activity and marks it read on the server', () => {
    expect(panel).toContain("fetch('/api/notifications/inbox'");
    expect(panel).toContain("JSON.stringify({ all: true })");
    expect(panel).toContain('notifications-activity');
    expect(panel).toContain('onPendingCount?.(list.length)');
  });
  it('every place that creates a personal notification clears the cached inbox', () => {
    for (const f of ['app/api/chat/contacts/request/route.ts', 'app/api/chat/contacts/request/[action]/route.ts', 'lib/queues/bullmq.ts']) {
      const src = read(f);
      expect(src, f).toContain('inboxCacheKey(');
      expect(src, f).not.toContain('notif:inbox:v1');
    }
  });
});
