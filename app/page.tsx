import type { Metadata } from 'next';
import { PlayHome } from '@/components/layout/PlayHome';
import { SiteLanding } from '@/components/landing/site/SiteLanding';

/**
 * Rendered per request because the site's CSP gives every response its own script nonce
 * (middleware.ts): a page generated at build time carries no nonce and its scripts would be
 * refused. The render touches no database.
 *
 * One tree for every screen since 21 November 2026 (components/landing/site): a server-rendered
 * page with four small client islands and native scrolling. Phones still get the light document
 * shell from app/layout.tsx (the middleware marks the request), which this page does not need
 * anything from. The previous trees (components/landing/immersive and components/landing/mobile)
 * are no longer rendered and are removed in a follow-up change.
 */
export const dynamic = 'force-dynamic';

// Status from docs/audit/START_HERE.md (21 Dec 2026): cUSDC payments run on Aztec Alpha in a closed beta with a cap
// per payment, and no external audit exists. The chat itself is open to everyone, so "closed alpha" alone misstated it.
const DESCRIPTION =
  'Talk, call and pay in one conversation. Messages are end-to-end encrypted with MLS through XMTP. Private cUSDC payments are proved on your device with Aztec Network, in a closed beta on Aztec Alpha with a cap per payment and no external audit yet.';

export const metadata: Metadata = {
  title: 'Ledger Chat: talk, call and pay in one private conversation',
  description: DESCRIPTION,
  alternates: { canonical: '/' },
  openGraph: { title: 'Ledger Chat', description: DESCRIPTION, type: 'website', url: 'https://ledgerchat.org/' },
  twitter: { card: 'summary_large_image', title: 'Ledger Chat', description: DESCRIPTION },
};

const JSON_LD = {
  '@context': 'https://schema.org',
  '@type': 'SoftwareApplication',
  name: 'Ledger Chat',
  applicationCategory: 'CommunicationApplication',
  // A web app: no store app is published (APP_STORES is null).
  operatingSystem: 'Web',
  description: DESCRIPTION,
  url: 'https://ledgerchat.org',
  offers: { '@type': 'Offer', price: '0', priceCurrency: 'EUR' },
};

export default function Home() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }} />
      <PlayHome />
      <SiteLanding />
    </>
  );
}
