import { NextResponse } from 'next/server';
import { buildEpochOf, parseMinBuild, parseValueMode } from '@/lib/aztec/value-mode';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * GET /api/aztec/value-mode: whether new private value may enter, and the oldest build that may start
 * it (lib/aztec/value-mode.ts). Public, no user data.
 *
 *   mode      "open" or "exits-only" (AZTEC_VALUE_MODE)
 *   minBuild  build epoch in ms below which a tab is exits-only until it reloads, or null (AZTEC_MIN_CLIENT_BUILD)
 *   build     the build epoch of this server, so the operator can see what "current" means
 *
 * An AZTEC_MIN_CLIENT_BUILD the server cannot read answers exits-only: it restricts, it never opens.
 */
export function GET() {
  const build = buildEpochOf(process.env.NEXT_PUBLIC_BUILD_EPOCH);
  const floor = parseMinBuild(process.env.AZTEC_MIN_CLIENT_BUILD, build);
  const mode = 'invalid' in floor ? 'exits-only' : parseValueMode(process.env.AZTEC_VALUE_MODE);
  return NextResponse.json(
    {
      mode,
      minBuild: 'invalid' in floor ? null : floor.minBuild,
      build: Number.isFinite(build) ? build : null,
    },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
