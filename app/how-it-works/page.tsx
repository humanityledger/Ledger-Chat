import type { Metadata } from 'next';
import { SiteLanding } from '@/components/landing/site/SiteLanding';

/**
 * /how-it-works (11 Dec 2026): the explanations that made the landing long, moved here unchanged
 * (components/landing/site/SiteLanding.tsx, part "deep"). Rendered per request for the CSP nonce,
 * like the landing (app/page.tsx).
 */
export const dynamic = 'force-dynamic';

const DESCRIPTION =
  'How Ledger Chat protects a conversation: messages encrypted with MLS through XMTP, private payments proved on your device with Aztec Network, what our server can see, and how to check it.';

export const metadata: Metadata = {
  title: 'How Ledger Chat works',
  description: DESCRIPTION,
  alternates: { canonical: '/how-it-works' },
  openGraph: { title: 'How Ledger Chat works', description: DESCRIPTION, type: 'article', url: 'https://ledgerchat.org/how-it-works' },
};

export default function HowItWorks() {
  return <SiteLanding part="deep" />;
}
