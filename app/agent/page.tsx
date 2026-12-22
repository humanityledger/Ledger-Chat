import type { Metadata } from 'next';
import { AgentLinkPage } from '@/components/agents/AgentLinkPage';

/** Where the QR of `ledgerchat-agent link` leads. The code travels in the fragment, so no server log ever holds it. */
export const metadata: Metadata = { title: 'Link an agent · Ledger Chat', robots: { index: false, follow: false } };

export default function Page() {
  return <AgentLinkPage />;
}
