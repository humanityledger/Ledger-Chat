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
 * hl:wq:active = set of communities with someone waiting.
 */
import { WELCOME_TTL_MS, welcomeQueue, type WelcomeQueue } from './welcome-queue';

export type Pending = { communityId: string; waiting: number; own?: true };

export interface WelcomeStore {
  add(communityId: string, wallet: string, now?: number): Promise<void>;
  clear(communityId: string, wallet: string): Promise<void>;
  anyPending(): Promise<boolean>;
  pendingFor(communities: Iterable<string>, self: string, now?: number): Promise<Pending[]>;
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
  };
}

export function memoryWelcomeStore(q: WelcomeQueue): WelcomeStore {
  return {
    async add(c, w, now) { q.add(c, w, now); },
    async clear(c, w) { q.clear(c, w); },
    async anyPending() { return q.size > 0; },
    async pendingFor(c, self, now) { return q.pendingFor(c, self, now); },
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
