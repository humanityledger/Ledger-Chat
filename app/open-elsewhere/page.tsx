/**
 * /open-elsewhere: where a Ledger Chat tab goes when another tab of the same browser became the
 * active one (lib/xmtp/tab-presence.ts, watchTabLease). It runs no XMTP client, so the active tab
 * holds the encrypted database alone; "Use here" makes this tab the active one again.
 */
import type { Metadata } from 'next';
import { OpenElsewhere } from '@/components/chat/OpenElsewhere';

export const metadata: Metadata = {
  title: 'Open in another tab · Ledger Chat',
  robots: { index: false, follow: false },
};

export default function OpenElsewherePage() {
  return <OpenElsewhere />;
}
