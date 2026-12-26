import { NextRequest, NextResponse } from 'next/server';
import { requireWallet } from '@/lib/security/requireWallet';
import { checkRateLimit } from '@/lib/security/rateLimiter';
import { retryAfter } from '@/lib/security/retryAfter';
import { normalizeLocale } from '@/lib/i18n/locales';
import { docsTranslatorFor } from '@/lib/docs/i18n-server';
import { whatsNew } from '@/lib/docs/whats-new';

export const dynamic = 'force-dynamic';

/**
 * GET /api/docs/whats-new?locale=es — design 048 (docs/plan/fichas/048-novedades.md).
 *
 * The newest releases of the public changelog, in the language asked for, for Settings › About ›
 * What's new. The documentation dictionaries are read on the server only (lib/docs/i18n-server.ts),
 * so the panel asks here for any language but English. No one's data: every session gets the same
 * answer, and it is what /docs/changelog already publishes. Nothing is stored.
 */
export async function GET(req: NextRequest) {
  const auth = await requireWallet(req);
  if (auth.errorResponse) return auth.errorResponse;
  const rl = await checkRateLimit(auth.walletAddress, { max: 30, windowSec: 60, prefix: 'rl:whats-new' });
  if (!rl.allowed) return NextResponse.json({ error: 'Too many requests' }, { status: 429, headers: retryAfter(rl) });
  const locale = normalizeLocale(req.nextUrl.searchParams.get('locale')) ?? 'en';
  const tr = await docsTranslatorFor(locale);
  return NextResponse.json(
    { locale, releases: whatsNew(tr ?? undefined) },
    { headers: { 'Cache-Control': 'private, max-age=300' } },
  );
}
