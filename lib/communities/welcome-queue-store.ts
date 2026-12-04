/**
 * lib/communities/welcome-queue-store.ts — the welcome queue (lib/communities/welcome-queue.ts)
 * shared by every app instance through Redis (1 December 2026).
 *
 * In memory, a waiting device that posted to one instance was invisible to members polling
 * another, so the app could not run as two or more replicas. Redis holds the same three facts
 * (community, wallet, time), with a TTL, and nothing else: no address book, no message, no
 * content. Without a real Redis (development, or Redis unreachable) the in-memory queue answers
 * as before.
 *
 * Keys: hl:wq:e:<community>:<wallet> = time (EX ttl); hl:wq:c:<community> = set of wallets;
 * hl:wq:active = set of communities with someone waiting. Members' answers (2 Dec 2026):
 * hl:wq:r:<community>:<wallet> = {at, role, ch} (EX ttl); hl:wq:rs:<community> = set of wallets.
 */
import { WELCOME_TTL_MS, welcomeQueue, welcomeReports, type ReportOutcome, type ReportView, type ReporterRole, type WelcomeQueue, type WelcomeReports } from './welcome-queue';

export type Pending = { communityId: string; waiting: number; own?: true };

export interface WelcomeStore {
  add(communityId: string, wallet: string, now?: number): Promise<void>;
  clear(communityId: string, wallet: string): Promise<void>;
  anyPending(): Promise<boolean>;
  pendingFor(communities: Iterable<string>, self: string, now?: number): Promise<Pending[]>;
  report(communityId: string, wallet: string, role: ReporterRole, ch: Record<string, ReportOutcome>, now?: number): Promise<void>;
  reportsFor(communityId: string, self: string, now?: number): Promise<ReportView[]>;
}

/** The commands used, as ioredis and the app's mock client both offer them. */
export interface RedisLike {
  set(key: string, value: string, mode: 'EX', seconds: number): Promise<unknown>;
  mget(...keys: string[]): Promise<Array<string | null>>;
  del(key: string): Promise<unknown>;
  sadd(key: string, ...members: string[]): Promise<unknown>;
  srem(key: string, ...members: string[]): Promise<unknown>;
  smembers(key: string): Promise<string[]>;
}

const E = (c: string, w: string) => `hl:wq:e:${c}:${w}`;
const C = (c: string) => `hl:wq:c:${c}`;
const ACTIVE = 'hl:wq:active';
const R = (c: string, w: string) => `hl:wq:r:${c}:${w}`;
const RS = (c: string) => `hl:wq:rs:${c}`;

