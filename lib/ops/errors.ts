/**
 * lib/ops/errors.ts: an error of the server that nobody caught leaves a trace that can be found (24 Dec 2026).
 *
 * One line of JSON with a short code, the route as it is written in the code (never the address with its values), the
 * version, the digest Next.js shows on the error page, and the cleaned error (lib/ops/scrub.ts). The code comes from the kind of error and the place, so the same
 * failure has the same code for everybody: a person who reads it out to support says nothing about themselves, and one
 * that repeats can be counted. Counts are per day, in Redis, without any account.
 *
 * A failure that repeats is written ten times a minute at most; the rest is only counted. Nothing here may throw.
 */
import { scrub, scrubText } from './scrub';

const PER_MINUTE = 10;
const written = new Map<string, { minute: number; n: number }>();

/** Where in our code: the first frame that is not a dependency, without line numbers, which change with every build. */
function place(stack: string | undefined): string {
  const line = String(stack ?? '').slice(0, 8_000).split('\n').slice(1).find((l) => l.includes('at ') && !l.includes('node_modules') && !l.includes('node:'));
  return (line ?? '').trim().replace(/\(.*$/, '').replace(/:\d+(:\d+)?$/, '').slice(0, 120);
}

/** Six characters that are not confused when read aloud. FNV-1a, so it also runs in the edge. */
export function errorCode(err: unknown, route: string): string {
  const e = err as { name?: unknown; code?: unknown; stack?: string; digest?: unknown } | null;
  let h = 0x811c9dc5;
  for (const ch of [String(e?.name ?? typeof err), String(e?.code ?? ''), route, place(e?.stack)].join('|')) { h ^= ch.charCodeAt(0); h = Math.imul(h, 0x01000193) >>> 0; }
  const abc = 'ACDEFGHJKLMNPQRTUVWXY34679'; let out = '';
  for (let i = 0; i < 6; i++) { out += abc[h % abc.length]; h = Math.floor(h / abc.length) ^ (i < 5 ? Math.imul(h, 31) >>> 0 : 0); h >>>= 0; }
  return out;
}

export async function recordServerError(err: unknown, at: { method: string; route: string; kind: string }, now = Date.now()): Promise<string> {
  let code = 'UNKNWN';
  try {
    code = errorCode(err, at.route);
    const minute = Math.floor(now / 60_000); const w = written.get(code);
    const n = w?.minute === minute ? w.n + 1 : 1;
    if (written.size > 500) written.clear();
    written.set(code, { minute, n });
    if (n <= PER_MINUTE) {
      const stack = err instanceof Error && err.stack ? scrubText(err.stack.split('\n').slice(1, 9).map((l) => l.trim()).join(' < ')) : undefined;
      console.error(JSON.stringify({ level: 'error', event: 'server_error', code, digest: scrubText(String((err as { digest?: unknown } | null)?.digest ?? '')) || undefined, method: at.method, route: scrubText(at.route), kind: at.kind, build: (process.env.RAILWAY_GIT_COMMIT_SHA || '').slice(0, 12) || null, error: scrub(err), stack, ts: new Date(now).toISOString() }));
    }
    if (process.env.NEXT_RUNTIME !== 'edge') {
      const { bumpError } = await import('./counters');
      await bumpError(code, new Date(now));
    }
  } catch { /* an error while writing an error ends here */ }
  return code;
}
