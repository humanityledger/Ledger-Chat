import type { Metadata, Viewport } from 'next';
import { BlindLab } from '@/components/lab/BlindLab';

/** /lab: the laboratory of the blind mailboxes (docs/research/BLIND_MAILBOXES.md). Not a feature of the application, and not linked from it. */
// Per request, like every public page: the script nonce of the security policy changes each time.
export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Laboratory: can a chat hide who talks to whom?',
  description: 'An open experiment of Ledger Chat. It is not part of the application and nobody outside has reviewed it.',
  alternates: { canonical: '/lab' },
  robots: { index: false, follow: false },
};
export const viewport: Viewport = { themeColor: '#fff9f2' };

export default function Page() { return <BlindLab />; }