export function redisWelcomeStore(r: RedisLike, ttlMs = WELCOME_TTL_MS): WelcomeStore {
  const ttlSec = Math.max(1, Math.ceil(ttlMs / 1000));
  return {
    async add(communityId, wallet, now = Date.now()) {
      const w = wallet.toLowerCase();
      await r.set(E(communityId, w), String(now), 'EX', ttlSec);
      await r.sadd(C(communityId), w);
      await r.sadd(ACTIVE, communityId);
    },
    async clear(communityId, wallet) {
      const w = wallet.toLowerCase();
      await r.del(E(communityId, w));
      await r.srem(C(communityId), w);
    },
    async anyPending() {
      return (await r.smembers(ACTIVE)).length > 0;
    },
    async pendingFor(communities, self, now = Date.now()) {
      const want = new Set(communities);
      const me = self.toLowerCase();
      const out: Pending[] = [];
      for (const cid of await r.smembers(ACTIVE)) {
        const wallets = await r.smembers(C(cid));
        if (!wallets.length) { await r.srem(ACTIVE, cid); continue; }
        const times = await r.mget(...wallets.map((w) => E(cid, w)));
        const live: string[] = [];
        for (let i = 0; i < wallets.length; i++) {
          const t = Number(times[i]);
          if (times[i] && Number.isFinite(t) && now - t <= ttlMs) live.push(wallets[i]);
          else await r.srem(C(cid), wallets[i]); // expired: the TTL removed (or will remove) its key
        }
        if (!live.length) { await r.srem(ACTIVE, cid); continue; }
        if (!want.has(cid)) continue;
        out.push(live.includes(me) ? { communityId: cid, waiting: live.length, own: true } : { communityId: cid, waiting: live.length });
      }
      return out;
    },
    async report(communityId, wallet, role, ch, now = Date.now()) {
      const w = wallet.toLowerCase();
      await r.set(R(communityId, w), JSON.stringify({ at: now, role, ch }), 'EX', ttlSec);
      await r.sadd(RS(communityId), w);
    },
    async reportsFor(communityId, self, now = Date.now()) {
      const me = self.toLowerCase();
      const wallets = await r.smembers(RS(communityId));
      if (!wallets.length) return [];
      const raw = await r.mget(...wallets.map((w) => R(communityId, w)));
      const out: ReportView[] = [];
      for (let i = 0; i < wallets.length; i++) {
        let e: { at?: unknown; role?: unknown; ch?: unknown } | null = null;
        try { e = raw[i] ? JSON.parse(raw[i] as string) : null; } catch { e = null; }
        const at = Number(e?.at);
        if (!e || !Number.isFinite(at) || now - at > ttlMs || !e.ch || typeof e.ch !== 'object') { await r.srem(RS(communityId), wallets[i]); continue; }
        const role = e.role === 'owner' || e.role === 'admin' ? e.role : 'member';
        const view: ReportView = { at, role, ch: e.ch as Record<string, ReportOutcome> };
        out.push(wallets[i] === me ? { ...view, own: true } : view);
      }
      return out.sort((a, b) => b.at - a.at);
    },
  };
}

export function memoryWelcomeStore(q: WelcomeQueue, reports: WelcomeReports = welcomeReports): WelcomeStore {
  return {
    async add(c, w, now) { q.add(c, w, now); },
    async clear(c, w) { q.clear(c, w); },
    async anyPending() { return q.size > 0; },
    async pendingFor(c, self, now) { return q.pendingFor(c, self, now); },
    async report(c, w, role, ch, now) { reports.put(c, w, role, ch, now); },
    async reportsFor(c, self, now) { return reports.for(c, self, now); },
  };
}

/** Redis when the app has a real one; otherwise this instance's memory. A Redis error falls back too. */
export function resilientWelcomeStore(primary: WelcomeStore | null, fallback: WelcomeStore): WelcomeStore {
  if (!primary) return fallback;
  const tryBoth = async <T>(fn: (s: WelcomeStore) => Promise<T>): Promise<T> => {
    try { return await fn(primary); } catch { return fn(fallback); }
  };
  return {
    add: (c, w, n) => tryBoth((s) => s.add(c, w, n)),
    clear: (c, w) => tryBoth((s) => s.clear(c, w)),
    anyPending: () => tryBoth((s) => s.anyPending()),
    pendingFor: (c, self, n) => { const list = [...c]; return tryBoth((s) => s.pendingFor(list, self, n)); },
    report: (c, w, role, ch, n) => tryBoth((s) => s.report(c, w, role, ch, n)),
    reportsFor: (c, self, n) => tryBoth((s) => s.reportsFor(c, self, n)),
  };
}

let shared: WelcomeStore | null = null;
/** The store the welcome-queue route uses (server only). */
export async function getWelcomeStore(): Promise<WelcomeStore> {
  if (shared) return shared;
  const { redisClient } = await import('@/lib/redis/client');
  const real = redisClient && !(redisClient as { __isMock?: boolean }).__isMock ? redisWelcomeStore(redisClient as unknown as RedisLike) : null;
  shared = resilientWelcomeStore(real, memoryWelcomeStore(welcomeQueue));
  return shared;
}
