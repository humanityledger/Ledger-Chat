/**
 * instrumentation.ts: what Next.js runs once when a server starts, and each time one of its routes or pages fails.
 *
 *  - register(): the console of the server is cleaned before anything else writes (lib/ops/console.ts), and the jobs that have to happen by themselves (lib/ops/schedule.ts). Not while building, and not in the edge.
 *  - onRequestError(): every uncaught error of the server leaves one line with a code (lib/ops/errors.ts).
 */
export async function register(): Promise<void> {
  // The import has to be inside this `if`: this file is also built for the edge, where webpack drops the whole block.
  if (process.env.NEXT_RUNTIME === 'nodejs' && process.env.NODE_ENV === 'production' && process.env.NEXT_PHASE !== 'phase-production-build') {
    const { cleanConsole } = await import('./lib/ops/console');
    cleanConsole();
    const { readJsonTypeAsText } = await import('./lib/ops/compress-json');
    readJsonTypeAsText();
    const { startJobs } = await import('./lib/ops/schedule');
    startJobs();
  }
}

type Ctx = { routerKind: string; routePath: string; routeType: string };
export async function onRequestError(err: unknown, request: { path: string; method: string }, context: Ctx): Promise<void> {
  const { recordServerError } = await import('./lib/ops/errors');
  await recordServerError(err, { method: request.method, route: context.routePath, kind: context.routeType });
}
