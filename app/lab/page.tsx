import type { Metadata, Viewport } from 'next';
import { BlindLab } from '@/components/lab/BlindLab';

/** /lab: the laboratory of the blind mailboxes (docs/research/BLIND_MAILBOXES.md). Not a feature of the application, and not linked from it. */
// Per request, like every public page: the script nonce of the security policy changes each time.
export const dynamic = 'force-dynamic';

const TITLE = 'Laboratory: can a chat hide who talks to whom?';
const DESCRIPTION = 'An open experiment of Ledger Chat. It is not part of the application and nobody outside has reviewed it.';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: '/lab' },
  // What a shared link shows. The picture is the one of the site (app/opengraph-image.tsx).
  openGraph: { title: TITLE, description: DESCRIPTION, url: '/lab', siteName: 'Ledger Chat', locale: 'en_US', type: 'website' },
  twitter: { card: 'summary_large_image', title: TITLE, description: DESCRIPTION },
  robots: { index: false, follow: false },
};
export const viewport: Viewport = { themeColor: '#fff9f2' };

export default function Page() { return <BlindLab />; }
