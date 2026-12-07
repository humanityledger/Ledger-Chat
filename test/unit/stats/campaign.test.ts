/**
 * Campaign counting (prompt F1.6, 7 Dec 2026): which of our outreach links brought a visit, as a
 * number per campaign, source, kind of page and day. Only values on the closed list are counted;
 * nothing is stored in the browser and nothing personal reaches Redis.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import { NextRequest } from 'next/server';
import { CAMPAIGNS, campaignFields, campaignFromSearch, pageKind, parseCampaign } from '@/lib/stats/campaign';

const h = vi.hoisted(() => ({ redis: new Map<string, number>(), rows: new Map<string, number>(), failRedis: false }));
vi.mock('@/lib/redis/client', () => ({
  redisClient: {
    incr: async (k: string) => { if (h.failRedis) throw new Error('down'); h.redis.set(k, (h.redis.get(k) ?? 0) + 1); return h.redis.get(k); },
    expire: async () => 1,
    mget: async (...ks: string[]) => ks.map((k) => (h.redis.has(k) ? String(h.redis.get(k)) : null)),
  },
}));
vi.mock('@/lib/security/rateLimiter', () => ({ checkRateLimit: async () => ({ allowed: true }), getClientIP: () => '203.0.113.7' }));
vi.mock('@/lib/prisma', () => ({
  prisma: { visitorTally: { upsert: async ({ where }: any) => { const k = `${where.day_tz.day}|${where.day_tz.tz}`; h.rows.set(k, (h.rows.get(k) ?? 0) + 1); return {}; } } },
}));

import { POST as VISIT } from '@/app/api/stats/visit/route';
import { campaignTotals } from '@/lib/stats/campaign-count';

const visit = (body: unknown) =>
  VISIT(new NextRequest('https://ledgerchat.org/api/stats/visit', { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json' } }));

beforeEach(() => { h.redis.clear(); h.rows.clear(); h.failRedis = false; });

describe('campaign links', () => {
  it('reads only campaigns and sources on the closed list', () => {
    expect(campaignFromSearch('?utm_source=x&utm_campaign=bn254')).toEqual({ campaign: 'bn254', source: 'x' });
    expect(campaignFromSearch('?utm_source=FORUM&utm_campaign=BN254')).toEqual({ campaign: 'bn254', source: 'forum' });
    expect(campaignFromSearch('?utm_source=newsletter&utm_campaign=bn254')).toBeNull();
    expect(campaignFromSearch('?utm_source=x&utm_campaign=__proto__')).toBeNull();
    expect(campaignFromSearch('?utm_source=x&utm_campaign=constructor')).toBeNull();
    expect(campaignFromSearch('?utm_source=x')).toBeNull();
    expect(campaignFromSearch('')).toBeNull();
  });
  it('sends the kind of page, never the path', () => {
    expect(pageKind('/')).toBe('landing');
    expect(pageKind('/docs/bn254')).toBe('docs');
    expect(pageKind('/connect')).toBe('connect');
    expect(pageKind('/chat/0xabc')).toBe('chat');
    expect(pageKind('/u/someone')).toBe('other');
    expect(campaignFields('?utm_source=x&utm_campaign=bn254&email=a@b.c', '/docs/bn254')).toEqual({ campaign: 'bn254', source: 'x', page: 'docs' });
    expect(campaignFields('?utm_source=x&utm_campaign=other', '/')).toEqual({});
  });
  it('the server accepts only listed values', () => {
    expect(parseCampaign({ campaign: 'bn254', source: 'aztec', page: 'landing' })).toEqual({ campaign: 'bn254', source: 'aztec', page: 'landing' });
    expect(parseCampaign({ campaign: 'bn254', source: 'aztec', page: '/docs/bn254' })).toBeNull();
    expect(parseCampaign({ campaign: 'bn254', source: 'mail', page: 'landing' })).toBeNull();
    expect(parseCampaign({ campaign: 'hasOwnProperty', source: 'x', page: 'landing' })).toBeNull();
    expect(parseCampaign([1])).toBeNull();
    expect(Object.keys(CAMPAIGNS)).toEqual(['bn254']);
  });
});

describe('POST /api/stats/visit with a campaign', () => {
  it('a landing visit from the X thread counts on the map and for the campaign', async () => {
    const r = await (await visit({ tz: 'Europe/Madrid', campaign: 'bn254', source: 'x', page: 'landing' })).json();
    expect(r).toEqual({ counted: true, campaign: true });
    expect([...h.rows.values()]).toEqual([1]);
    expect([...h.redis.keys()]).toEqual([expect.stringMatching(/^stats:cmp:bn254:x:landing:\d{8}$/)]);
  });
  it('a docs arrival counts for the campaign only, not on the live map', async () => {
    const r = await (await visit({ campaign: 'bn254', source: 'forum', page: 'docs' })).json();
    expect(r).toEqual({ counted: false, campaign: true });
    expect(h.rows.size).toBe(0);
    const t = await campaignTotals('bn254', 7);
    expect(t).toMatchObject({ total: 1, bySource: { forum: 1, x: 0, aztec: 0 }, byPage: { docs: 1 } });
  });
  it('a visit without a campaign is counted exactly as before', async () => {
    expect(await (await visit({ tz: 'Europe/Madrid' })).json()).toEqual({ counted: true });
    expect(h.redis.size).toBe(0);
  });
  it('values off the list are ignored, and a docs page without a campaign counts nothing', async () => {
    expect(await (await visit({ tz: 'Europe/Madrid', campaign: 'bn254', source: 'spam', page: 'landing' })).json()).toEqual({ counted: true });
    expect(await (await visit({ campaign: 'evil', source: 'x', page: 'docs' })).json()).toEqual({ counted: false });
    expect(h.redis.size).toBe(0);
  });
  it('a Redis failure never blocks the visit counter', async () => {
    h.failRedis = true;
    expect(await (await visit({ tz: 'Europe/Madrid', campaign: 'bn254', source: 'x', page: 'landing' })).json()).toEqual({ counted: true, campaign: false });
  });
  it('keys hold the campaign, source, kind of page and day, and nothing else', async () => {
    await visit({ tz: 'Europe/Madrid', campaign: 'bn254', source: 'aztec', page: 'connect', wallet: '0x' + 'ab'.repeat(20), ua: 'Mozilla' });
    for (const k of h.redis.keys()) expect(k).toMatch(/^stats:cmp:bn254:aztec:connect:\d{8}$/);
  });
});

describe('beacons', () => {
  const strip = (f: string) => fs.readFileSync(f, 'utf8').replace(/\/\*[^]*?\*\//g, '');
  it('store nothing in the browser', () => {
    for (const f of ['lib/stats/useVisitBeacon.ts', 'components/docs/v2/CampaignBeacon.tsx', 'lib/stats/campaign.ts']) {
      expect(strip(f), f).not.toMatch(/setItem|document\.cookie|getRandomValues|sessionStorage|indexedDB/);
    }
  });
  it('the docs beacon sends only for a listed campaign and is mounted on every docs page', () => {
    const src = strip('components/docs/v2/CampaignBeacon.tsx');
    expect(src).toMatch(/if \(!fields\.campaign\) return;/);
    expect(fs.readFileSync('components/docs/v2/DocsLayout.tsx', 'utf8')).toMatch(/<CampaignBeacon \/>/);
  });
  it('the outreach drafts link with the listed campaign and sources', () => {
    const dir = 'docs/outreach/2026-12-07-bn254';
    const text = fs.readdirSync(dir).map((f) => fs.readFileSync(`${dir}/${f}`, 'utf8')).join('\n');
    const links = [...text.matchAll(/ledgerchat\.org\/docs\/bn254\?([^\s)>\]]+)/g)].map((m) => m[1]);
    expect(links.length).toBeGreaterThan(3);
    for (const q of links) expect(campaignFromSearch('?' + q), q).not.toBeNull();
  });
});
