import { checkRateLimit } from '@/lib/security/rateLimiter';

/** The limiter of the first routes, on the one every route uses (lib/security/rateLimiter.ts). check() throws when it is too much. */
export default function rateLimit(options: { name: string; interval?: number }) {
    const windowSec = Math.max(1, Math.floor((options.interval || 60000) / 1000));
    return {
        check: async (limit: number, token: string): Promise<void> => {
            if (!(await checkRateLimit(token, { max: limit, windowSec, prefix: `rl:${options.name}` })).allowed) throw new Error('Rate limit exceeded');
        },
    };
}
