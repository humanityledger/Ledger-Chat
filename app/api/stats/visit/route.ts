/**
 * POST /api/stats/visit { tz, campaign?, source?, page? } — counts one visit for the live map, and
 * which outreach link brought it.
 *
 * The browser sends only its time zone and keeps nothing (lib/stats/useVisitBeacon.ts). The
 * database row holds the day, the time zone and a number; no id and no IP address is stored. The
 * address is used only by the rate limit (10 a minute), which forgets it after a minute. A time
 * zone the tz database does not know is counted as "unknown". An id that an older client still
 * sends is ignored. Until 19 November 2026 each browser counted once a day; since then each
 * page load is a visit.
 *
 * Campaigns (7 Dec 2026, lib/stats/campaign.ts): when the page was opened from one of our links,
 * the body also names the campaign, the source and the kind of page, all from a closed list. They
 * are counted as a number per day in Redis (lib/stats/campaign-count.ts); anything off the list is
 * ignored. A documentation page sends `page: "docs"` only for such a link (components/docs/v2/
 * CampaignBeacon.tsx) and is not counted on the live map, which keeps counting what it counted.
 */
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { checkRateLimit } from '@/lib/security/rateLimiter';
import { coordsForTimeZone, utcDay } from '@/lib/stats/live';
import { getClientIP } from '@/lib/security/rateLimiter';
import { parseCampaign } from '@/lib/stats/campaign';
import { countCampaignHit } from '@/lib/stats/campaign-count';

export const dynamic = 'force-dynamic';

const clientIp = (req: NextRequest) => getClientIP(req);

export async function POST(req: NextRequest) {
  const rl = await checkRateLimit(clientIp(req), { max: 10, windowSec: 60, prefix: 'rl:stats-visit' });
  if (!rl.allowed) return new NextResponse(null, { status: 204 });
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body)) return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });

  const hit = parseCampaign(body);
  const campaign = hit ? await countCampaignHit(hit) : undefined;
  // Documentation pages report campaign arrivals only; the live map counts what it always counted.
  if ((body as { page?: unknown }).page === 'docs') {
    return NextResponse.json(hit ? { counted: false, campaign } : { counted: false });
  }

  const tz = coordsForTimeZone((body as { tz?: unknown }).tz) ? ((body as { tz: string }).tz) : 'unknown';
  const day = utcDay();

  try {
    await prisma.visitorTally.upsert({
      where: { day_tz: { day, tz } },
      create: { day, tz, count: 1 },
      update: { count: { increment: 1 } },
    });
  } catch (e) {
    console.warn('[stats/visit] not counted:', (e as { code?: string })?.code ?? (e as Error)?.message);
    return NextResponse.json(hit ? { counted: false, campaign } : { counted: false }, { status: 503 });
  }
  return NextResponse.json(hit ? { counted: true, campaign } : { counted: true });
}
