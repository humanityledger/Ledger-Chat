import type { Metadata } from 'next';
import { Suspense } from 'react';
import { SupportCenter } from '@/components/support/SupportCenter';

/** /support: tickets with Ledger Chat (docs/plan/PROMPT_MODERACION_Y_SOPORTE.md §5). Sign-in required. */
export const metadata: Metadata = {
  title: 'Support and reports · Ledger Chat',
  robots: { index: false, follow: false },
};

export default function SupportPage() {
  return (
    <Suspense fallback={null}>
      <SupportCenter />
    </Suspense>
  );
}
