/**
 * lib/stats/campaign.ts — which outreach link brought a visit (prompt F1.6, 7 Dec 2026).
 *
 * The links we post carry `?utm_source=<source>&utm_campaign=<campaign>`. A visit counts for a
 * campaign only when both values are on the closed list below; any other value is ignored and never
 * leaves the browser. What is counted is a number per campaign, source, kind of page and UTC day
 * (lib/stats/campaign-count.ts): no id, address, IP, user agent or referrer. Nothing is stored in the
 * browser, so this needs no consent, like the visit counter it rides on (lib/stats/useVisitBeacon.ts).
 *
 * Pure and safe in the browser: no server imports.
 */

/** Closed list: campaign → the sources its links use. Add a campaign here before posting its links. */
export const CAMPAIGNS: Readonly<Record<string, readonly string[]>> = {
  // BN254 warning (docs/outreach/2026-12-07-bn254): thread on X, Aztec forum, message to Aztec.
  bn254: ['x', 'forum', 'aztec'],
};

/** Kinds of page a campaign visit can land on. */
export const CAMPAIGN_PAGES = ['landing', 'docs', 'connect', 'chat', 'other'] as const;
export type CampaignPage = (typeof CAMPAIGN_PAGES)[number];

export interface CampaignHit {
  campaign: string;
  source: string;
  page: CampaignPage;
}

const own = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);

/** The kind of page for a pathname. Only the kind is sent, never the path. */
export function pageKind(pathname: string): CampaignPage {
  if (pathname === '/' || pathname === '') return 'landing';
  if (pathname === '/docs' || pathname.startsWith('/docs/')) return 'docs';
  if (pathname === '/connect' || pathname.startsWith('/connect/')) return 'connect';
  if (pathname === '/chat' || pathname.startsWith('/chat/')) return 'chat';
  return 'other';
}

/** Campaign and source from a query string, when both are on the list; otherwise null. */
export function campaignFromSearch(search: string): { campaign: string; source: string } | null {
  let p: URLSearchParams;
  try {
    p = new URLSearchParams(search);
  } catch {
    return null;
  }
  const campaign = (p.get('utm_campaign') ?? '').toLowerCase();
  const source = (p.get('utm_source') ?? '').toLowerCase();
  if (!own(CAMPAIGNS, campaign) || !CAMPAIGNS[campaign].includes(source)) return null;
  return { campaign, source };
}

/** The fields a beacon adds to its body for this page, or nothing. */
export function campaignFields(search: string, pathname: string): Partial<CampaignHit> {
  const c = campaignFromSearch(search);
  return c ? { ...c, page: pageKind(pathname) } : {};
}

/** Server side: a hit from a request body, or null when anything is off the list. */
export function parseCampaign(body: unknown): CampaignHit | null {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  const { campaign, source, page } = body as Record<string, unknown>;
  if (typeof campaign !== 'string' || typeof source !== 'string' || typeof page !== 'string') return null;
  if (!own(CAMPAIGNS, campaign) || !CAMPAIGNS[campaign].includes(source)) return null;
  if (!(CAMPAIGN_PAGES as readonly string[]).includes(page)) return null;
  return { campaign, source, page: page as CampaignPage };
}
