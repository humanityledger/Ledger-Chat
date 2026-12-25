// [EDGE-SAFE] Defer Node.js specific imports
// import Redis from 'ioredis';
// import dotenv from 'dotenv';

const isServer = typeof window === 'undefined';
const IS_EDGE = typeof process !== 'undefined' && process.env?.NEXT_RUNTIME === 'edge';

if (!IS_EDGE && isServer) {
    try {
        // Only run dotenv in non-edge Node environments
        // require('dotenv').config();
    } catch (e) {}
}

const memoryStore = new Map<string, any>();
/**
 * When each key ends. Writing it again changes when, as in Redis. Until 24 Dec 2026 each write left its own timer, so a key
 * written every few seconds disappeared when the first of them ended: without a real Redis, the maintenance notice went off and
 * on after five minutes and loaded the page again, which cut the payment of the R8 test between two browsers.
 */
const memoryEnds = new Map<string, ReturnType<typeof setTimeout>>();
function endsIn(k: string, seconds: number | null): void {
    clearTimeout(memoryEnds.get(k)); memoryEnds.delete(k);
    if (!seconds || seconds <= 0) return;
    const end = Date.now() + seconds * 1000;
    // A timer holds 24.8 days at most, and one asked for longer rings at once: a longer life is waited for in stretches.
    const wait = () => {
        const left = end - Date.now();
        if (left <= 0) { memoryStore.delete(k); memoryEnds.delete(k); return; }
        const timer = setTimeout(wait, Math.min(left, 0x7fffffff));
        (timer as { unref?: () => void }).unref?.(); memoryEnds.set(k, timer);
    };
    wait();
}

function createMockRedis(name?: string) {
    return {
        on: () => {},
        get: async (k: string) => memoryStore.get(k) ?? null,
        mget: async (...keys: string[]) => keys.map((k) => memoryStore.get(k) ?? null),
        // Honours NX and EX like Redis, so single-use markers (SET key 1 EX ttl NX)
        // behave the same with or without a real server.
        set: async (k: string, v: any, ...args: any[]) => {
            const flags = args.map((a) => String(a).toUpperCase());
            if (flags.includes('NX') && memoryStore.has(k)) return null;
            memoryStore.set(k, v);
            const ex = flags.indexOf('EX');
            endsIn(k, ex !== -1 ? Number(args[ex + 1]) : null);
            return 'OK';
        },
        setex: async (k: string, s: number, v: any) => {
            memoryStore.set(k, v);
            endsIn(k, s);
            return 'OK';
        },
        del: async (k: string) => {
            const r = memoryStore.has(k) ? 1 : 0;
            memoryStore.delete(k); endsIn(k, null);
            return r;
        },
        //  Set operations (used by feature-flag index) 
        sadd: async (k: string, ...members: string[]) => {
            const set: Set<string> = memoryStore.get(k) || new Set();
            let added = 0;
            for (const m of members) { if (!set.has(m)) { set.add(m); added++; } }
            memoryStore.set(k, set);
            return added;
        },
        srem: async (k: string, ...members: string[]) => {
            const set: Set<string> = memoryStore.get(k) || new Set();
            let removed = 0;
            for (const m of members) { if (set.delete(m)) removed++; }
            memoryStore.set(k, set);
            return removed;
        },
        smembers: async (k: string) => {
            const set: Set<string> = memoryStore.get(k) || new Set();
            return Array.from(set);
        },
        // 
        psubscribe: async () => {},
        punsubscribe: async () => {},
        subscribe: async () => {},
        unsubscribe: async () => {},
        publish: async () => 0,
        status: 'mock',
        __isMock: true
    };
}

