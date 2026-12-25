import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const s = vi.hoisted(() => ({ who: '' as string, allowed: true, answer: undefined as string[] | null | undefined | Error }));
vi.mock('@/lib/security/verifiedCaller', () => ({ getVerifiedCaller: async () => s.who || null }));
vi.mock('@/lib/security/rateLimiter', () => ({ checkRateLimit: async () => ({ allowed: s.allowed }) }));
vi.mock('@/lib/transparency/names', () => ({ namesConsistency: async () => { if (s.answer instanceof Error) throw s.answer; return s.answer; } }));
import { GET } from '@/app/api/transparency/consistency/route';

const get = () => GET(new NextRequest('https://ledgerchat.org/api/transparency/consistency?from=1&to=2'));
beforeEach(() => { s.who = '0x' + 'a'.repeat(40); s.allowed = true; s.answer = ['ab']; });

describe('GET /api/transparency/consistency', () => {
  it('gives the proof, and is never kept by a cache on the way', async () => {
    const r = await get();
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ proof: ['ab'] });
    expect(r.headers.get('cache-control')).toBe('no-store');
  });
  it.each([
    ['without a session', () => { s.who = ''; }, 401],
    ['too often', () => { s.allowed = false; }, 429],
    ['while the log is off', () => { s.answer = undefined; }, 503],
    ['for sizes that never were', () => { s.answer = null; }, 404],
    ['with the database down', () => { s.answer = Object.assign(new Error('down'), { code: 'P1001' }); }, 503],
  ])('%s', async (_n, set, status) => { set(); expect((await get()).status).toBe(status); });
});
