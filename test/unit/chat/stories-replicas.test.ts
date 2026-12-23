/**
 * X-20 (23 Dec 2026, docs/plan/MEJORAS/ESTADO_EN_PROCESO.md): a story saved in the database is no
 * longer also kept in the memory of the instance that received it. With two instances (every
 * deploy overlaps for 30 s; more replicas later) a story deleted on one used to stay visible on the
 * other for up to 24 hours. Memory is kept only when the database does not take the story.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const ME = '0x' + 'a'.repeat(40);
type Row = { id: string; authorAddress: string; contentUrl: string; mediaType: string; audience: string[]; createdAt: Date; expiresAt: Date };
const db = { rows: [] as Row[], down: false };

function installMocks() {
  vi.doMock('@/lib/security/resolveCaller', () => ({ resolveVerifiedCaller: async () => ME }));
  vi.doMock('@/lib/moderation/gates', () => ({ refuseIfSuspended: async () => null }));
  vi.doMock('@/lib/redis/client', () => ({
    safeRedisGet: async () => null,
    safeRedisSet: async () => undefined,
    safeRedisMGet: async (keys: string[]) => keys.map(() => null),
    safeRedisSetMany: async () => undefined,
    safeRedisDel: async () => undefined,
  }));
  const story = {
    create: async ({ data }: { data: Omit<Row, 'createdAt'> }) => {
      if (db.down) throw new Error('database unavailable');
      const row = { ...data, createdAt: new Date() } as Row;
      db.rows.push(row);
      return row;
    },
    count: async () => (db.down ? Promise.reject(new Error('down')) : db.rows.length),
    findMany: async () => (db.down ? Promise.reject(new Error('down')) : db.rows.filter((r) => r.expiresAt > new Date())),
    findFirst: async ({ where }: { where: { id: string } }) => db.rows.find((r) => r.id === where.id) ?? null,
    deleteMany: async ({ where }: { where: { id: string } }) => {
      const before = db.rows.length;
      db.rows = db.rows.filter((r) => r.id !== where.id);
      return { count: before - db.rows.length };
    },
  };
  const anyModel = new Proxy({}, { get: () => async () => [] });
  const prisma = new Proxy({ story, statusMedia: { deleteMany: async () => ({ count: 0 }) } } as Record<string, unknown>, {
    get: (t, k: string) => (k in t ? t[k] : anyModel),
  });
  vi.doMock('@/lib/prisma', () => ({ prisma, prismaRead: prisma }));
}

/** One app instance: its own copy of the route module, so its own memory. */
async function instance() {
  vi.resetModules();
  installMocks();
  return import('@/app/api/chat/stories/route');
}

const url = 'https://ledgerchat.org/api/chat/stories';
const post = (r: Awaited<ReturnType<typeof instance>>, text: string) =>
  r.POST(new NextRequest(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ contentUrl: text }) }));
const ids = async (r: Awaited<ReturnType<typeof instance>>) =>
  ((await (await r.GET(new NextRequest(url))).json()).stories as { id: string }[]).map((s) => s.id);

beforeEach(() => { db.rows = []; db.down = false; });

describe('stories with more than one app instance', () => {
  it('a story deleted on one instance is gone on the other too', async () => {
    const a = await instance();
    const { story } = await (await post(a, 'hello')).json();
    expect(await ids(a)).toEqual([story.id]);

    const b = await instance();
    const del = await b.DELETE(new NextRequest(`${url}?id=${story.id}`, { method: 'DELETE' }));
    expect((await del.json()).deleted).toBe(1);

    expect(await ids(b)).toEqual([]);
    expect(await ids(a)).toEqual([]); // before X-20 instance a still served it from its memory
  });

  it('when the database does not take a story, the instance still shows it (standalone mode)', async () => {
    const a = await instance();
    db.down = true;
    const res = await post(a, 'kept in memory');
    expect(res.status).toBe(200);
    const { story } = await res.json();
    expect(await ids(a)).toContain(story.id);
  });
});
