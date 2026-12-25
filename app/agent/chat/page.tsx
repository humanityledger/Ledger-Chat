import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { AgentChat } from '@/components/assistant/AgentChat';
import { agentChatOn } from '@/lib/assistant/config';

/** Claude on the phone, with the person's own Anthropic key (docs/design/AGENT_ON_PHONE.md). Its policy is in middleware.ts. */
export const metadata: Metadata = { title: 'Ledger Chat Agent · Ledger Chat', robots: { index: false, follow: false }, referrer: 'no-referrer' };

export default function Page() {
  if (!agentChatOn()) notFound();
  return <AgentChat />;
}
