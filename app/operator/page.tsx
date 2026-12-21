import type { Metadata } from 'next';
import { OperatorPanel } from '@/components/operator/OperatorPanel';

/**
 * /operator: moderation for the operator (docs/plan/PROMPT_MODERACION_Y_SOPORTE.md §5). The page asks
 * GET /api/operator/me and shows nothing to anyone else; every /api/operator route checks again.
 */
export const metadata: Metadata = {
  title: 'Operator · Ledger Chat',
  robots: { index: false, follow: false },
};

export default function OperatorPage() {
  return <OperatorPanel />;
}
