import type { Metadata } from 'next';
import { AgentComputerPage } from '@/components/agents/AgentComputerPage';
import { agentPepper } from '@/lib/agents/keys';

/** Where someone goes on their computer to install Ledger Chat Agent. Public: the computer may not be signed in. */
export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Ledger Chat Agent on your computer · Ledger Chat', robots: { index: false, follow: false } };

export default function Page() {
  // Without it no agent can be linked: nobody should download 250 MB to find that out.
  return <AgentComputerPage on={agentPepper() !== null} />;
}