// Sanitize and reconstruct REDIS_URL
function getSanitizedRedisUrl(): string {
    const rawUrl = (process.env.REDIS_URL || '').toString().trim().replace(/^["']|["']$/g, '');
    
    // If properly formatted, return it
    if (rawUrl.startsWith('redis://') || rawUrl.startsWith('rediss://')) {
        return rawUrl;
    }

    // Do not guess proxy URL port to prevent silent ETIMEDOUT when port differs. Let the client fail fast.
    return rawUrl.includes('://') ? rawUrl : '';
}

const REDIS_URL = getSanitizedRedisUrl();

const IS_BUILDING = process.env.NEXT_PHASE === 'phase-production-build' || process.env.npm_lifecycle_event === 'build' || process.env.NODE_ENV === 'test' || process.argv.join(' ').includes('next build') || (process.argv.some(arg => arg.endsWith('next') || arg.endsWith('next.js')) && process.argv.includes('build'));

/** It never gives up: until 25 Dec 2026 it did after ten tries, and a Redis away for a minute stayed away until the next deploy. */
const keepTrying = (times: number): number => Math.min(times * 500, 5_000);

/**
 * Elite-grade Redis Factory
 */
export function createRedisClient(config: { name?: string; isSubscriber?: boolean } = {}) {
    if (IS_EDGE) {
        console.warn(`[Redis:${config.name || 'Factory'}] ️ Edge Runtime detected. Skipping ioredis initialization.`);
        return createMockRedis(config.name);
    }

    if (IS_BUILDING) {
        console.warn(`[Redis:${config.name || 'Factory'}] ️ Build Phase detected. Skipping real Redis connection.`);
        return createMockRedis(config.name);
    }

    if (!REDIS_URL) {
        // Silent Mock-Mode transition
        return createMockRedis(config.name);
    }

    const Redis = require('ioredis').default || require('ioredis');
    const client = new Redis(REDIS_URL, {
        maxRetriesPerRequest: 3,
        enableOfflineQueue: false,
        keepAlive: 10000,
        pingInterval: 30000,
        reconnectOnError: (err: any) => {
            const targetError = "READONLY";
            if (err.message.includes(targetError) || err.message.includes("ECONNRESET")) {
                return true;
            }
            return false;
        },
        retryStrategy: keepTrying,
        ...config
    });
    client.on('error', (err: any) => {
        console.error(`[Redis:${config.name || 'Factory'}] Error:`, err.message);
    });
    return client;
}

export function isRedisRequiredInCluster(): boolean {
    const raw = (process.env.REDIS_REQUIRED_IN_CLUSTER || '').trim().toLowerCase();
    return raw === '1' || raw === 'true' || raw === 'yes';
}

let redisClient: any;
try {
    if (REDIS_URL && !IS_EDGE && !IS_BUILDING) {
        const Redis = require('ioredis').default || require('ioredis');
        redisClient = new Redis(REDIS_URL, {
            maxRetriesPerRequest: 3,
            enableOfflineQueue: false,
            keepAlive: 10000,
            pingInterval: 30000,
            reconnectOnError: (err: any) => {
                const targetError = "READONLY";
                if (err.message.includes(targetError) || err.message.includes("ECONNRESET")) {
                    return true;
                }
                return false;
            },
            // No commandTimeout here: duplicate() copies the options, and the queue of Stripe waits on its copy for longer than any.
            retryStrategy: keepTrying,
        });

        redisClient.on('error', (err: any) => {
            if (!redisClient.__errorLogged) {
                const maskedUrl = (REDIS_URL || '').replace(/:\/\/[^@]*@/, '://***@');
                console.error(`[Redis:Main]  Critical Connection Failure for ${maskedUrl}:`, err.message);
                if (err.message.includes('ENOTFOUND')) {
                    console.error(`[Redis:Main]  DNS RESOLUTION FAILED. Check if host has invalid characters (e.g. underscores).`);
                }
                redisClient.__errorLogged = true;
            }
        });

        redisClient.on('connect', () => {
            redisClient.__errorLogged = false;
            const masked = (REDIS_URL || '').replace(/:\/\/[^@]*@/, '://***@');
            console.log(`[Redis:Main]  Status: LEGENDARY  Connected to cluster: ${masked}`);
        });
    } else {
        // [RESILIENCE] Never throw  a missing REDIS_URL must not kill the server process.
        // Features requiring Redis (rate-limiting, caching) will degrade gracefully.
        if (process.env.NODE_ENV === 'production') {
            if (isRedisRequiredInCluster()) {
                console.error('[Redis:Initialization] CRITICAL: REDIS_REQUIRED_IN_CLUSTER is enabled but REDIS_URL is missing. Multi-replica rate limiting and SSE fan-out are degraded.');
            } else {
                console.info('[Redis:Initialization] System In-Memory Mock Mode Activated. Operating safely without Redis.');
            }
        }
        redisClient = createMockRedis('FinalFallback');
    }
} catch (err: any) {
    console.error('️ [Redis:Initialization] Zero-Crash Safeguard Triggered.');
    console.error(` Error: ${err.message}`);
    
    // Diagnostic Helper: Log the shape of the URL without revealing it
    if (REDIS_URL) {
        const maskedPreview = `${REDIS_URL.substring(0, 4)}...${REDIS_URL.substring(REDIS_URL.length - 4)}`;
        console.error(` Diagnostic: REDIS_URL length: ${REDIS_URL.length}, Start/End: ${maskedPreview}`);
    }
    
    // Fallback to "Degraded Mode" mock instead of crashing the process
    redisClient = createMockRedis('CrashRecovery');
}

// FINAL FALLBACK: If above failed or REDIS_URL was empty
if (!redisClient && !IS_BUILDING) {
    redisClient = createMockRedis('AbsoluteFallback');
    if (process.env.NODE_ENV === 'production') {
        console.info(' [Redis:Production] System Local Cache operational.');
    }
}

export { redisClient };

export const createSubClient = (name: string) => createRedisClient({ name, isSubscriber: true });

/**
 * A Redis that accepts and does not answer (24 Dec 2026, rehearsed by stopping its process): each call waited its whole
 * limit, one after another, so a list took 5 to 8 seconds. After one call that did not arrive in time, reads go straight
 * to "not cached" for BREAK_MS, except one that tries; writes are still sent, but nobody waits for them. The first
 * answer closes it.
 */
const BREAK_MS = 3_000;
let slowUntil = 0; let trying = false;
export function redisIsSlow(now: number = Date.now()): boolean { return now < slowUntil; }

async function inTime<T, F>(run: () => Promise<T>, ms: number, late: F, kind: 'read' | 'write'): Promise<T | F> {
    const now = Date.now(); const slow = redisIsSlow(now); const probe = !slow && slowUntil > 0 && !trying;
    if ((slow || (slowUntil > 0 && !probe)) && kind === 'read') return late;
    if (probe) trying = true;
    let timer: ReturnType<typeof setTimeout> | undefined; const LATE = Symbol('late');
    try {
        const sent = run();
        if (slow || (slowUntil > 0 && !probe)) { sent.catch(() => undefined); return late; }
        const r = await Promise.race([sent, new Promise<typeof LATE>((ok) => { timer = setTimeout(() => ok(LATE), ms); })]);
        if (r === LATE) { sent.catch(() => undefined); slowUntil = Date.now() + BREAK_MS; return late; }
        slowUntil = 0;
        return r as T;
    } finally { clearTimeout(timer); if (probe) trying = false; }
}

/** One call to Redis that answers in time or throws; while Redis is silent it throws at once. For what has a second way. */
export async function redisWithin<T>(run: () => Promise<T>, ms: number): Promise<T> {
    const LATE = Symbol('late');
    const r = await inTime<T, typeof LATE>(run, ms, LATE, 'read');
    if (r === LATE) throw new Error('Redis did not answer in time');
    return r as T;
}

/** The same, but it always asks, also while Redis is slow: for a mark that is good once ("SET … NX"), which another instance reads. */
export async function redisOnceWithin<T>(run: () => Promise<T>, ms: number): Promise<T> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const sent = run();
    try {
        return await Promise.race([sent, new Promise<never>((_, no) => { timer = setTimeout(() => no(new Error('Redis did not answer in time')), ms); })]);
    } catch (e) { sent.catch(() => undefined); throw e; } finally { clearTimeout(timer); }
}

/**
 *  SAFE REDIS  wraps any redis call in a timeout.
 * Returns 'TIMEOUT' if it takes longer than 1500ms, allowing the caller 
 * to distinguish between a missing key and a network failure.
 */
export async function safeRedisGet(key: string): Promise<string | null | 'TIMEOUT'> {
    try {
        if ((redisClient as any).__isMock || (redisClient as any).__isBuildMock) {
            return await (redisClient as any).get(key);
        }
        
        // Sovereign grade timeout: 1500ms.
        return await inTime<string | null, 'TIMEOUT'>(() => redisClient.get(key), 1500, 'TIMEOUT', 'read');
    } catch (e) {
        console.error(`[Redis:SafeGet] Critical Infrastructure Error:`, e);
        return 'TIMEOUT';
    }
}

export async function safeRedisSet(key: string, value: string, ...args: any[]): Promise<void> {
    try {
        if ((redisClient as any).__isMock || (redisClient as any).__isBuildMock) {
            if (args.length >= 2 && args[0] === 'EX') {
                await (redisClient as any).setex(key, args[1], value);
            } else {
                await (redisClient as any).set(key, value);
            }
            return;
        }
        // 2500ms for mutation operations
        await inTime(() => redisClient.set(key, value, ...args), 2500, undefined, 'write');
    } catch {
        // Silently ignore  cache is an optimization, not a requirement
    }
}

export async function safeRedisMGet(keys: string[]): Promise<Array<string | null | 'TIMEOUT'>> {
    if (keys.length === 0) return [];
    try {
        if ((redisClient as any).__isMock || (redisClient as any).__isBuildMock) {
            if (typeof (redisClient as any).mget === 'function') {
                return await (redisClient as any).mget(...keys);
            }
            return await Promise.all(keys.map((k) => (redisClient as any).get(k)));
        }
        return await inTime<Array<string | null>, Array<'TIMEOUT'>>(() => redisClient.mget(...keys), 1500, keys.map(() => 'TIMEOUT' as const), 'read');
    } catch {
        return keys.map(() => 'TIMEOUT');
    }
}

export async function safeRedisSetMany(entries: Array<{ key: string; value: string; ttlSec?: number }>): Promise<void> {
    if (entries.length === 0) return;
    try {
        if ((redisClient as any).__isMock || (redisClient as any).__isBuildMock || typeof redisClient.pipeline !== 'function') {
            await Promise.all(entries.map((e) => safeRedisSet(e.key, e.value, ...(e.ttlSec ? ['EX', e.ttlSec] : []))));
            return;
        }
        const pipe = redisClient.pipeline();
        for (const e of entries) {
            if (e.ttlSec && e.ttlSec > 0) pipe.set(e.key, e.value, 'EX', e.ttlSec);
            else pipe.set(e.key, e.value);
        }
        await inTime(() => pipe.exec(), 2500, undefined, 'write');
    } catch {
        // Cache writes are best-effort optimizations
    }
}

export async function safeRedisDel(...keys: string[]): Promise<void> {
    const clean = keys.filter(Boolean);
    if (clean.length === 0) return;
    try {
        if ((redisClient as any).__isMock || (redisClient as any).__isBuildMock) {
            await Promise.all(clean.map((k) => (redisClient as any).del?.(k)));
            return;
        }
        await inTime(() => redisClient.del(...clean), 1500, undefined, 'write');
    } catch {}
}

export async function safeRedisSAdd(key: string, member: string): Promise<void> {
    try {
        if ((redisClient as any).__isMock || (redisClient as any).__isBuildMock) {
            await (redisClient as any).sadd(key, member);
            return;
        }
        await inTime(() => redisClient.sadd(key, member), 2500, undefined, 'write');
    } catch {}
}

export async function safeRedisSMembers(key: string): Promise<string[]> {
    try {
        if ((redisClient as any).__isMock || (redisClient as any).__isBuildMock) {
            return await (redisClient as any).smembers(key);
        }
        const members = await inTime<string[], string[]>(() => redisClient.smembers(key), 2500, [], 'read');
        return Array.isArray(members) ? members : [];
    } catch {
        return [];
    }
}

/**
 * Health check  use in /api/health-check to verify Redis connectivity
 */
export async function checkRedisHealth(): Promise<{ ok: boolean; latencyMs?: number; mode: 'real' | 'mock'; requiredInCluster?: boolean }> {
    const requiredInCluster = isRedisRequiredInCluster();
    if ((redisClient as any).__isMock) {
        return { ok: false, mode: 'mock', requiredInCluster };
    }
    const start = Date.now();
    try {
        await redisClient.set('__health_check', '1', 'EX', 10);
        const val = await redisClient.get('__health_check');
        return { ok: val === '1', latencyMs: Date.now() - start, mode: 'real', requiredInCluster };
    } catch {
        return { ok: false, latencyMs: Date.now() - start, mode: 'real', requiredInCluster };
    }
}

