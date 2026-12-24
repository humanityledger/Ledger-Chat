/**
 * lib/api/store-unavailable.ts: what an API answers when the database did not.
 *
 * Until 24 Dec 2026 about twenty reads answered 200 with an empty list, so an outage of the database looked like "you have
 * no contacts", "no requests" or "not verified", and one write answered `success: true`, so the app never sent it again.
 * The screens were already written for an error: they keep what they show and ask again. This tells them the truth.
 * test/unit/security/honest-failures.test.ts reads every route and refuses a success inside a `catch`.
 */
import { NextResponse } from 'next/server';
import { logger } from '@/lib/logger';

export const STORE_UNAVAILABLE = 'STORE_UNAVAILABLE';

/** `where` is the route, for the log. The error itself never reaches the person. */
export function storeUnavailable(where: string, error?: unknown): NextResponse {
  logger.error('store unavailable', { where, error });
  return NextResponse.json(
    { error: 'This is not available right now. Try again in a minute.', code: STORE_UNAVAILABLE },
    { status: 503, headers: { 'Cache-Control': 'no-store', 'Retry-After': '10' } },
  );
}
